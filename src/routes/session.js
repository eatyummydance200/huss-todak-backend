import { Router } from "express";
import { resetState } from "../store.js";

const router = Router();

// 세션(레벨/미션수/미션상태)을 초기값으로 리셋합니다.
router.post("/reset", (req, res) => {
  res.json(resetState());
});

export default router;
