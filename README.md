# 토닥토닥 백엔드 (Express)

`src/App.jsx`의 mock 로직(대화, 미션 카드 4단계, 레벨/미션 카운트)을 API로 옮긴 서버입니다.
인증/사용자 구분이 없는 단일 세션 기준이며, 데이터는 인메모리에 저장되어 **서버를 재시작하면 초기화**됩니다.

## 실행

```bash
cd server
npm install
cp .env.example .env   # GEMINI_API_KEY 채워넣기
npm run dev   # 또는 npm start
```

기본 포트는 `4000`이며 `PORT` 환경변수로 변경할 수 있습니다.

## Gemini 연동

`POST /api/chat`(자유 입력 응답)은 [Google AI Studio](https://aistudio.google.com/apikey)에서 발급한
`GEMINI_API_KEY`를 `.env`에 넣으면 실제 Gemini API(`GEMINI_MODEL`, 기본값 `gemini-flash-latest`)를 호출합니다.

> `gemini-2.0-flash`/`gemini-2.5-pro`는 프로젝트에 따라 무료 티어 할당량이 0으로 설정되어 `429 RESOURCE_EXHAUSTED`가 날 수 있습니다.
> 이 경우 `GEMINI_MODEL`을 키에 실제로 할당량이 있는 모델로 바꿔주세요.
> 사용 가능한 모델은 `https://generativelanguage.googleapis.com/v1beta/models?key=YOUR_KEY` 로 확인할 수 있습니다.

- **모델 fallback 체인**: `GEMINI_MODEL`(기본 `gemini-flash-latest`)이 429(할당량 초과)나 다른 오류로 실패하면,
  `GEMINI_MODEL_FALLBACKS`(콤마 구분, 기본값 `gemini-2.5-flash`)에 있는 모델로 자동 재시도합니다. 무료 티어는
  모델별로 일일 할당량이 따로 집계되기 때문에, 한 모델의 하루치를 다 써도 다른 모델로 계속 대화할 수 있습니다.
  모든 모델이 실패해야 mock 응답으로 넘어갑니다.
- 세션별 대화 맥락(`chatHistory`, 최대 40개 메시지)을 함께 보내 이전 대화를 기억하도록 했습니다.
- 응답의 `thoughtSignature`(thinking 모델의 추론 컨텍스트)를 history에 함께 저장했다가 다음 요청에 그대로 실어 보냅니다. 단, 이번에 응답을 만든 모델과 같은 모델을 다시 호출할 때만 재사용합니다(모델이 바뀌면 시그니처가 호환되지 않아 제외).
- `GEMINI_API_KEY`가 없거나 API 호출이 실패(에러/타임아웃/토큰 한도 초과)하면 자동으로 기존 mock 응답(`REPLIES`)으로 대체되고, 응답에 `fallback: true`가 붙습니다. Gemini 호출에는 15초 타임아웃이 걸려 있어 API가 멈춰도 요청이 무한 대기하지 않습니다.
- `POST /api/session/reset` 호출 시 대화 맥락도 함께 초기화됩니다.

### 프롬프트 구조 (`src/gemini.js`)

- `BASE_PROMPT`: 말투 / 퀘스트 규칙 / 하지 말 것 / 위기 감지, 네 가지만 고정한 정적 시스템 프롬프트.
- `buildSystemPrompt(session)`: `BASE_PROMPT` 뒤에 현재 레벨·완료 퀘스트 수·진행 중인 퀘스트 같은 세션 정보를 동적 블록으로 덧붙여 매 요청마다 최신 상태를 알려줍니다.
- 모델은 자연어 응답 중간/끝에 `{"type": "quest", "title": "...", "xp": N}` 또는 `{"type": "crisis", "level": "high"}` JSON을 섞어 보낼 수 있고, `extractSignal()`이 이를 찾아 분리합니다(마크다운 코드펜스로 감싸 보내는 경우도 처리).
  - `quest` 신호가 오면 `state.mission`을 새 퀘스트로 교체하고, `/api/chat` 응답에 `quest` 필드로 실어 프론트가 새 미션 카드를 띄우게 합니다.
  - `crisis` 신호가 오면 실제 상담 연락처(`CRISIS_RESOURCES`, `src/store.js`)는 모델 출력에 의존하지 않고 서버가 직접 채워 `crisis` 필드로 내려줍니다.

**알려진 이슈**
- 무료 티어 키로 한국어 멀티턴 대화를 할 때 응답 텍스트가 간헐적으로 깨지는 현상이 관찰됐습니다 (영어는 정상). Google 쪽 무료 티어 서빙과 관련된 것으로 추정됩니다.
- 무료 티어는 모델별로 **일일 요청 한도(예: 20회/일)**가 있어, 테스트를 많이 돌리면 그날은 계속 fallback 응답만 나올 수 있습니다. 이 경우 다음 날 초기화되거나, 결제를 등록해 유료 티어로 전환하면 해결됩니다.

## API

| Method | Path | 설명 |
| --- | --- | --- |
| GET | `/api/health` | 헬스체크 |
| GET | `/api/intro` | 초기 인사/미션 제안 스크립트 반환 (최초 호출 시 미션 생성) |
| GET | `/api/state` | 현재 상태 (`level`, `missionsDone`, `mission`) 조회 |
| POST | `/api/mission/accept` | 미션 수락 (`suggest` → `inprogress`) |
| POST | `/api/mission/lighter` | "조금 더 가볍게" 적용 |
| POST | `/api/mission/verify` | 사진 인증 완료 처리 (`done`, `missionsDone`+1, `level`+1) |
| POST | `/api/chat` `{ text }` | 자유 입력에 대한 Gemini(또는 fallback) 응답. `{ reply, quest?, crisis?, fallback? }` |
| POST | `/api/chat/mission-count` | "오늘 수행한 미션 개수" 칩 응답 |
| POST | `/api/chat/growth` | "지금 얼마나 성장했어" 칩 응답 |
| POST | `/api/session/reset` | 세션(레벨/미션수/대화 맥락)을 초기값으로 리셋 |

## 참고

- 프론트엔드(`src/api.js`, `src/App.jsx`)가 이 API를 실제로 호출하도록 연결되어 있습니다. 백엔드가 꺼져 있으면 프론트가 자동으로 로컬 mock 동작으로 대체됩니다.
- `mission/verify` 응답 전후의 인증 진행 애니메이션(프로그레스바, 딜레이)은 프론트에서 연출하는 부분이라 그대로 유지하면 됩니다.
