import { describe, expect, it } from "vitest";
import {
  formatBrokenLinksExplanation,
  formatCopyrightExplanation,
  formatIncompleteLoadingExplanation,
  formatLinkSslExplanation,
  formatLoadBalancerExplanation,
  formatMalwareExplanation,
  formatReachabilityExplanation,
  formatSlowLoadingExplanation,
} from "../templates.js";

describe("plain-English templates", () => {
  it("formats malware explanations for clean, suspected, and confirmed sites", () => {
    expect(formatMalwareExplanation({ localFlagged: false, webRiskConfirmed: false })).toContain(
      "No malware"
    );
    expect(formatMalwareExplanation({ localFlagged: true, webRiskConfirmed: false })).toContain(
      "suspicious"
    );
    expect(formatMalwareExplanation({ localFlagged: true, webRiskConfirmed: true })).toContain(
      "flagged as dangerous"
    );
  });

  it("formats reachability explanations for 200, HTTP errors, SSL errors, and timeouts", () => {
    expect(formatReachabilityExplanation({ ok: true, httpCode: 200, sslValid: true })).toBe(
      "Website opens normally."
    );
    expect(formatReachabilityExplanation({ ok: false, httpCode: 502, sslValid: true })).toContain(
      "502 error"
    );
    expect(formatReachabilityExplanation({ ok: false, httpCode: 200, sslValid: false })).toContain(
      "SSL"
    );
    expect(formatReachabilityExplanation({ ok: false, httpCode: null, sslValid: null })).toContain(
      "could not be opened"
    );
  });

  it("formats slow loading (> 3s vs > 6s severe in text only)", () => {
    expect(formatSlowLoadingExplanation(2200)).toContain("acceptable speed");
    const over3 = formatSlowLoadingExplanation(4500);
    expect(over3).toContain("5 seconds");
    expect(over3).not.toContain("severe");

    const over6 = formatSlowLoadingExplanation(9100);
    expect(over6).toContain("9 seconds");
    expect(over6).toContain("severe");
  });

  it("always words load balancer result as 'likely needs'", () => {
    expect(formatLoadBalancerExplanation(true)).toContain("likely needs");
    expect(formatLoadBalancerExplanation(false)).toContain("10 parallel requests");
  });

  it("formats copyright, broken links, and incomplete loading", () => {
    expect(formatCopyrightExplanation(2019, 2026)).toBe(
      "Footer says 2019. The site looks out of date."
    );
    expect(formatCopyrightExplanation(null, 2026)).toContain("No copyright year found");
    expect(formatCopyrightExplanation(2026, 2026)).toContain("up to date");
    expect(formatBrokenLinksExplanation(2)).toContain("2 broken links");
    expect(formatBrokenLinksExplanation(0)).toContain("work properly");
    expect(formatLinkSslExplanation(2)).toBe(
      "2 links on this page point to sites with a security certificate problem."
    );
    expect(formatLinkSslExplanation(0)).toContain("valid security certificates");
    expect(
      formatIncompleteLoadingExplanation({ failedAssetsCount: 1, consoleErrorsCount: 0 })
    ).toContain("does not load fully");
  });
});
