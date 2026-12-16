import cors from "cors";
import express from "express";
import { createRateLimiter } from "./middleware/rateLimit.js";
import { readOnlyGuard } from "./middleware/readOnlyGuard.js";
import { companiesRouter } from "./routes/companies.js";
import { exportRouter } from "./routes/export.js";
import { filtersRouter } from "./routes/filters.js";
import { healthRouter } from "./routes/health.js";

export interface CreateAppOptions {
  disableRateLimit?: boolean;
  generalLimit?: number;
  exportLimit?: number;
}

export function createApp(options: CreateAppOptions = {}) {
  const app = express();

  const rawOrigin = (process.env.ALLOWED_ORIGIN || "http://localhost:5173").trim();
  const normalizedOrigins = rawOrigin
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  const corsOrigin =
    normalizedOrigins.includes("*")
      ? "*"
      : normalizedOrigins.length === 1
        ? normalizedOrigins[0]
        : normalizedOrigins;
  app.use(cors({ origin: corsOrigin, methods: ["GET"] }));

  app.use((_req, res, next) => {
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    next();
  });

  app.use(readOnlyGuard);

  if (!options.disableRateLimit) {
    app.use(
      "/api/export",
      createRateLimiter({
        windowMs: 60_000,
        maxRequests: options.exportLimit ?? 5,
        message: "Too many export requests. Please wait a minute before trying again.",
      })
    );
    app.use(
      "/api",
      createRateLimiter({
        windowMs: 60_000,
        maxRequests: options.generalLimit ?? 60,
        message: "Too many requests. Please wait a moment before trying again.",
      })
    );
  }

  app.use("/api", healthRouter);
  app.use("/api", filtersRouter);
  app.use("/api", companiesRouter);
  app.use("/api", exportRouter);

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

export default createApp();
