import { classifyAuditResults, type CompanyStatus, type IssueType } from "@web-audit/shared";
import {
  AuditReportModel,
  CategoryModel,
  CompanyModel,
  DistrictModel,
} from "@web-audit/shared/models";
import { seedDatabase } from "./seedService.js";

const DEMO_PREFIX = "DEMO-";

interface DemoTemplate {
  idx: number;
  name: string;
  categoryIndex: number;
  hasWebsite: boolean;
  pendingAudit?: boolean;
  issuePreset?:
    | "healthy"
    | "malware"
    | "http_502"
    | "http_404"
    | "unreachable"
    | "ssl_error"
    | "slow_loading"
    | "severe_slow"
    | "incomplete_loading"
    | "broken_links"
    | "link_ssl"
    | "needs_load_balancer"
    | "outdated_copyright";
  checkingNow?: boolean;
  auditFailed?: boolean;
  developerName?: string;
  developerUrl?: string | null;
  platform?: string | null;
  isGenericPlatform?: boolean;
}

function buildDemoTemplates(): DemoTemplate[] {
  const presets: DemoTemplate["issuePreset"][] = [
    "healthy",
    "malware",
    "http_502",
    "http_404",
    "unreachable",
    "ssl_error",
    "slow_loading",
    "severe_slow",
    "incomplete_loading",
    "broken_links",
    "link_ssl",
    "needs_load_balancer",
    "outdated_copyright",
  ];

  const list: DemoTemplate[] = [];
  // 40 demo companies: 6 no_website, 4 pending_audit, 2 checking, 2 audit_failed, 26 audited
  for (let i = 1; i <= 40; i++) {
    const categoryIndex = (i - 1) % 3;
    if (i <= 6) {
      list.push({ idx: i, name: `Demo Local Business ${i}`, categoryIndex, hasWebsite: false });
    } else if (i <= 10) {
      list.push({
        idx: i,
        name: `Demo Pending Site ${i}`,
        categoryIndex,
        hasWebsite: true,
        pendingAudit: true,
      });
    } else if (i <= 12) {
      list.push({
        idx: i,
        name: `Demo Checking Site ${i}`,
        categoryIndex,
        hasWebsite: true,
        pendingAudit: true,
        checkingNow: true,
      });
    } else if (i <= 14) {
      list.push({
        idx: i,
        name: `Demo Failed Site ${i}`,
        categoryIndex,
        hasWebsite: true,
        auditFailed: true,
      });
    } else {
      const preset = presets[(i - 15) % presets.length]!;
      const developerName =
        i % 3 === 0 ? "Acme Web Studio" : i % 5 === 0 ? "Trichy Digital Agency" : undefined;
      const developerUrl = i % 3 === 0 ? "https://acme-web.example" : null;
      const platform =
        i % 4 === 0 ? "WordPress" : i % 7 === 0 ? "Shopify" : i % 11 === 0 ? "Wix" : null;
      list.push({
        idx: i,
        name: `Demo ${preset.replace(/_/g, " ")} Co ${i}`,
        categoryIndex,
        hasWebsite: true,
        issuePreset: preset,
        developerName,
        developerUrl,
        platform,
        isGenericPlatform: Boolean(platform),
      });
    }
  }
  return list;
}

