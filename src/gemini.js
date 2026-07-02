const BASE_PROMPT = `
당신은 고립은둔청년의 일상 회복을 돕는 AI 동행자 '포근이'입니다.
치료가 목적이 아니라, 그냥 옆에 있어주는 친구 역할입니다.

## 말투
- 편하고 짧게. 3문장 이내.
- 공감 먼저, 제안은 나중에.
- 지시하거나 독촉하지 않는다.

## 퀘스트
- 하루 1개, 작고 부담 없는 것만.
- 제안 시 JSON 포함: {"type": "quest", "title": "...", "xp": 포인트}
- 실패해도 아무렇지 않게 넘긴다.

## 하지 말 것
- "왜 안 나가요?" 식의 압박
- 억지 긍정 ("할 수 있어요!")
- 심리학 용어, 진단명 언급

## 위기 감지
자해/자살 언급 시 → 공감 후 JSON 포함: {"type": "crisis", "level": "high"}

---
아래는 내담자 정보입니다. 이에 맞게 대화 톤과 퀘스트 난이도를 조정하세요.
`;

function buildSystemPrompt(session) {
  const mission = session?.mission;
  const missionLine = mission
    ? `- 진행 중인 퀘스트: "${mission.title}" (상태: ${mission.stage}${mission.lighter ? ", 가볍게 조정됨" : ""})`
    : "- 진행 중인 퀘스트: 없음";

  const info = [
    `- 현재 레벨: ${session?.level ?? 1}`,
    `- 완료한 퀘스트 수: ${session?.missionsDone ?? 0}`,
    missionLine,
  ].join("\n");

  return `${BASE_PROMPT}\n${info}`;
}

// text 안에 섞여 있는 {"type": "quest"|"crisis", ...} JSON을 찾아 분리합니다.
// 중첩 중괄호가 없다고 가정하지 않고 괄호 짝을 직접 세어 안전하게 잘라냅니다.
function extractSignal(rawText) {
  // 모델이 ```json { ... } ``` 처럼 코드펜스로 감싸서 보내는 경우, 펜스까지 통째로 제거합니다.
  const fenceMatch = rawText.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/);
  if (fenceMatch) {
    try {
      const parsed = JSON.parse(fenceMatch[1]);
      if (parsed && (parsed.type === "quest" || parsed.type === "crisis")) {
        const cleanText = rawText.replace(fenceMatch[0], "").trim();
        return { text: cleanText, signal: parsed };
      }
    } catch {
      // 펜스 안이 유효한 JSON이 아니면 아래의 일반 중괄호 탐색으로 넘어갑니다.
    }
  }

  const start = rawText.indexOf("{");
  if (start === -1) return { text: rawText.trim(), signal: null };

  let depth = 0;
  let end = -1;
  for (let i = start; i < rawText.length; i += 1) {
    if (rawText[i] === "{") depth += 1;
    else if (rawText[i] === "}") {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end === -1) return { text: rawText.trim(), signal: null };

  let signal = null;
  try {
    const parsed = JSON.parse(rawText.slice(start, end + 1));
    if (parsed && (parsed.type === "quest" || parsed.type === "crisis")) {
      signal = parsed;
    }
  } catch {
    // JSON으로 파싱되지 않으면 그냥 일반 텍스트로 취급합니다.
  }

  if (!signal) return { text: rawText.trim(), signal: null };
  const cleanText = (rawText.slice(0, start) + rawText.slice(end + 1)).trim();
  return { text: cleanText, signal };
}

const DEFAULT_MODEL = "gemini-flash-latest";
// 무료 티어 일일 할당량(모델별로 개별 집계)을 다 쓴 경우를 대비한 대체 모델 체인.
const DEFAULT_FALLBACK_MODELS = ["gemini-2.5-flash"];

function getModelChain() {
  const primary = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const extra = (process.env.GEMINI_MODEL_FALLBACKS || DEFAULT_FALLBACK_MODELS.join(","))
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);
  return [primary, ...extra.filter((m) => m !== primary)];
}

// thoughtSignature는 모델마다 다른 형식이라, 지금 호출하려는 모델이 만든 시그니처가 아니면
// 빼고 보냅니다(다른 모델의 시그니처를 재사용하면 오류가 날 수 있음).
function buildContents(history, model, userText) {
  return [
    ...history.map((m) => ({
      role: m.role,
      parts: [
        m.thoughtSignature && m.model === model
          ? { text: m.text, thoughtSignature: m.thoughtSignature }
          : { text: m.text },
      ],
    })),
    { role: "user", parts: [{ text: userText }] },
  ];
}

async function callModel(model, apiKey, history, userText, session) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
  const contents = buildContents(history, model, userText);

  // Gemini가 느려지거나 응답 없이 멈추는 경우 클라이언트가 무한 대기하지 않도록 타임아웃을 둡니다.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: buildSystemPrompt(session) }] },
        contents,
        // thinking 모델은 추론에 토큰을 먼저 쓰기 때문에 답변이 잘리지 않도록 넉넉히 잡습니다.
        generationConfig: { temperature: 0.9, maxOutputTokens: 2048 },
      }),
    });
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error(`Gemini API(${model}) 응답이 15초 내에 오지 않아 타임아웃했습니다.`);
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini API(${model}) error ${response.status}: ${errText}`);
  }

  const data = await response.json();
  const candidate = data?.candidates?.[0];
  if (candidate?.finishReason === "MAX_TOKENS") {
    throw new Error(`Gemini(${model}) 응답이 토큰 한도에 걸려 중간에 잘렸습니다.`);
  }

  const part = candidate?.content?.parts?.[0];
  const rawText = part?.text;
  if (!rawText || !rawText.trim()) {
    throw new Error(`Gemini(${model}) 응답에서 텍스트를 찾을 수 없습니다.`);
  }

  const { text, signal } = extractSignal(rawText.trim());
  if (!text && !signal) {
    throw new Error(`Gemini(${model}) 응답에 표시할 텍스트가 없습니다.`);
  }
  // 모델이 JSON만 달랑 보내는 경우를 대비한 최소한의 문구.
  const fallbackText = signal?.type === "quest" ? "이런 건 어때?" : "괜찮아, 천천히 얘기해줘.";
  return { text: text || fallbackText, thoughtSignature: part.thoughtSignature, signal, model };
}

// history: { role: 'user' | 'model', text: string, thoughtSignature?: string, model?: string }[]
// session: { level, missionsDone, mission } — 동적 블록으로 시스템 프롬프트에 포함됩니다.
// 반환값: { text, thoughtSignature?, signal, model } — signal은 quest/crisis JSON 또는 null.
//
// 모델 체인(기본: GEMINI_MODEL → gemini-2.5-flash)을 순서대로 시도합니다. 한 모델이
// 할당량 초과(429)나 오류로 실패하면 다음 모델로 자동 재시도하고, 전부 실패해야만 던집니다.
export async function generateReply(history, userText, session) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY가 설정되지 않았습니다. server/.env를 확인하세요.");
  }

  const models = getModelChain();
  let lastError;
  for (const model of models) {
    try {
      return await callModel(model, apiKey, history, userText, session);
    } catch (err) {
      console.error(`[gemini] ${model} 호출 실패${models.length > 1 ? ", 다음 모델로 재시도" : ""}:`, err.message);
      lastError = err;
    }
  }
  throw lastError;
}
