export const SLOW_LOAD_THRESHOLD_MS = 3000;
export const SEVERE_SLOW_LOAD_THRESHOLD_MS = 6000;

export function formatMalwareExplanation(params: {
  localFlagged: boolean;
  webRiskConfirmed: boolean;
}): string {
  if (params.webRiskConfirmed) {
    return "This website contains links flagged as dangerous. Visitors may be at risk.";
  }
  if (params.localFlagged) {
    return "This website contains suspicious links or scripts that may be unsafe.";
  }
  return "No malware or unsafe links were detected.";
}

export function formatReachabilityExplanation(params: {
  ok: boolean;
  httpCode?: number | null;
  sslValid?: boolean | null;
}): string {
  if (params.ok && params.sslValid !== false) {
    return "Website opens normally.";
  }
  if (params.sslValid === false) {
    return "The website's security certificate (SSL) is expired or invalid. Visitors may see a browser warning.";
  }
  if (params.httpCode && params.httpCode >= 400) {
    return `The page shows a ${params.httpCode} error. Customers cannot open the site.`;
  }
  return "The website could not be opened. Visitors cannot reach the site.";
}

export function formatIncompleteLoadingExplanation(params: {
  failedAssetsCount: number;
  consoleErrorsCount: number;
}): string {
  if (params.failedAssetsCount > 0 || params.consoleErrorsCount > 0) {
    return "The page does not load fully. Parts of the site are missing.";
  }
  return "All page images, scripts, and styles loaded properly.";
}

export function formatSlowLoadingExplanation(totalLoadTimeMs: number | null): string {
  if (totalLoadTimeMs === null) {
    return "Page loading speed could not be measured.";
  }
  const seconds = Math.max(1, Math.round(totalLoadTimeMs / 1000));
  if (totalLoadTimeMs > SEVERE_SLOW_LOAD_THRESHOLD_MS) {
    return `The site takes ${seconds} seconds to load (severe). Most visitors leave after 3.`;
  }
  if (totalLoadTimeMs > SLOW_LOAD_THRESHOLD_MS) {
    return `The site takes ${seconds} seconds to load. Most visitors leave after 3.`;
  }
  return `Page loads within an acceptable speed (${seconds} seconds).`;
}

export function formatBrokenLinksExplanation(brokenCount: number): string {
  if (brokenCount > 0) {
    const noun = brokenCount === 1 ? "link" : "links";
    return `Found ${brokenCount} broken ${noun} on the home page. Visitors clicking them will hit errors.`;
  }
  return "All checked links on the home page work properly.";
}

export function formatLinkSslExplanation(linkSslCount: number): string {
  if (linkSslCount > 0) {
    const noun = linkSslCount === 1 ? "link" : "links";
    return `${linkSslCount} ${noun} on this page point to sites with a security certificate problem.`;
  }
  return "All checked HTTPS links have valid security certificates.";
}

export function formatLoadBalancerExplanation(isLikelyNeeded: boolean): string {
  if (isLikelyNeeded) {
    return "The server slows down under traffic and likely needs a load balancer.";
  }
  return "The server handled 10 parallel requests without significant slowdown.";
}

export function formatCopyrightExplanation(
  detectedYear: number | null,
  currentYear: number
): string {
  if (detectedYear === null) {
    return "No copyright year found in the page footer.";
  }
  if (detectedYear < currentYear) {
    return `Footer says ${detectedYear}. The site looks out of date.`;
  }
  return `Footer copyright year (${detectedYear}) is up to date.`;
}
