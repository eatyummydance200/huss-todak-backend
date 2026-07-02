// 프론트엔드 App.jsx의 REPLIES 배열과 동일합니다.
export const REPLIES = [
  "천천히 얘기해줘, 듣고 있어.",
  "그럴 수 있어. 무리하지 않아도 돼.",
  "오늘은 그것만으로도 충분해.",
];

// 위기 신호 감지 시 보여줄 안내. LLM 응답 문구에 의존하지 않고 항상 정확한 정보를 보여주기 위해
// 서버가 직접 관리합니다.
export const CRISIS_RESOURCES =
  "혼자 견디지 않아도 돼. 힘들 때 바로 연결할 수 있는 곳이 있어.\n" +
  "· 자살예방상담전화 1393 (24시간)\n" +
  "· 정신건강 위기상담전화 1577-0199\n" +
  "· 긴급할 땐 112 / 119";

function initialState() {
  return {
    level: 1,
    missionsDone: 0,
    // { stage: 'suggest'|'inprogress'|'verifying'|'done', lighter: boolean,
    //   title: string, desc: string, lighterDesc?: string, xp?: number } | null
    mission: null,
    // Gemini에 함께 보낼 대화 맥락. { role: 'user' | 'model', text: string }[]
    chatHistory: [],
  };
}

// 인증/사용자 구분이 없는 단일 세션 기준 인메모리 저장소.
// 서버를 재시작하면 초기화됩니다.
export const state = initialState();

export function resetState() {
  Object.assign(state, initialState());
  return state;
}
