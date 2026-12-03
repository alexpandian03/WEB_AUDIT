import { Router } from "express";

export const healthRouter = Router();

healthRouter.get("/health", (_req, res) => {
  res.status(200).json({
    data: { status: "ok" },
    meta: { timestamp: new Date().toISOString() },
  });
});
