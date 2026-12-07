import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkHomePageLinks, filterCheckableLinks } from "../linkChecker.js";

describe("linkChecker (local fixture HTTP server)", () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      if (req.url === "/ok") {
        res.writeHead(200);
        res.end("OK");
        return;
      }
      if (req.url === "/head-not-allowed") {
        if (req.method === "HEAD") {
          res.writeHead(405);
          res.end();
          return;
        }
        res.writeHead(200);
        res.end("OK via GET");
        return;
      }
      if (req.url === "/broken-404") {
        res.writeHead(404);
        res.end("Not Found");
        return;
      }
      if (req.url === "/broken-502") {
        res.writeHead(502);
        res.end("Bad Gateway");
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

  it("filters out non-http links, deduplicates hashes, and enforces maxLinks", () => {
    const filtered = filterCheckableLinks(
      [
        "mailto:test@example.com",
        "tel:+911234567890",
        "javascript:void(0)",
        `${baseUrl}/ok#top`,
        `${baseUrl}/ok#bottom`,
        `${baseUrl}/broken-404`,
      ],
      2
    );
    expect(filtered).toEqual([`${baseUrl}/ok`, `${baseUrl}/broken-404`]);
  });

  it("falls back to GET when HEAD returns 405 and detects 404/502 broken links", async () => {
    const res = await checkHomePageLinks(
      [
        `${baseUrl}/ok`,
        `${baseUrl}/head-not-allowed`,
        `${baseUrl}/broken-404`,
        `${baseUrl}/broken-502`,
      ],
      { delayMs: 0 }
    );
    expect(res.checkedCount).toBe(4);
    expect(res.brokenCount).toBe(2);
    expect(res.linkSslCount).toBe(0);
    expect(res.brokenUrlsSample).toEqual([`${baseUrl}/broken-404`, `${baseUrl}/broken-502`]);
  });

  it("records https links with invalid/expired/self-signed certificates as linkSslCount", async () => {
    const res = await checkHomePageLinks(
      ["https://bad-cert.example/page", `${baseUrl}/ok`],
      {
        delayMs: 0,
        fetchFn: async (input) => {
          const url = String(input);
          if (url.includes("bad-cert.example")) {
            const err = new Error("fetch failed");
            (err as { cause?: unknown }).cause = Object.assign(
              new Error("self-signed certificate"),
              { code: "DEPTH_ZERO_SELF_SIGNED_CERT" }
            );
            throw err;
          }
          return new Response("OK", { status: 200 });
        },
      }
    );

    expect(res.checkedCount).toBe(2);
    expect(res.brokenCount).toBe(0);
    expect(res.linkSslCount).toBe(1);
    expect(res.linkSslUrlsSample).toEqual(["https://bad-cert.example/page"]);
  });
});
