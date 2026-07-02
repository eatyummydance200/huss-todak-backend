import express from "express";
import cors from "cors";
import introRouter from "./routes/intro.js";
import stateRouter from "./routes/state.js";
import missionRouter from "./routes/mission.js";
import chatRouter from "./routes/chat.js";
import sessionRouter from "./routes/session.js";

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get("/api/health", (req, res) => res.json({ ok: true }));

  app.use("/api/intro", introRouter);
  app.use("/api/state", stateRouter);
  app.use("/api/mission", missionRouter);
  app.use("/api/chat", chatRouter);
  app.use("/api/session", sessionRouter);

  app.use((req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  return app;
}
