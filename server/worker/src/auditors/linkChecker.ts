export interface LinkCheckResult {
  checkedCount: number;
  brokenCount: number;
  brokenUrlsSample: string[];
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
const MAX_BROKEN_SAMPLE = 5;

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

async function requestWithTimeout(
  url: string,
  method: "HEAD" | "GET",
  timeoutMs: number,
  fetchFn: typeof fetch
): Promise<{ status: number } | { error: true }> {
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
  } catch {
    clearTimeout(timer);
    return { error: true };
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
  let checkedCount = 0;
  let brokenCount = 0;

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
    if ("error" in res || res.status === 405 || res.status === 501 || res.status === 403) {
      res = await requestWithTimeout(url, "GET", perLinkTimeoutMs, fetchFn);
    }

    if ("error" in res || isBrokenStatus(res.status)) {
      brokenCount += 1;
      if (brokenUrlsSample.length < MAX_BROKEN_SAMPLE) {
        brokenUrlsSample.push(url);
      }
    }
  }

  return {
    checkedCount,
    brokenCount,
    brokenUrlsSample,
  };
}
