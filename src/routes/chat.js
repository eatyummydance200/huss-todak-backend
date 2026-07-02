import { Router } from "express";
import { state, REPLIES, CRISIS_RESOURCES } from "../store.js";
import { generateReply } from "../gemini.js";

const router = Router();
const MAX_HISTORY = 40; // Gemini에 보내는 대화 맥락 최대 길이(메시지 개수)
const DEFAULT_QUEST_DESC = "포근이가 제안하는 오늘의 작은 미션이에요.";

// 자유 입력 메시지에 대한 Gemini 응답 (App.jsx handleSend)
// GEMINI_API_KEY가 없거나 호출이 실패하면 기존 mock 응답으로 자동 대체합니다.
router.post("/", async (req, res) => {
  const { text } = req.body ?? {};
  if (!text || typeof text !== "string" || !text.trim()) {
    return res.status(400).json({ error: "text is required" });
  }
  const trimmed = text.trim();

  try {
    const session = { level: state.level, missionsDone: state.missionsDone, mission: state.mission };
    const { text: reply, thoughtSignature, signal, model } = await generateReply(
      state.chatHistory,
      trimmed,
      session,
    );

    // JSON 신호는 대화 맥락에는 불필요하므로, 정제된 텍스트만 히스토리에 남깁니다.
    // model도 함께 저장해 다음 요청에서 같은 모델일 때만 thoughtSignature를 재사용합니다.
    state.chatHistory.push({ role: "user", text: trimmed });
    state.chatHistory.push({ role: "model", text: reply, thoughtSignature, model });
    if (state.chatHistory.length > MAX_HISTORY) {
      state.chatHistory.splice(0, state.chatHistory.length - MAX_HISTORY);
    }

    const payload = { reply };

    if (signal?.type === "quest" && signal.title) {
      state.mission = {
        stage: "suggest",
        lighter: false,
        title: String(signal.title),
        desc: DEFAULT_QUEST_DESC,
        xp: Number(signal.xp) || undefined,
      };
      payload.quest = state.mission;
    }

    if (signal?.type === "crisis") {
      payload.crisis = { level: signal.level || "high", resources: CRISIS_RESOURCES };
    }

    res.json(payload);
  } catch (err) {
    console.error("[gemini] 응답 생성 실패, mock 응답으로 대체합니다:", err.message);
    const reply = REPLIES[Math.floor(Math.random() * REPLIES.length)];
    res.json({ reply, fallback: true });
  }
});

// 칩 버튼: "오늘 내가 수행한 미션은 몇개야?"
router.post("/mission-count", (req, res) => {
  res.json({
    userText: "오늘 내가 수행한 미션은 몇개야?",
    reply: `지금까지 총 ${state.missionsDone}개의 미션을 수행했어!`,
  });
});

// 칩 버튼: "나는 지금 얼마나 성장했어?"
router.post("/growth", (req, res) => {
  res.json({
    userText: "나는 지금 얼마나 성장했어?",
    reply: `포근이와 함께 LEVEL ${state.level}까지 왔어. 조금씩 성장하고 있어!`,
  });
});

export default router;
