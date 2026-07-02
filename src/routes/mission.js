import { Router } from "express";
import { state } from "../store.js";

const router = Router();

function requireMission(req, res, next) {
  if (!state.mission) {
    return res
      .status(409)
      .json({ error: "활성화된 미션이 없습니다. 먼저 /api/intro를 호출하세요." });
  }
  next();
}

router.use(requireMission);

// 미션 수락: suggest -> inprogress
router.post("/accept", (req, res) => {
  state.mission.stage = "inprogress";
  res.json({ state, userMessage: "어떻게 하는거야?" });
});

// "조금 더 가볍게" 요청
router.post("/lighter", (req, res) => {
  state.mission.lighter = true;
  res.json({ state, userMessage: "조금 더 가볍게 해줘." });
});

// 사진 인증 완료: 미션 완료 처리 + 레벨업
// (진행 중 애니메이션/딜레이는 프론트에서 연출하고, 이 API는 결과만 반영합니다)
router.post("/verify", (req, res) => {
  state.mission.stage = "done";
  state.missionsDone += 1;
  state.level += 1;

  res.json({
    state,
    botMessage: `"${state.mission.title}" 오늘도 한 걸음 나아갔어! 잘했어 :)`,
  });
});

export default router;
