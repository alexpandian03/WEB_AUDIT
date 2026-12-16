import { classifyAuditResults } from "@web-audit/shared";
import { AuditReportModel, CompanyModel, type CompanyDoc } from "@web-audit/shared/models";
import { chromium, type Browser } from "playwright";
import { checkWithBrowser, type BrowserCheckOptions } from "../auditors/browserChecker.js";
import { checkHttpReachability, type HttpCheckOptions } from "../auditors/httpChecker.js";
import { runLighthouseCheck, type LighthouseOptions } from "../auditors/lighthouseRunner.js";
import { checkHomePageLinks, type LinkCheckOptions } from "../auditors/linkChecker.js";
import {
  estimateLoadBalancerNeed,
  type LoadBalancerCheckOptions,
} from "../auditors/loadBalancerEstimator.js";
import { scanForMalware, type MalwareScanOptions } from "../auditors/malwareScanner.js";
import { detectGenericPlatform } from "../auditors/platformDetector.js";
import { runAuditQueue, type AuditQueueSummary } from "../queue/auditQueue.js";
import { loadLocalBlocklist } from "./blocklistSync.js";

export interface AuditPipelineOptions {
  httpOptions?: HttpCheckOptions;
  browserOptions?: BrowserCheckOptions;
  lighthouseOptions?: LighthouseOptions;
  linkOptions?: LinkCheckOptions;
  loadBalancerOptions?: LoadBalancerCheckOptions;
  malwareOptions?: MalwareScanOptions;
  currentYear?: number;
}

