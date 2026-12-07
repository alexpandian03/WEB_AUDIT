import tls from "node:tls";
import { URL } from "node:url";

export interface HttpCheckResult {
  ok: boolean;
  finalUrl: string;
  httpCode: number | null;
  sslValid: boolean | null;
  sslExpiry: Date | null;
  errorType: string | null;
  headers: Record<string, string>;
}

export interface HttpCheckOptions {
  timeoutMs?: number;
  maxRetries?: number;
  retryDelayMs?: number;
  fetchFn?: typeof fetch;
  checkTlsFn?: (hostname: string, port: number, timeoutMs: number) => Promise<TlsCheckResult>;
}

export interface TlsCheckResult {
  valid: boolean;
  expiry: Date | null;
  errorType: string | null;
}

const DEFAULT_TIMEOUT_MS = 10000;
const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_RETRY_DELAY_MS = 300;
const USER_AGENT = "WebsiteAuditBot/1.0 (+internal-audit)";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function normalizeTargetUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const parsed = new URL(withProtocol);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Unsupported protocol: ${parsed.protocol}`);
  }
  return parsed.toString();
}

export function defaultCheckTls(
  hostname: string,
  port: number,
  timeoutMs: number
): Promise<TlsCheckResult> {
  return new Promise((resolve) => {
    const socket = tls.connect(
      {
        host: hostname,
        port,
        servername: hostname,
        rejectUnauthorized: true,
      },
      () => {
        const cert = socket.getPeerCertificate();
        const expiry = cert.valid_to ? new Date(cert.valid_to) : null;
        const isExpired = expiry !== null && expiry.getTime() < Date.now();
        socket.end();
        resolve({
          valid: !isExpired,
          expiry,
          errorType: isExpired ? "ssl_expired" : null,
        });
      }
    );

    socket.setTimeout(timeoutMs, () => {
      socket.destroy();
      resolve({ valid: false, expiry: null, errorType: "ssl_timeout" });
    });

    socket.on("error", () => {
      socket.destroy();
      resolve({ valid: false, expiry: null, errorType: "ssl_invalid" });
    });
  });
}

function classifyFetchError(err: unknown): string {
  if (!(err instanceof Error)) return "network_error";
  if (err.name === "AbortError") return "timeout";
  const cause = err.cause as { code?: string } | undefined;
  const code = cause?.code ?? (err as { code?: string }).code;
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return "dns_failure";
  if (code === "ECONNREFUSED") return "connection_refused";
  if (code === "CERT_HAS_EXPIRED" || code === "DEPTH_ZERO_SELF_SIGNED_CERT" || code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE") {
    return "ssl_invalid";
  }
  return "network_error";
}

function shouldRetryStatus(status: number): boolean {
  return status === 403 || status === 429 || status >= 500;
}

export async function checkHttpReachability(
  rawUrl: string,
  options: HttpCheckOptions = {}
): Promise<HttpCheckResult> {
  let finalUrl: string;
  try {
    finalUrl = normalizeTargetUrl(rawUrl);
  } catch {
    return {
      ok: false,
      finalUrl: rawUrl,
      httpCode: null,
      sslValid: null,
      sslExpiry: null,
      errorType: "invalid_url",
      headers: {},
    };
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
  const retryDelayMs = options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
  const fetchFn = options.fetchFn ?? fetch;
  const checkTlsFn = options.checkTlsFn ?? defaultCheckTls;

  const parsed = new URL(finalUrl);
  let sslValid: boolean | null = null;
  let sslExpiry: Date | null = null;

  if (parsed.protocol === "https:") {
    const port = parsed.port ? Number(parsed.port) : 443;
    const tlsRes = await checkTlsFn(parsed.hostname, port, timeoutMs);
    sslValid = tlsRes.valid;
    sslExpiry = tlsRes.expiry;
    if (!tlsRes.valid) {
      return {
        ok: false,
        finalUrl,
        httpCode: null,
        sslValid: false,
        sslExpiry,
        errorType: tlsRes.errorType ?? "ssl_invalid",
        headers: {},
      };
    }
  }

  let lastHttpCode: number | null = null;
  let lastErrorType: string | null = null;
  let lastHeaders: Record<string, string> = {};

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (attempt > 0 && retryDelayMs > 0) {
      await sleep(retryDelayMs * attempt);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetchFn(finalUrl, {
        method: "GET",
        redirect: "follow",
        headers: { "User-Agent": USER_AGENT },
        signal: controller.signal,
      });
      clearTimeout(timer);

      lastHttpCode = response.status;
      lastHeaders = {};
      response.headers.forEach((value, key) => {
        lastHeaders[key.toLowerCase()] = value;
      });
      if (response.url) {
        finalUrl = response.url;
      }

      if (response.status >= 200 && response.status < 400) {
        return {
          ok: true,
          finalUrl,
          httpCode: response.status,
          sslValid,
          sslExpiry,
          errorType: null,
          headers: lastHeaders,
        };
      }

      lastErrorType = `http_${response.status}`;
      if (!shouldRetryStatus(response.status)) {
        break;
      }
    } catch (err) {
      clearTimeout(timer);
      lastErrorType = classifyFetchError(err);
      if (lastErrorType === "ssl_invalid") {
        sslValid = false;
        break;
      }
    }
  }

  return {
    ok: false,
    finalUrl,
    httpCode: lastHttpCode,
    sslValid,
    sslExpiry,
    errorType: lastErrorType ?? "unreachable",
    headers: lastHeaders,
  };
}
