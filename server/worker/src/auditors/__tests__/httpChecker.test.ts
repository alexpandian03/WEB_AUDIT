import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkHttpReachability } from "../httpChecker.js";

describe("httpChecker (local fixture HTTP server)", () => {
  let server: http.Server;
  let baseUrl: string;
  let flakyCalls = 0;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      if (req.url === "/ok") {
        res.writeHead(200, { "Content-Type": "text/html", Server: "cloudflare" });
        res.end("<html><body>OK</body></html>");
        return;
      }
      if (req.url === "/404") {
        res.writeHead(404);
        res.end("Not Found");
        return;
      }
      if (req.url === "/502") {
        res.writeHead(502);
        res.end("Bad Gateway");
        return;
      }
      if (req.url === "/flaky") {
        flakyCalls += 1;
        if (flakyCalls < 2) {
          res.writeHead(429);
          res.end("Too Many Requests");
          return;
        }
        res.writeHead(200);
        res.end("Recovered");
        return;
      }
      if (req.url === "/timeout") {
        setTimeout(() => {
          if (!res.writableEnded) {
            res.writeHead(200);
            res.end("Too late");
          }
        }, 400);
        return;
      }
      res.writeHead(200);
      res.end("OK");
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  });

  it("returns ok and headers for 200", async () => {
    const res = await checkHttpReachability(`${baseUrl}/ok`, { retryDelayMs: 0 });
    expect(res.ok).toBe(true);
    expect(res.httpCode).toBe(200);
    expect(res.headers.server).toBe("cloudflare");
    expect(res.errorType).toBeNull();
  });

  it("records 404 without retrying and retries 502", async () => {
    const res404 = await checkHttpReachability(`${baseUrl}/404`, { retryDelayMs: 0 });
    expect(res404.ok).toBe(false);
    expect(res404.httpCode).toBe(404);
    expect(res404.errorType).toBe("http_404");

    const res502 = await checkHttpReachability(`${baseUrl}/502`, {
      maxRetries: 1,
      retryDelayMs: 0,
    });
    expect(res502.ok).toBe(false);
    expect(res502.httpCode).toBe(502);
  });

  it("retries transient 429 and succeeds", async () => {
    flakyCalls = 0;
    const res = await checkHttpReachability(`${baseUrl}/flaky`, {
      maxRetries: 2,
      retryDelayMs: 10,
    });
    expect(res.ok).toBe(true);
    expect(flakyCalls).toBe(2);
  });

  it("handles request timeouts cleanly", async () => {
    const res = await checkHttpReachability(`${baseUrl}/timeout`, {
      timeoutMs: 80,
      maxRetries: 1,
      retryDelayMs: 10,
    });
    expect(res.ok).toBe(false);
    expect(res.errorType).toBe("timeout");
  });

  it("detects DNS failure and invalid/expired SSL", async () => {
    const dnsFail = await checkHttpReachability("http://nonexistent.invalid.localhost.test", {
      timeoutMs: 1000,
      maxRetries: 0,
      fetchFn: async () => {
        const err = new Error("getaddrinfo ENOTFOUND");
        (err as { code?: string }).code = "ENOTFOUND";
        throw err;
      },
    });
    expect(dnsFail.ok).toBe(false);
    expect(dnsFail.errorType).toBe("dns_failure");

    const sslFail = await checkHttpReachability("https://expired.example", {
      checkTlsFn: async () => ({ valid: false, expiry: new Date("2020-01-01"), errorType: "ssl_expired" }),
    });
    expect(sslFail.ok).toBe(false);
    expect(sslFail.sslValid).toBe(false);
    expect(sslFail.errorType).toBe("ssl_expired");
  });
});
