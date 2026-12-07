import { describe, expect, it } from "vitest";
import { classifyAuditResults, type AuditChecksInput } from "../statusClassifier.js";

function makeHealthyInput(): AuditChecksInput {
  return {
    currentYear: 2026,
    reachability: { ok: true, httpCode: 200, sslValid: true },
    incompleteLoading: { failedAssetsCount: 0, consoleErrorsCount: 0 },
    slowLoading: { totalLoadTimeMs: 1800 },
    brokenLinks: { brokenCount: 0 },
    copyright: { detectedYear: 2026 },
    loadBalancer: { isLikelyNeeded: false },
    malware: { localFlagged: false, webRiskConfirmed: false },
  };
}

describe("classifyAuditResults", () => {
  it("returns healthy when all checks pass (even if copyright year is missing)", () => {
    const input = makeHealthyInput();
    input.copyright.detectedYear = null;
    const res = classifyAuditResults(input);
    expect(res.overallStatus).toBe("healthy");
    expect(res.mainIssue).toBe("No issues");
    expect(res.issueTypes).toEqual([]);
  });

  it("marks confirmed malware as critical", () => {
    const input = makeHealthyInput();
    input.malware = { localFlagged: true, webRiskConfirmed: true };
    const res = classifyAuditResults(input);
    expect(res.overallStatus).toBe("critical");
    expect(res.mainIssue).toBe("Malware link found");
    expect(res.issueTypes).toContain("malware");
  });

  it("marks 502 and expired SSL as critical", () => {
    const input502 = makeHealthyInput();
    input502.reachability = { ok: false, httpCode: 502, sslValid: true };
    const res502 = classifyAuditResults(input502);
    expect(res502.overallStatus).toBe("critical");
    expect(res502.issueTypes).toContain("http_502");

    const inputSsl = makeHealthyInput();
    inputSsl.reachability = { ok: true, httpCode: 200, sslValid: false };
    const resSsl = classifyAuditResults(inputSsl);
    expect(resSsl.overallStatus).toBe("critical");
    expect(resSsl.issueTypes).toContain("ssl_error");
  });

  it("keeps status as has_issues for > 3s and > 6s load times while marking > 6s severe in text only", () => {
    const input = makeHealthyInput();
    input.slowLoading.totalLoadTimeMs = 9200;
    const res = classifyAuditResults(input);
    expect(res.overallStatus).toBe("has_issues");
    expect(res.issueTypes).toEqual(["slow_loading"]);
    expect(res.explanations.slowLoading).toContain("severe");
  });

  it("collects multiple has_issues flags and uses 'likely needs' for load balancer", () => {
    const input = makeHealthyInput();
    input.incompleteLoading.failedAssetsCount = 2;
    input.brokenLinks.brokenCount = 3;
    input.loadBalancer.isLikelyNeeded = true;
    input.copyright.detectedYear = 2019;
    const res = classifyAuditResults(input);
    expect(res.overallStatus).toBe("has_issues");
    expect(res.issueTypes).toEqual([
      "incomplete_loading",
      "broken_links",
      "needs_load_balancer",
      "outdated_copyright",
    ]);
    expect(res.explanations.loadBalancer).toContain("likely needs");
  });

  it("marks link SSL issues as has_issues with link_ssl issueType", () => {
    const input = makeHealthyInput();
    input.brokenLinks = { brokenCount: 0, linkSslCount: 2 };
    const res = classifyAuditResults(input);
    expect(res.overallStatus).toBe("has_issues");
    expect(res.issueTypes).toEqual(["link_ssl"]);
    expect(res.mainIssue).toBe("2 link SSL issues");
    expect(res.explanations.linkSsl).toContain("security certificate problem");
  });
});