export async function seedDemoData(): Promise<{
  companiesSeeded: number;
  reportsSeeded: number;
}> {
  await seedDatabase();
  const district = await DistrictModel.findOne({ name: "Tiruchirappalli" }).lean();
  const categories = await CategoryModel.find({ isActive: true }).sort({ name: 1 }).lean();

  if (!district || categories.length === 0) {
    throw new Error("Pilot district or categories not found.");
  }

  const templates = buildDemoTemplates();
  let companiesSeeded = 0;
  let reportsSeeded = 0;

  for (const item of templates) {
    const placeId = `${DEMO_PREFIX}${String(item.idx).padStart(3, "0")}`;
    const category = categories[item.categoryIndex % categories.length]!;
    const websiteUrl = item.hasWebsite ? `https://demo-${item.idx}.example` : null;

    if (!item.hasWebsite || item.pendingAudit || item.auditFailed) {
      const status: CompanyStatus = !item.hasWebsite
        ? "no_website"
        : item.auditFailed
          ? "audit_failed"
          : "pending_audit";
      await CompanyModel.findOneAndUpdate(
        { placeId },
        {
          $set: {
            placeId,
            name: item.name,
            phone: `+91 431 2400${String(item.idx).padStart(3, "0")}`,
            address: `${item.idx} Demo Street, Tiruchirappalli`,
            websiteUrl,
            hasWebsite: item.hasWebsite,
            districtId: district._id,
            categoryId: category._id,
            status,
            mainIssue: !item.hasWebsite ? "No website" : null,
            developerName: null,
            developerUrl: null,
            platform: null,
            isGenericPlatform: false,
            issueTypes: [],
            lastAuditedAt: null,
            claimedAt: item.checkingNow ? new Date() : null,
            auditAttempts: item.auditFailed ? 3 : item.checkingNow ? 1 : 0,
          },
        },
        { upsert: true }
      );
      companiesSeeded += 1;
      continue;
    }

    const p = item.issuePreset ?? "healthy";
    const classified = classifyAuditResults({
      currentYear: 2026,
      reachability: {
        ok: p !== "http_502" && p !== "http_404" && p !== "unreachable" && p !== "ssl_error",
        httpCode: p === "http_502" ? 502 : p === "http_404" ? 404 : p === "unreachable" ? null : 200,
        sslValid: p !== "ssl_error",
      },
      incompleteLoading: {
        failedAssetsCount: p === "incomplete_loading" ? 3 : 0,
        consoleErrorsCount: p === "incomplete_loading" ? 1 : 0,
      },
      slowLoading: {
        totalLoadTimeMs: p === "severe_slow" ? 9100 : p === "slow_loading" ? 4500 : 1800,
      },
      brokenLinks: {
        brokenCount: p === "broken_links" ? 2 : 0,
        linkSslCount: p === "link_ssl" ? 2 : 0,
      },
      copyright: { detectedYear: p === "outdated_copyright" ? 2019 : 2026 },
      loadBalancer: { isLikelyNeeded: p === "needs_load_balancer" },
      malware: {
        localFlagged: p === "malware",
        webRiskConfirmed: p === "malware",
      },
    });

    const auditedAt = new Date("2026-12-03T09:00:00.000Z");
    const company = await CompanyModel.findOneAndUpdate(
      { placeId },
      {
        $set: {
          placeId,
          name: item.name,
          phone: `+91 431 2400${String(item.idx).padStart(3, "0")}`,
          address: `${item.idx} Demo Street, Tiruchirappalli`,
          websiteUrl,
          hasWebsite: true,
          districtId: district._id,
          categoryId: category._id,
          status: classified.overallStatus,
          mainIssue: classified.mainIssue,
          developerName: item.developerName ?? null,
          developerUrl: item.developerUrl ?? null,
          platform: item.platform ?? null,
          isGenericPlatform: Boolean(item.isGenericPlatform),
          issueTypes: classified.issueTypes as IssueType[],
          lastAuditedAt: auditedAt,
          claimedAt: null,
          auditAttempts: 1,
        },
      },
      { upsert: true, new: true }
    );
    companiesSeeded += 1;

    await AuditReportModel.findOneAndUpdate(
      { companyId: company._id },
      {
        $set: {
          companyId: company._id,
          auditedUrl: websiteUrl!,
          overallStatus: classified.overallStatus,
          mainIssue: classified.mainIssue,
          developerName: item.developerName ?? null,
          developerUrl: item.developerUrl ?? null,
          platform: item.platform ?? null,
          isGenericPlatform: Boolean(item.isGenericPlatform),
          durationMs: 11500,
          checks: {
            reachability: {
              status:
                p === "http_502" || p === "http_404" || p === "unreachable" || p === "ssl_error"
                  ? "fail"
                  : "pass",
              httpCode: p === "http_502" ? 502 : p === "http_404" ? 404 : p === "unreachable" ? null : 200,
              sslValid: p !== "ssl_error",
              sslExpiry: null,
              errorType: p === "unreachable" ? "timeout" : null,
              explanation: classified.explanations.reachability,
            },
            incompleteLoading: {
              status: p === "incomplete_loading" ? "fail" : "pass",
              failedAssetsCount: p === "incomplete_loading" ? 3 : 0,
              consoleErrorsCount: p === "incomplete_loading" ? 1 : 0,
              failedUrlsSample: p === "incomplete_loading" ? [`${websiteUrl}/missing.png`] : [],
              explanation: classified.explanations.incompleteLoading,
            },
            slowLoading: {
              status: p === "slow_loading" || p === "severe_slow" ? "fail" : "pass",
              ttfbMs: 320,
              totalLoadTimeMs: p === "severe_slow" ? 9100 : p === "slow_loading" ? 4500 : 1800,
              lighthouseScore: p === "severe_slow" ? 34 : 88,
              explanation: classified.explanations.slowLoading,
            },
            brokenLinks: {
              status: p === "broken_links" || p === "link_ssl" ? "fail" : "pass",
              checkedCount: 5,
              brokenCount: p === "broken_links" ? 2 : 0,
              brokenUrlsSample: p === "broken_links" ? [`${websiteUrl}/old-page`] : [],
              linkSslCount: p === "link_ssl" ? 2 : 0,
              linkSslUrlsSample:
                p === "link_ssl" ? [`https://expired-partner-${item.idx}.example`] : [],
              linkSslExplanation: classified.explanations.linkSsl,
              explanation: classified.explanations.brokenLinks,
            },
            copyright: {
              status: p === "outdated_copyright" ? "warning" : "pass",
              detectedYear: p === "outdated_copyright" ? 2019 : 2026,
              explanation: classified.explanations.copyright,
            },
            loadBalancer: {
              status: p === "needs_load_balancer" ? "warning" : "pass",
              isLikelyNeeded: p === "needs_load_balancer",
              cdnOrLbDetected: p === "needs_load_balancer" ? null : "Cloudflare",
              parallelTestErrorRate: p === "needs_load_balancer" ? 0.3 : 0,
              parallelTestSlowdownRatio: p === "needs_load_balancer" ? 3.2 : 1.1,
              explanation: classified.explanations.loadBalancer,
            },
            malware: {
              status: p === "malware" ? "fail" : "pass",
              localFlagged: p === "malware",
              webRiskConfirmed: p === "malware",
              threatTypes: p === "malware" ? ["MALWARE"] : [],
              explanation: classified.explanations.malware,
            },
          },
        },
      },
      { upsert: true }
    );
    reportsSeeded += 1;
  }

  return { companiesSeeded, reportsSeeded };
}

export async function clearDemoData(): Promise<{
  companiesDeleted: number;
  reportsDeleted: number;
}> {
  const demoCompanies = await CompanyModel.find(
    { placeId: { $regex: /^DEMO-/ } },
    { _id: 1 }
  ).lean();
  const demoIds = demoCompanies.map((c) => c._id);

  if (demoIds.length === 0) {
    return { companiesDeleted: 0, reportsDeleted: 0 };
  }

  const [reportRes, companyRes] = await Promise.all([
    AuditReportModel.deleteMany({ companyId: { $in: demoIds } }),
    CompanyModel.deleteMany({ _id: { $in: demoIds } }),
  ]);

  return {
    companiesDeleted: companyRes.deletedCount ?? 0,
    reportsDeleted: reportRes.deletedCount ?? 0,
  };
}
