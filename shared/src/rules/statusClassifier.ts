import type { IssueType } from "../constants/issueTypes.js";
import type { CopyrightStatus } from "../constants/statuses.js";
import {
  formatBrokenLinksExplanation,
  formatCopyrightExplanation,
  formatIncompleteLoadingExplanation,
  formatLinkSslExplanation,
  formatLoadBalancerExplanation,
  formatMalwareExplanation,
  formatReachabilityExplanation,
  formatSlowLoadingExplanation,
  SLOW_LOAD_THRESHOLD_MS,
} from "./templates.js";

export interface AuditChecksInput {
  currentYear: number;
  reachability: {
    ok: boolean;
    httpCode: number | null;
    sslValid: boolean | null;
  };
  incompleteLoading: {
    failedAssetsCount: number;
    consoleErrorsCount: number;
  };
  slowLoading: {
    totalLoadTimeMs: number | null;
  };
  brokenLinks: {
    brokenCount: number;
    linkSslCount?: number;
  };
  copyright: {
    detectedYear: number | null;
  };
  loadBalancer: {
    isLikelyNeeded: boolean;
  };
  malware: {
    localFlagged: boolean;
    webRiskConfirmed: boolean;
  };
}

export interface AuditClassificationResult {
  overallStatus: "healthy" | "has_issues" | "critical";
  mainIssue: string;
  issueTypes: IssueType[];
  copyrightStatus: CopyrightStatus;
  explanations: {
    reachability: string;
    incompleteLoading: string;
    slowLoading: string;
    brokenLinks: string;
    linkSsl: string;
    copyright: string;
    loadBalancer: string;
    malware: string;
  };
}

/**
 * Classifies a completed website audit into overall status, main issue label,
 * issueTypes array, and deterministic plain-English explanations.
 */
export function classifyAuditResults(input: AuditChecksInput): AuditClassificationResult {
  const issueTypes: IssueType[] = [];
  let hasCritical = false;
  let criticalLabel: string | null = null;
  let firstIssueLabel: string | null = null;

  const setIssue = (label: string, isCritical: boolean) => {
    if (isCritical) {
      hasCritical = true;
      criticalLabel ??= label;
    } else {
      firstIssueLabel ??= label;
    }
  };

  // 1. Malware (confirmed = critical; local suspected = has_issues)
  if (input.malware.webRiskConfirmed) {
    issueTypes.push("malware");
    setIssue("Malware link found", true);
  } else if (input.malware.localFlagged) {
    issueTypes.push("malware");
    setIssue("Suspected unsafe links", false);
  }

  // 2. Reachability & SSL (critical)
  if (input.reachability.sslValid === false) {
    issueTypes.push("ssl_error");
    setIssue("SSL certificate error", true);
  } else if (!input.reachability.ok) {
    if (input.reachability.httpCode === 502) {
      issueTypes.push("http_502");
      setIssue("502 error on page", true);
    } else if (input.reachability.httpCode === 404) {
      issueTypes.push("http_404");
      setIssue("404 error on page", true);
    } else {
      issueTypes.push("unreachable");
      const code = input.reachability.httpCode;
      setIssue(code ? `${code} error on page` : "Site unreachable", true);
    }
  }

  // 3. Incomplete loading (has_issues)
  if (
    input.incompleteLoading.failedAssetsCount > 0 ||
    input.incompleteLoading.consoleErrorsCount > 0
  ) {
    issueTypes.push("incomplete_loading");
    setIssue("Page loads incompletely", false);
  }

  // 4. Slow loading (> 3s = has_issues; > 6s stays has_issues, noted severe in explanation only)
  if (
    input.slowLoading.totalLoadTimeMs !== null &&
    input.slowLoading.totalLoadTimeMs > SLOW_LOAD_THRESHOLD_MS
  ) {
    issueTypes.push("slow_loading");
    const seconds = Math.max(1, Math.round(input.slowLoading.totalLoadTimeMs / 1000));
    setIssue(`Loads in ${seconds} sec`, false);
  }

  // 5. Broken links & link SSL issues (has_issues)
  if (input.brokenLinks.brokenCount > 0) {
    issueTypes.push("broken_links");
    setIssue(`${input.brokenLinks.brokenCount} broken link(s)`, false);
  }
  const linkSslCount = input.brokenLinks.linkSslCount ?? 0;
  if (linkSslCount > 0) {
    issueTypes.push("link_ssl");
    setIssue(`${linkSslCount} link SSL ${linkSslCount === 1 ? "issue" : "issues"}`, false);
  }

  // 6. Load balancer estimate (has_issues)
  if (input.loadBalancer.isLikelyNeeded) {
    issueTypes.push("needs_load_balancer");
    setIssue("Likely needs load balancer", false);
  }

  // 7. Copyright year (has_issues if outdated; missing year is not an error)
  if (
    input.copyright.detectedYear !== null &&
    input.copyright.detectedYear < input.currentYear
  ) {
    issueTypes.push("outdated_copyright");
    setIssue(`Copyright ${input.copyright.detectedYear}`, false);
  }

  const overallStatus: AuditClassificationResult["overallStatus"] = hasCritical
    ? "critical"
    : issueTypes.length > 0
      ? "has_issues"
      : "healthy";

  const mainIssue = criticalLabel ?? firstIssueLabel ?? "No issues";

  const copyrightStatus: CopyrightStatus = !input.reachability.ok
    ? "missing"
    : input.copyright.detectedYear === null
      ? "no_year"
      : input.copyright.detectedYear < input.currentYear
        ? "outdated"
        : "current";

  return {
    overallStatus,
    mainIssue,
    issueTypes,
    copyrightStatus,
    explanations: {
      reachability: formatReachabilityExplanation(input.reachability),
      incompleteLoading: formatIncompleteLoadingExplanation(input.incompleteLoading),
      slowLoading: formatSlowLoadingExplanation(input.slowLoading.totalLoadTimeMs),
      brokenLinks: formatBrokenLinksExplanation(input.brokenLinks.brokenCount),
      linkSsl: formatLinkSslExplanation(linkSslCount),
      copyright: formatCopyrightExplanation(input.copyright.detectedYear, input.currentYear),
      loadBalancer: formatLoadBalancerExplanation(input.loadBalancer.isLikelyNeeded),
      malware: formatMalwareExplanation(input.malware),
    },
  };
}
