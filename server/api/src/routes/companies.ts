import { isValidObjectId, STATUS_LABELS, type CompanyStatus } from "@web-audit/shared";
import { AuditReportModel, CompanyModel } from "@web-audit/shared/models";
import { Router } from "express";
import { connectToDatabase } from "../db/connect.js";
import { validateCompanyQueryMiddleware } from "../middleware/validateQuery.js";
import { buildMongoCompanyFilter, getEffectiveStatus, getLookupMaps } from "../utils/companyFilter.js";

export const companiesRouter = Router();

companiesRouter.get("/companies/summary", validateCompanyQueryMiddleware, async (_req, res) => {
  try {
    await connectToDatabase();
    const query = res.locals.companyQuery!;
    const filter = buildMongoCompanyFilter(query);

    const [
      grouped,
      websiteSummaryAgg,
    ] = await Promise.all([
      CompanyModel.aggregate<{ _id: CompanyStatus; count: number }>([
        { $match: filter },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      CompanyModel.aggregate<{
        _id: null;
        totalWebsites: number;
        brokenLinks: number;
        noneFound: number;
        sslIssues: number;
        copyrightCurrent: number;
        copyrightOutdated: number;
        copyrightNoYear: number;
        copyrightMissing: number;
        copyrightUnknown: number;
        pendingOrChecking: number;
        auditedWebsites: number;
      }>([
        { $match: { ...filter, hasWebsite: true } },
        {
          $group: {
            _id: null,
            totalWebsites: { $sum: 1 },
            brokenLinks: { $sum: { $cond: [{ $gt: ["$brokenLinksCount", 0] }, 1, 0] } },
            noneFound: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$brokenLinksCount", 0] },
                      { $eq: ["$linkSslIssuesCount", 0] },
                      { $in: ["$status", ["healthy", "has_issues", "critical"]] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            sslIssues: { $sum: { $cond: [{ $gt: ["$linkSslIssuesCount", 0] }, 1, 0] } },
            copyrightCurrent: { $sum: { $cond: [{ $eq: ["$copyrightStatus", "current"] }, 1, 0] } },
            copyrightOutdated: { $sum: { $cond: [{ $eq: ["$copyrightStatus", "outdated"] }, 1, 0] } },
            copyrightNoYear: { $sum: { $cond: [{ $eq: ["$copyrightStatus", "no_year"] }, 1, 0] } },
            copyrightMissing: { $sum: { $cond: [{ $eq: ["$copyrightStatus", "missing"] }, 1, 0] } },
            copyrightUnknown: { $sum: { $cond: [{ $eq: ["$copyrightStatus", null] }, 1, 0] } },
            pendingOrChecking: { $sum: { $cond: [{ $eq: ["$status", "pending_audit"] }, 1, 0] } },
            auditedWebsites: {
              $sum: {
                $cond: [{ $in: ["$status", ["healthy", "has_issues", "critical", "audit_failed"]] }, 1, 0],
              },
            },
          },
        },
      ]),
    ]);

    let companiesFound = 0;
    let noWebsite = 0;
    let hasIssues = 0;
    let critical = 0;

    for (const row of grouped) {
      companiesFound += row.count;
      if (row._id === "no_website") noWebsite = row.count;
      if (row._id === "has_issues") hasIssues = row.count;
      if (row._id === "critical") critical = row.count;
    }

    const ws = websiteSummaryAgg[0];

    res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate");
    res.status(200).json({
      data: {
        companiesFound,
        noWebsite,
        hasIssues,
        critical,
        websiteStats: {
          totalWebsites: ws?.totalWebsites ?? 0,
          brokenLinks: ws?.brokenLinks ?? 0,
          noneFound: ws?.noneFound ?? 0,
          sslIssues: ws?.sslIssues ?? 0,
          copyrightCurrent: ws?.copyrightCurrent ?? 0,
          copyrightOutdated: ws?.copyrightOutdated ?? 0,
          copyrightNoYear: ws?.copyrightNoYear ?? 0,
          copyrightMissing: ws?.copyrightMissing ?? 0,
          copyrightUnknown: ws?.copyrightUnknown ?? 0,
          pendingOrChecking: ws?.pendingOrChecking ?? 0,
          auditedWebsites: ws?.auditedWebsites ?? 0,
        },
      },
      meta: { cachedSeconds: 60 },
    });
  } catch {
    res.status(503).json({
      error: {
        code: "SERVICE_UNAVAILABLE",
        message: "Could not load summary counts. Please try again.",
      },
    });
  }
});

companiesRouter.get("/companies", validateCompanyQueryMiddleware, async (_req, res) => {
  try {
    await connectToDatabase();
    const query = res.locals.companyQuery!;
    const filter = buildMongoCompanyFilter(query);
    const sortDir = query.sortOrder === "desc" ? -1 : 1;
    const skip = (query.page - 1) * query.limit;

    const [companies, total, { districtMap, categoryMap }] = await Promise.all([
      CompanyModel.find(filter)
        .sort({ [query.sortBy]: sortDir, _id: 1 })
        .skip(skip)
        .limit(query.limit)
        .lean(),
      CompanyModel.countDocuments(filter),
      getLookupMaps(),
    ]);

    const data = companies.map((c) => {
      const effectiveStatus = getEffectiveStatus(c);
      return {
        id: String(c._id),
        name: c.name,
        phone: c.phone ?? null,
        address: c.address ?? null,
        websiteUrl: c.websiteUrl ?? null,
        hasWebsite: c.hasWebsite,
        districtName: districtMap.get(String(c.districtId)) ?? "Unknown",
        categoryName: categoryMap.get(String(c.categoryId)) ?? "Unknown",
        status: effectiveStatus,
        statusLabel: STATUS_LABELS[effectiveStatus] ?? effectiveStatus,
        mainIssue: c.mainIssue ?? null,
        developerName: c.developerName ?? null,
        developerUrl: c.developerUrl ?? null,
        platform: c.platform ?? null,
        isGenericPlatform: Boolean(c.isGenericPlatform),
        issueTypes: c.issueTypes ?? [],
        copyrightYear: c.copyrightYear ?? null,
        copyrightStatus: c.copyrightStatus ?? null,
        brokenLinksCount: c.brokenLinksCount ?? 0,
        checkedLinksCount: c.checkedLinksCount ?? 0,
        linkSslIssuesCount: c.linkSslIssuesCount ?? 0,
        lastAuditedAt: c.lastAuditedAt ? new Date(c.lastAuditedAt).toISOString() : null,
      };
    });

    const totalPages = Math.max(1, Math.ceil(total / query.limit));

    res.status(200).json({
      data,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
      },
    });
  } catch {
    res.status(503).json({
      error: {
        code: "SERVICE_UNAVAILABLE",
        message: "Could not load companies. Please try again.",
      },
    });
  }
});

companiesRouter.get("/companies/:id/report", async (req, res) => {
  const { id } = req.params;
  if (!id || !isValidObjectId(id)) {
    res.status(400).json({
      error: {
        code: "INVALID_ID",
        message: "Invalid company id format.",
      },
    });
    return;
  }

  try {
    await connectToDatabase();
    const [company, report] = await Promise.all([
      CompanyModel.findById(id).lean(),
      AuditReportModel.findOne({ companyId: id }).lean(),
    ]);

    if (!company || !report) {
      res.status(404).json({
        error: {
          code: "NOT_FOUND",
          message: "Audit report not found for this company.",
        },
      });
      return;
    }

    const { districtMap, categoryMap } = await getLookupMaps();

    res.status(200).json({
      data: {
        company: {
          id: String(company._id),
          name: company.name,
          phone: company.phone ?? null,
          address: company.address ?? null,
          websiteUrl: company.websiteUrl ?? null,
          districtName: districtMap.get(String(company.districtId)) ?? "Unknown",
          categoryName: categoryMap.get(String(company.categoryId)) ?? "Unknown",
          status: company.status,
          statusLabel: STATUS_LABELS[company.status as CompanyStatus] ?? company.status,
          developerName: company.developerName ?? null,
          developerUrl: company.developerUrl ?? null,
          platform: company.platform ?? null,
          isGenericPlatform: Boolean(company.isGenericPlatform),
          lastAuditedAt: company.lastAuditedAt
            ? new Date(company.lastAuditedAt).toISOString()
            : null,
        },
        report: {
          auditedUrl: report.auditedUrl,
          overallStatus: report.overallStatus,
          mainIssue: report.mainIssue,
          developerName: report.developerName ?? null,
          developerUrl: report.developerUrl ?? null,
          platform: report.platform ?? null,
          isGenericPlatform: Boolean(report.isGenericPlatform),
          durationMs: report.durationMs,
          checks: report.checks,
        },
      },
      meta: {},
    });
  } catch {
    res.status(503).json({
      error: {
        code: "SERVICE_UNAVAILABLE",
        message: "Could not load audit report. Please try again.",
      },
    });
  }
});
