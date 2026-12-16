import { validateCompanyQuery, type ValidatedCompanyQuery } from "@web-audit/shared";
import type { NextFunction, Request, Response } from "express";

declare module "express-serve-static-core" {
  interface Locals {
    companyQuery?: ValidatedCompanyQuery;
  }
}

export function validateCompanyQueryMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const parsed = validateCompanyQuery(req.query as Record<string, unknown>);
  if ("code" in parsed) {
    res.status(400).json({
      error: {
        code: parsed.code,
        message: parsed.message,
      },
    });
    return;
  }
  res.locals.companyQuery = parsed.value;
  next();
}
