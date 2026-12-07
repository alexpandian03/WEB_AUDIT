export interface LinkCheckResult {
  checkedCount: number;
  brokenCount: number;
  brokenUrlsSample: string[];
  linkSslCount: number;
  linkSslUrlsSample: string[];
}

export interface LinkCheckOptions {
  maxLinks?: number;
  perLinkTimeoutMs?: number;
  totalTimeoutMs?: number;
  delayMs?: number;
  fetchFn?: typeof fetch;
}

const DEFAULT_MAX_LINKS = 25;
const DEFAULT_PER_LINK_TIMEOUT_MS = 5000;
const DEFAULT_TOTAL_TIMEOUT_MS = 15000;
const DEFAULT_DELAY_MS = 50;
const MAX_SAMPLE = 5;

const SSL_ERROR_CODES = new Set([
  "CERT_HAS_EXPIRED",
  "DEPTH_ZERO_SELF_SIGNED_CERT",
  "SELF_SIGNED_CERT_IN_CHAIN",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
  "ERR_TLS_CERT_ALTNAME_INVALID",
  "ERR_CERT_COMMON_NAME_INVALID",
]);

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function filterCheckableLinks(rawLinks: string[], maxLinks: number): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of rawLinks) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        continue;
      }
      parsed.hash = "";
      const normalized = parsed.toString();
      if (!seen.has(normalized)) {
        seen.add(normalized);
        result.push(normalized);
        if (result.length >= maxLinks) {
          break;
        }
      }
    } catch {
      continue;
    }
  }

  return result;
}

function isSslCertificateError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const cause = err.cause as { code?: string; message?: string } | undefined;
  const code = cause?.code ?? (err as { code?: string }).code;
  if (code && SSL_ERROR_CODES.has(code)) {
    return true;
  }
  const combinedMsg = `${err.message} ${cause?.message ?? ""}`.toLowerCase();
  return (
    combinedMsg.includes("certificate") ||
    combinedMsg.includes("self signed") ||
    combinedMsg.includes("self-signed") ||
    combinedMsg.includes("altnames")
  );
}

async function requestWithTimeout(
  url: string,
  method: "HEAD" | "GET",
  timeoutMs: number,
  fetchFn: typeof fetch
): Promise<{ status: number } | { errorType: "ssl" | "network" }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(url, {
      method,
      redirect: "follow",
      headers: { "User-Agent": "WebsiteAuditBot/1.0 (+internal-audit)" },
      signal: controller.signal,
    });
    clearTimeout(timer);
    return { status: res.status };
  } catch (err) {
    clearTimeout(timer);
    const isHttps = url.toLowerCase().startsWith("https://");
    return { errorType: isHttps && isSslCertificateError(err) ? "ssl" : "network" };
  }
}

function isBrokenStatus(status: number): boolean {
  return status === 404 || status >= 500;
}

export async function checkHomePageLinks(
  rawLinks: string[],
  options: LinkCheckOptions = {}
): Promise<LinkCheckResult> {
  const maxLinks = options.maxLinks ?? DEFAULT_MAX_LINKS;
  const perLinkTimeoutMs = options.perLinkTimeoutMs ?? DEFAULT_PER_LINK_TIMEOUT_MS;
  const totalTimeoutMs = options.totalTimeoutMs ?? DEFAULT_TOTAL_TIMEOUT_MS;
  const delayMs = options.delayMs ?? DEFAULT_DELAY_MS;
  const fetchFn = options.fetchFn ?? fetch;

  const links = filterCheckableLinks(rawLinks, maxLinks);
  const startTime = Date.now();
  const brokenUrlsSample: string[] = [];
  const linkSslUrlsSample: string[] = [];
  let checkedCount = 0;
  let brokenCount = 0;
  let linkSslCount = 0;

  for (let i = 0; i < links.length; i++) {
    if (Date.now() - startTime >= totalTimeoutMs) {
      break;
    }
    const url = links[i]!;
    if (i > 0 && delayMs > 0) {
      await sleep(delayMs);
    }

    checkedCount += 1;
    let res = await requestWithTimeout(url, "HEAD", perLinkTimeoutMs, fetchFn);
    if (
      ("errorType" in res && res.errorType === "network") ||
      ("status" in res && (res.status === 405 || res.status === 501 || res.status === 403))
    ) {
      res = await requestWithTimeout(url, "GET", perLinkTimeoutMs, fetchFn);
    }

    if ("errorType" in res) {
      if (res.errorType === "ssl") {
        linkSslCount += 1;
        if (linkSslUrlsSample.length < MAX_SAMPLE) {
          linkSslUrlsSample.push(url);
        }
      } else {
        brokenCount += 1;
        if (brokenUrlsSample.length < MAX_SAMPLE) {
          brokenUrlsSample.push(url);
        }
      }
      continue;
    }

    if (isBrokenStatus(res.status)) {
      brokenCount += 1;
      if (brokenUrlsSample.length < MAX_SAMPLE) {
        brokenUrlsSample.push(url);
      }
    }
  }

  return {
    checkedCount,
    brokenCount,
    brokenUrlsSample,
    linkSslCount,
    linkSslUrlsSample,
  };
}
