import cors from "cors";
import express from "express";
import { readOnlyGuard } from "./middleware/readOnlyGuard.js";
import { healthRouter } from "./routes/health.js";

export function createApp() {
  const app = express();

  const allowedOrigin = process.env.ALLOWED_ORIGIN || "http://localhost:5173";
  app.use(cors({ origin: allowedOrigin, methods: ["GET"] }));

  app.use((_req, res, next) => {
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    next();
  });

  app.use(readOnlyGuard);
  app.use("/api", healthRouter);

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: "NOT_FOUND",
        message: "Endpoint not found.",
      },
    });
  });

  return app;
}
