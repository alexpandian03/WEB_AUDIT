import type { NextFunction, Request, Response } from "express";

/**
 * Enforces strictly read-only GET access across the entire API.
 */
export function readOnlyGuard(req: Request, res: Response, next: NextFunction): void {
  if (req.method !== "GET") {
    res.status(405).json({
      error: {
        code: "METHOD_NOT_ALLOWED",
        message: "This API is read-only. Only GET requests are allowed.",
      },
    });
    return;
  }
  next();
}
