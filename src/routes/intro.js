import { Router } from "express";
import { state } from "../store.js";

const router = Router();

// 프론트 App.jsx의 초기 스크립트(포근이 인사 -> 유저 발화 -> 미션 제안 카드)를 제공합니다.
// 실제 타이밍(300/900/1500ms)은 프론트에서 그대로 연출합니다.
router.get("/", (req, res) => {
  if (!state.mission) {
    state.mission = {
      stage: "suggest",
      lighter: false,
      title: "해야 할 일 하나만 메모에 적기",
      desc: "머릿속 걱정을 메모 밖으로 꺼내면 다음 행동 문턱이 낮아져요.",
      lighterDesc: "오늘 있었던 일 한 줄만 떠올려봐도 충분해요.",
      xp: 10,
    };
  }

  res.json({
    messages: [
      { kind: "bot", text: "안녕, 나는 포근이야! 오늘 기분이 어때?", label: true },
      { kind: "user", text: "사람 연락도 싫고 답답해." },
      { kind: "mission", ...state.mission },
    ],
  });
});

export default router;