export async function auditSingleCompany(
  company: CompanyDoc,
  options: AuditPipelineOptions = {}
): Promise<void> {
  if (!company.websiteUrl) {
    await CompanyModel.updateOne(
      { _id: company._id },
      { $set: { status: "no_website", hasWebsite: false, claimedAt: null } }
    );
    return;
  }

  const startMs = Date.now();
  const currentYear = options.currentYear ?? new Date().getUTCFullYear();
  const reach = await checkHttpReachability(company.websiteUrl, options.httpOptions);

  let failedAssetsCount = 0;
  let failedUrlsSample: string[] = [];
  let consoleErrorsCount = 0;
  let ttfbMs: number | null = null;
  let totalLoadTimeMs: number | null = null;
  let detectedYear: number | null = null;
  let developerName: string | null = null;
  let developerUrl: string | null = null;
  let platform: string | null = null;
  let isGenericPlatform = false;
  let lighthouseScore: number | null = null;
  let checkedLinksCount = 0;
  let brokenLinksCount = 0;
  let brokenUrlsSample: string[] = [];
  let linkSslCount = 0;
  let linkSslUrlsSample: string[] = [];
  let isLikelyNeeded = false;
  let cdnOrLbDetected: string | null = null;
  let parallelTestErrorRate: number | null = null;
  let parallelTestSlowdownRatio: number | null = null;
  let localFlagged = false;
  let webRiskConfirmed = false;
  let threatTypes: string[] = [];

  if (reach.ok) {
    const browserRes = await checkWithBrowser(reach.finalUrl, options.browserOptions);
    failedAssetsCount = browserRes.failedAssetsCount;
    failedUrlsSample = browserRes.failedUrlsSample;
    consoleErrorsCount = browserRes.consoleErrorsCount;
    ttfbMs = browserRes.ttfbMs;
    totalLoadTimeMs = browserRes.totalLoadTimeMs;
    detectedYear = browserRes.detectedYear;
    developerName = browserRes.developerName;
    developerUrl = browserRes.developerUrl;
    const platformRes = detectGenericPlatform({
      metaGenerator: browserRes.metaGenerator,
      headers: reach.headers,
      assetUrls: browserRes.assetUrls,
      footerText: browserRes.footerText,
    });
    platform = platformRes.platform;
    isGenericPlatform = platformRes.isGenericPlatform;

    const [lhRes, linkRes, lbRes, malwareRes] = await Promise.all([
      runLighthouseCheck(reach.finalUrl, options.lighthouseOptions),
      checkHomePageLinks(browserRes.links, options.linkOptions),
      estimateLoadBalancerNeed(reach.finalUrl, {
        ...options.loadBalancerOptions,
        headers: reach.headers,
        baselineDurationMs: browserRes.totalLoadTimeMs,
      }),
      scanForMalware(
        {
          initialUrl: company.websiteUrl,
          finalUrl: browserRes.finalUrl,
          links: browserRes.links,
          hiddenIframeCount: browserRes.hiddenIframeCount,
          obfuscatedScriptCount: browserRes.obfuscatedScriptCount,
        },
        options.malwareOptions
      ),
    ]);

    lighthouseScore = lhRes.performanceScore;
    checkedLinksCount = linkRes.checkedCount;
    brokenLinksCount = linkRes.brokenCount;
    brokenUrlsSample = linkRes.brokenUrlsSample;
    linkSslCount = linkRes.linkSslCount;
    linkSslUrlsSample = linkRes.linkSslUrlsSample;
    isLikelyNeeded = lbRes.isLikelyNeeded;
    cdnOrLbDetected = lbRes.cdnOrLbDetected;
    parallelTestErrorRate = lbRes.parallelTestErrorRate;
    parallelTestSlowdownRatio = lbRes.parallelTestSlowdownRatio;
    localFlagged = malwareRes.localFlagged;
    webRiskConfirmed = malwareRes.webRiskConfirmed;
    threatTypes = malwareRes.threatTypes;
  }

  const classified = classifyAuditResults({
    currentYear,
    reachability: {
      ok: reach.ok,
      httpCode: reach.httpCode,
      sslValid: reach.sslValid,
    },
    incompleteLoading: { failedAssetsCount, consoleErrorsCount },
    slowLoading: { totalLoadTimeMs },
    brokenLinks: { brokenCount: brokenLinksCount, linkSslCount },
    copyright: { detectedYear },
    loadBalancer: { isLikelyNeeded },
    malware: { localFlagged, webRiskConfirmed },
  });

  const durationMs = Math.max(1, Date.now() - startMs);
  const now = new Date();

  await AuditReportModel.findOneAndUpdate(
    { companyId: company._id },
    {
      $set: {
        companyId: company._id,
        auditedUrl: reach.finalUrl,
        overallStatus: classified.overallStatus,
        mainIssue: classified.mainIssue,
        developerName,
        developerUrl,
        platform,
        isGenericPlatform,
        durationMs,
        checks: {
          reachability: {
            status: reach.ok && reach.sslValid !== false ? "pass" : "fail",
            httpCode: reach.httpCode,
            sslValid: reach.sslValid,
            sslExpiry: reach.sslExpiry,
            errorType: reach.errorType,
            explanation: classified.explanations.reachability,
          },
          incompleteLoading: {
            status: !reach.ok
              ? "not_found"
              : failedAssetsCount > 0 || consoleErrorsCount > 0
                ? "fail"
                : "pass",
            failedAssetsCount,
            consoleErrorsCount,
            failedUrlsSample,
            explanation: classified.explanations.incompleteLoading,
          },
          slowLoading: {
            status: !reach.ok
              ? "not_found"
              : totalLoadTimeMs !== null && totalLoadTimeMs > 3000
                ? "fail"
                : "pass",
            ttfbMs,
            totalLoadTimeMs,
            lighthouseScore,
            explanation: classified.explanations.slowLoading,
          },
          brokenLinks: {
            status: !reach.ok ? "not_found" : brokenLinksCount > 0 || linkSslCount > 0 ? "fail" : "pass",
            checkedCount: checkedLinksCount,
            brokenCount: brokenLinksCount,
            brokenUrlsSample,
            linkSslCount,
            linkSslUrlsSample,
            linkSslExplanation: classified.explanations.linkSsl,
            explanation: classified.explanations.brokenLinks,
          },
          copyright: {
            status: !reach.ok || detectedYear === null ? "not_found" : detectedYear < currentYear ? "warning" : "pass",
            detectedYear,
            explanation: classified.explanations.copyright,
          },
          loadBalancer: {
            status: !reach.ok ? "not_found" : isLikelyNeeded ? "warning" : "pass",
            isLikelyNeeded,
            cdnOrLbDetected,
            parallelTestErrorRate,
            parallelTestSlowdownRatio,
            explanation: classified.explanations.loadBalancer,
          },
          malware: {
            status: webRiskConfirmed ? "fail" : localFlagged ? "warning" : "pass",
            localFlagged,
            webRiskConfirmed,
            threatTypes,
            explanation: classified.explanations.malware,
          },
        },
      },
    },
    { upsert: true, new: true }
  );

  await CompanyModel.updateOne(
    { _id: company._id },
    {
      $set: {
        status: classified.overallStatus,
        mainIssue: classified.mainIssue,
        developerName,
        developerUrl,
        platform,
        isGenericPlatform,
        issueTypes: classified.issueTypes,
        copyrightYear: detectedYear,
        copyrightStatus: classified.copyrightStatus,
        brokenLinksCount,
        checkedLinksCount,
        linkSslIssuesCount: linkSslCount,
        lastAuditedAt: now,
        claimedAt: null,
      },
    }
  );
}

export async function runPendingAudits(options: {
  limit?: number;
  concurrency?: number;
  pipelineOptions?: AuditPipelineOptions;
} = {}): Promise<AuditQueueSummary> {
  const blocklist = options.pipelineOptions?.malwareOptions?.blocklist ?? (await loadLocalBlocklist());
  let browser: Browser | null = null;

  try {
    browser = options.pipelineOptions?.browserOptions?.browser ?? (await chromium.launch({ headless: true }));
    return await runAuditQueue(
      (company) =>
        auditSingleCompany(company, {
          ...options.pipelineOptions,
          browserOptions: { ...options.pipelineOptions?.browserOptions, browser: browser! },
          malwareOptions: { ...options.pipelineOptions?.malwareOptions, blocklist },
        }),
      {
        limit: options.limit,
        concurrency: options.concurrency,
      }
    );
  } finally {
    if (browser && !options.pipelineOptions?.browserOptions?.browser) {
      await browser.close().catch(() => undefined);
    }
  }
}
