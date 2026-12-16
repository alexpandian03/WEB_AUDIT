import fs from "node:fs/promises";
import path from "node:path";

const WEB_RISK_LOOKUP_URL = "https://webrisk.googleapis.com/v1/uris:search";
const DEFAULT_MONTHLY_CAP = 90000;
const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_USAGE_FILE = path.resolve(process.cwd(), "server/worker/data/webrisk-usage.json");

const THREAT_TYPES = ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE"] as const;

export interface WebRiskLookupResult {
  checked: boolean;
  confirmed: boolean;
  threatTypes: string[];
  error: string | null;
}

export interface WebRiskClientOptions {
  apiKey?: string;
  monthlyCap?: number;
  timeoutMs?: number;
  usageFilePath?: string;
  fetchFn?: typeof fetch;
  cache?: Map<string, WebRiskLookupResult>;
  nowFn?: () => Date;
}

interface UsageState {
  monthKey: string;
  callsUsed: number;
}

function getMonthKey(now: Date): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function getWebRiskMonthlyCap(): number {
  const raw = process.env.WEB_RISK_MONTHLY_CALL_CAP;
  if (!raw) return DEFAULT_MONTHLY_CAP;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_MONTHLY_CAP;
}

async function readUsage(filePath: string, monthKey: string): Promise<UsageState> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<UsageState>;
    if (parsed.monthKey === monthKey && typeof parsed.callsUsed === "number") {
      return { monthKey, callsUsed: parsed.callsUsed };
    }
  } catch {
    // Missing or unreadable file starts fresh at 0
  }
  return { monthKey, callsUsed: 0 };
}

async function writeUsage(filePath: string, state: UsageState): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(state), "utf8");
}

const defaultCache = new Map<string, WebRiskLookupResult>();
let fatalDisabledForProcess = false;

export function resetWebRiskClientState(): void {
  defaultCache.clear();
  fatalDisabledForProcess = false;
}

/**
 * Confirms a suspected URL using Google Web Risk Lookup API.
 * Caches by URL, enforces WEB_RISK_MONTHLY_CALL_CAP, and falls back gracefully
 * if the API key is missing or returns 403/quota errors.
 */
export async function checkUrlWithWebRisk(
  url: string,
  options: WebRiskClientOptions = {}
): Promise<WebRiskLookupResult> {
  const cache = options.cache ?? defaultCache;
  const cached = cache.get(url);
  if (cached) {
    return cached;
  }

  const apiKey = options.apiKey ?? process.env.GOOGLE_WEB_RISK_API_KEY;
  if (!apiKey || fatalDisabledForProcess) {
    return {
      checked: false,
      confirmed: false,
      threatTypes: [],
      error: !apiKey ? "GOOGLE_WEB_RISK_API_KEY not configured" : "Web Risk disabled after quota/auth error",
    };
  }

  const now = (options.nowFn ?? (() => new Date()))();
  const monthKey = getMonthKey(now);
  const monthlyCap = options.monthlyCap ?? getWebRiskMonthlyCap();
  const usageFilePath = options.usageFilePath ?? DEFAULT_USAGE_FILE;
  const usage = await readUsage(usageFilePath, monthKey);

  if (usage.callsUsed >= monthlyCap) {
    return {
      checked: false,
      confirmed: false,
      threatTypes: [],
      error: `Monthly Web Risk call cap (${monthlyCap}) reached`,
    };
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchFn = options.fetchFn ?? fetch;

  const queryParams = new URLSearchParams();
  for (const threat of THREAT_TYPES) {
    queryParams.append("threatTypes", threat);
  }
  queryParams.set("uri", url);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    await writeUsage(usageFilePath, { monthKey, callsUsed: usage.callsUsed + 1 });

    const res = await fetchFn(`${WEB_RISK_LOOKUP_URL}?${queryParams.toString()}`, {
      method: "GET",
      headers: {
        "X-Goog-Api-Key": apiKey,
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.status === 403 || res.status === 429) {
      fatalDisabledForProcess = true;
      const errBody = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      const detail = errBody?.error?.message ? `: ${errBody.error.message}` : "";
      return {
        checked: false,
        confirmed: false,
        threatTypes: [],
        error: `Google Web Risk API returned HTTP ${res.status}${detail}`,
      };
    }

    if (!res.ok) {
      return {
        checked: false,
        confirmed: false,
        threatTypes: [],
        error: `Google Web Risk API returned HTTP ${res.status}`,
      };
    }

    const body = (await res.json()) as { threat?: { threatTypes?: string[] } };
    const threatTypes = body.threat?.threatTypes ?? [];
    const result: WebRiskLookupResult = {
      checked: true,
      confirmed: threatTypes.length > 0,
      threatTypes,
      error: null,
    };
    cache.set(url, result);
    return result;
  } catch (err) {
    clearTimeout(timer);
    const isAbort = err instanceof Error && err.name === "AbortError";
    return {
      checked: false,
      confirmed: false,
      threatTypes: [],
      error: isAbort ? "Google Web Risk API request timed out" : "Network error calling Web Risk API",
    };
  }
}
