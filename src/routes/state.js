import { Router } from "express";
import { state } from "../store.js";

const router = Router();

router.get("/", (req, res) => {
  res.json(state);
});

export default router;
