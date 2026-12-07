import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { detectCdnOrLbFromHeaders, estimateLoadBalancerNeed } from "../loadBalancerEstimator.js";

describe("loadBalancerEstimator (local fixture HTTP server)", () => {
  let server: http.Server;
  let baseUrl: string;
  let activeRequests = 0;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      if (req.url === "/fast") {
        res.writeHead(200, { Server: "cloudflare", "CF-Ray": "abc123" });
        res.end("OK");
        return;
      }
      if (req.url === "/overloaded") {
        activeRequests += 1;
        const current = activeRequests;
        setTimeout(() => {
          activeRequests -= 1;
          if (current > 3) {
            res.writeHead(503);
            res.end("Service Unavailable");
          } else {
            res.writeHead(200);
            res.end("OK");
          }
        }, 40);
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

  it("detects CDN/load balancer headers", () => {
    expect(detectCdnOrLbFromHeaders({ "cf-ray": "123" })).toBe("Cloudflare");
    expect(detectCdnOrLbFromHeaders({ "x-amz-cf-id": "xyz" })).toBe("AWS CloudFront");
    expect(detectCdnOrLbFromHeaders({ server: "Apache" })).toBeNull();
  });

  it("reports healthy when fast server with CDN handles 10 parallel requests", async () => {
    const res = await estimateLoadBalancerNeed(`${baseUrl}/fast`, {
      headers: { server: "cloudflare" },
      baselineDurationMs: 20,
      resolveCnameFn: async () => [],
    });
    expect(res.cdnOrLbDetected).toBe("Cloudflare");
    expect(res.parallelTestErrorRate).toBe(0);
    expect(res.isLikelyNeeded).toBe(false);
  });

  it("flags isLikelyNeeded when 10 parallel requests trigger 5xx errors", async () => {
    activeRequests = 0;
    const res = await estimateLoadBalancerNeed(`${baseUrl}/overloaded`, {
      baselineDurationMs: 40,
      resolveCnameFn: async () => [],
    });
    expect(res.parallelTestErrorRate).toBeGreaterThanOrEqual(0.2);
    expect(res.isLikelyNeeded).toBe(true);
  });
});
