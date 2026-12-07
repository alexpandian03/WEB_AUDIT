import { MAX_EXPORT_ROWS, STATUS_LABELS } from "@web-audit/shared";
import { CompanyModel } from "@web-audit/shared/models";
import { Router } from "express";
import { connectToDatabase } from "../db/connect.js";
import { validateCompanyQueryMiddleware } from "../middleware/validateQuery.js";
import { buildMongoCompanyFilter, getEffectiveStatus, getLookupMaps } from "../utils/companyFilter.js";
import { buildCsvDocument } from "../utils/csv.js";

export const exportRouter = Router();

const CSV_HEADERS = [
  "Company Name",
  "District",
  "Category",
  "Phone",
  "Address",
  "Website",
  "Status",
  "Main Issue",
  "Developer",
  "Platform",
  "Last Audited",
] as const;

exportRouter.get("/export/csv", validateCompanyQueryMiddleware, async (_req, res) => {
  try {
    await connectToDatabase();
    const query = res.locals.companyQuery!;
    const filter = buildMongoCompanyFilter(query);
    const envCap = Number(process.env.MAX_EXPORT_ROWS) || MAX_EXPORT_ROWS;
    const rowCap = Math.max(1, Math.min(envCap, MAX_EXPORT_ROWS));

    const [companies, { districtMap, categoryMap }] = await Promise.all([
      CompanyModel.find(filter)
        .sort({ [query.sortBy]: query.sortOrder === "desc" ? -1 : 1, _id: 1 })
        .limit(rowCap)
        .lean(),
      getLookupMaps(),
    ]);

    const rows = companies.map((c) => {
      const effectiveStatus = getEffectiveStatus(c);
      return [
        c.name,
        districtMap.get(String(c.districtId)) ?? "",
        categoryMap.get(String(c.categoryId)) ?? "",
        c.phone ?? "",
        c.address ?? "",
        c.websiteUrl ?? "",
        STATUS_LABELS[effectiveStatus] ?? effectiveStatus,
        c.mainIssue ?? "",
        c.developerName ?? "",
        c.platform ?? "",
        c.lastAuditedAt ? new Date(c.lastAuditedAt).toISOString().slice(0, 10) : "",
      ];
    });

    const csvContent = buildCsvDocument(CSV_HEADERS, rows);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="website-audit-export.csv"');
    res.status(200).send(csvContent);
  } catch {
    res.status(503).json({
      error: {
        code: "SERVICE_UNAVAILABLE",
        message: "Could not generate CSV export. Please try again.",
      },
    });
  }
});
