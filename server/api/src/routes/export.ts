import ExcelJS from "exceljs";
import {
  ISSUE_TYPE_LABELS,
  MAX_EXPORT_ROWS,
  STATUS_LABELS,
  type IssueType,
  type ValidatedCompanyQuery,
} from "@web-audit/shared";
import { CompanyModel } from "@web-audit/shared/models";
import { Router } from "express";
import { connectToDatabase } from "../db/connect.js";
import { validateCompanyQueryMiddleware } from "../middleware/validateQuery.js";
import { buildMongoCompanyFilter, getEffectiveStatus, getLookupMaps } from "../utils/companyFilter.js";
import { buildCsvDocument, sanitizeFormulaCell } from "../utils/csv.js";

export const exportRouter = Router();

const EXPORT_COLUMNS = [
  { header: "Company Name", key: "name", width: 36 },
  { header: "District", key: "district", width: 18 },
  { header: "Category", key: "category", width: 24 },
  { header: "Phone", key: "phone", width: 18 },
  { header: "Address", key: "address", width: 42 },
  { header: "Website", key: "website", width: 34 },
  { header: "Status", key: "status", width: 16 },
  { header: "Main Issue", key: "mainIssue", width: 26 },
  { header: "Developer", key: "developer", width: 24 },
  { header: "Platform", key: "platform", width: 16 },
  { header: "Last Audited", key: "lastAudited", width: 15 },
  { header: "All Issues", key: "allIssues", width: 45 },
  { header: "Copyright Year", key: "copyrightYear", width: 15 },
  { header: "Copyright Status", key: "copyrightStatus", width: 16 },
  { header: "Broken Links", key: "brokenLinks", width: 14 },
  { header: "Link SSL Issues", key: "linkSslIssues", width: 16 },
] as const;

const COPYRIGHT_LABELS: Record<string, string> = {
  current: "Current",
  outdated: "Outdated",
  no_year: "No year",
  missing: "Missing",
};

function formatAllIssues(issueTypes: readonly string[], status: string): string {
  if (issueTypes.length === 0) {
    return status === "healthy" ? "No issues" : "";
  }
  return issueTypes
    .map((key) => ISSUE_TYPE_LABELS[key as IssueType] ?? key)
    .join(", ");
}

async function fetchExportRows(query: ValidatedCompanyQuery) {
  await connectToDatabase();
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

  return companies.map((c) => {
    const effectiveStatus = getEffectiveStatus(c);
    const statusLabel = STATUS_LABELS[effectiveStatus] ?? effectiveStatus;
    const allIssues = formatAllIssues(c.issueTypes ?? [], effectiveStatus);
    const checkedLinks = c.checkedLinksCount ?? 0;
    const brokenLinks = c.brokenLinksCount ?? 0;

    return {
      statusKey: effectiveStatus,
      values: {
        name: c.name,
        district: districtMap.get(String(c.districtId)) ?? "",
        category: categoryMap.get(String(c.categoryId)) ?? "",
        phone: c.phone ?? "",
        address: c.address ?? "",
        website: c.websiteUrl ?? "",
        status: statusLabel,
        mainIssue: c.mainIssue ?? "",
        developer: c.developerName ?? "",
        platform: c.platform ?? "",
        lastAudited: c.lastAuditedAt ? new Date(c.lastAuditedAt).toISOString().slice(0, 10) : "",
        allIssues,
        copyrightYear: c.copyrightYear ?? "",
        copyrightStatus: c.copyrightStatus
          ? (COPYRIGHT_LABELS[c.copyrightStatus] ?? c.copyrightStatus)
          : "",
        brokenLinks: c.hasWebsite && checkedLinks > 0 ? `${brokenLinks} / ${checkedLinks}` : "",
        linkSslIssues: c.hasWebsite && (c.linkSslIssuesCount ?? 0) > 0 ? c.linkSslIssuesCount : "",
      },
    };
  });
}

exportRouter.get("/export/csv", validateCompanyQueryMiddleware, async (_req, res) => {
  try {
    const rows = await fetchExportRows(res.locals.companyQuery!);
    const headers = EXPORT_COLUMNS.map((col) => col.header);
    const matrix = rows.map((row) =>
      EXPORT_COLUMNS.map((col) => row.values[col.key])
    );

    const csvContent = buildCsvDocument(headers, matrix);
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

const STATUS_CELL_STYLES: Record<string, { bg: string; fg: string }> = {
  critical: { bg: "FFFEE2E2", fg: "FFB91C1C" },
  has_issues: { bg: "FFFEF3C7", fg: "FFB45309" },
  healthy: { bg: "FFDCFCE7", fg: "FF15803D" },
  no_website: { bg: "FFDBEAFE", fg: "FF1D4ED8" },
};

exportRouter.get("/export/xlsx", validateCompanyQueryMiddleware, async (_req, res) => {
  try {
    const rows = await fetchExportRows(res.locals.companyQuery!);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Website Audit Software";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet("Website Audit Report", {
      views: [{ state: "frozen", ySplit: 1 }],
    });

    sheet.columns = EXPORT_COLUMNS.map((col) => ({
      header: col.header,
      key: col.key,
      width: col.width,
    }));

    const headerRow = sheet.getRow(1);
    headerRow.height = 26;
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
      cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
    });

    rows.forEach((row, index) => {
      const safeRecord: Record<string, string | number> = {};
      for (const col of EXPORT_COLUMNS) {
        const val = row.values[col.key];
        safeRecord[col.key] = typeof val === "number" ? val : sanitizeFormulaCell(val);
      }

      const added = sheet.addRow(safeRecord);
      added.alignment = { vertical: "top", horizontal: "left", wrapText: true };

      const isZebra = index % 2 === 1;
      added.eachCell((cell) => {
        cell.border = {
          bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
          right: { style: "thin", color: { argb: "FFF1F5F9" } },
        };
        if (isZebra) {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
        }
      });

      const statusStyle = STATUS_CELL_STYLES[row.statusKey];
      if (statusStyle) {
        const statusCell = added.getCell("status");
        statusCell.font = { bold: true, color: { argb: statusStyle.fg } };
        statusCell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: statusStyle.bg },
        };
      }
    });

    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: EXPORT_COLUMNS.length },
    };

    const buffer = await workbook.xlsx.writeBuffer();
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", 'attachment; filename="website-audit-report.xlsx"');
    res.status(200).send(Buffer.from(buffer));
  } catch {
    res.status(503).json({
      error: {
        code: "SERVICE_UNAVAILABLE",
        message: "Could not generate Excel export. Please try again.",
      },
    });
  }
});
