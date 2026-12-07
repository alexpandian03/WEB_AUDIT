import dns from "node:dns/promises";

export interface LoadBalancerCheckResult {
  isLikelyNeeded: boolean;
  cdnOrLbDetected: string | null;
  parallelTestErrorRate: number;
  parallelTestSlowdownRatio: number;
}

export interface LoadBalancerCheckOptions {
  parallelRequests?: number;
  timeoutMs?: number;
  baselineDurationMs?: number | null;
  headers?: Record<string, string>;
  fetchFn?: typeof fetch;
  resolveCnameFn?: (hostname: string) => Promise<string[]>;
}

const MAX_PARALLEL_REQUESTS = 10;
const DEFAULT_TIMEOUT_MS = 10000;

export function detectCdnOrLbFromHeaders(headers: Record<string, string>): string | null {
  const lower = Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v.toLowerCase()])
  );

  if (lower["cf-ray"] || lower.server?.includes("cloudflare")) return "Cloudflare";
  if (lower["x-amz-cf-id"] || lower["x-amz-cf-pop"]) return "AWS CloudFront";
  if (lower["x-azure-ref"] || lower["x-msedge-ref"]) return "Azure Front Door";
  if (lower["x-fastly-request-id"] || lower["x-served-by"]?.includes("cache-")) return "Fastly";
  if (lower["x-akamai-transformed"] || lower.server?.includes("akamai")) return "Akamai";
  if (lower.via?.includes("varnish") || lower["x-varnish"]) return "Varnish / CDN";
  if (lower["x-nginx-cache"] || lower["x-proxy-cache"]) return "Reverse Proxy Cache";
  return null;
}

export function detectCdnFromCnames(cnames: string[]): string | null {
  const joined = cnames.join(" ").toLowerCase();
  if (joined.includes("cloudflare")) return "Cloudflare";
  if (joined.includes("cloudfront.net")) return "AWS CloudFront";
  if (joined.includes("elb.amazonaws.com")) return "AWS ELB";
  if (joined.includes("fastly")) return "Fastly";
  if (joined.includes("akamai") || joined.includes("edgekey") || joined.includes("edgesuite")) {
    return "Akamai";
  }
  if (joined.includes("azureedge.net") || joined.includes("azurefd.net")) return "Azure CDN";
  return null;
}

async function timedRequest(
  url: string,
  timeoutMs: number,
  fetchFn: typeof fetch
): Promise<{ ok: boolean; durationMs: number }> {
  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(url, {
      method: "GET",
      headers: { "User-Agent": "WebsiteAuditBot/1.0 (+internal-audit)" },
      signal: controller.signal,
    });
    clearTimeout(timer);
    return { ok: res.status < 500, durationMs: Math.max(1, Date.now() - start) };
  } catch {
    clearTimeout(timer);
    return { ok: false, durationMs: Math.max(1, Date.now() - start) };
  }
}

export async function estimateLoadBalancerNeed(
  targetUrl: string,
  options: LoadBalancerCheckOptions = {}
): Promise<LoadBalancerCheckResult> {
  const envParallel = Number(process.env.LOAD_BALANCER_PARALLEL_REQUESTS) || MAX_PARALLEL_REQUESTS;
  const parallelCount = Math.max(
    1,
    Math.min(options.parallelRequests ?? envParallel, MAX_PARALLEL_REQUESTS)
  );
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchFn = options.fetchFn ?? fetch;
  const resolveCnameFn = options.resolveCnameFn ?? ((h: string) => dns.resolveCname(h));

  let cdnOrLbDetected = options.headers ? detectCdnOrLbFromHeaders(options.headers) : null;
  if (!cdnOrLbDetected) {
    try {
      const hostname = new URL(targetUrl).hostname;
      const cnames = await resolveCnameFn(hostname);
      cdnOrLbDetected = detectCdnFromCnames(cnames);
    } catch {
      // No CNAME or DNS lookup unsupported (e.g., apex domain / IP)
    }
  }

  let baselineMs = options.baselineDurationMs ?? null;
  if (!baselineMs || baselineMs <= 0) {
    const single = await timedRequest(targetUrl, timeoutMs, fetchFn);
    baselineMs = single.durationMs;
  }

  const results = await Promise.all(
    Array.from({ length: parallelCount }, () => timedRequest(targetUrl, timeoutMs, fetchFn))
  );

  const errorCount = results.filter((r) => !r.ok).length;
  const avgParallelMs =
    results.reduce((sum, r) => sum + r.durationMs, 0) / Math.max(1, results.length);

  const parallelTestErrorRate = Number((errorCount / parallelCount).toFixed(2));
  const parallelTestSlowdownRatio = Number((avgParallelMs / Math.max(1, baselineMs)).toFixed(2));

  const isLikelyNeeded =
    parallelTestErrorRate >= 0.2 ||
    (!cdnOrLbDetected && parallelTestSlowdownRatio >= 2.5 && avgParallelMs >= 300);

  return {
    isLikelyNeeded,
    cdnOrLbDetected,
    parallelTestErrorRate,
    parallelTestSlowdownRatio,
  };
}
