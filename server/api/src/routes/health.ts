import { Router } from "express";
import { connectToDatabase } from "../db/connect.js";

export const healthRouter = Router();

healthRouter.get("/health", async (_req, res) => {
  if (process.env.MONGODB_URI) {
    try {
      await connectToDatabase();
    } catch {
      res.status(503).json({
        error: {
          code: "SERVICE_UNAVAILABLE",
          message: "Database connection is temporarily unavailable.",
        },
      });
      return;
    }
  }

  res.status(200).json({
    data: { status: "ok" },
    meta: { timestamp: new Date().toISOString() },
  });
});
