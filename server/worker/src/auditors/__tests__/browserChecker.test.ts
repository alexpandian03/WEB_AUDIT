import http from "node:http";
import type { AddressInfo } from "node:net";
import { chromium, type Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkWithBrowser, extractCopyrightYear } from "../browserChecker.js";

describe("browserChecker (Playwright + local fixture HTTP server)", () => {
  let server: http.Server;
  let browser: Browser;
  let baseUrl: string;

  beforeAll(async () => {
    browser = await chromium.launch({ headless: true });
    server = http.createServer((req, res) => {
      if (req.url === "/favicon.ico") {
        res.writeHead(204);
        res.end();
        return;
      }
      if (req.url === "/normal") {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(`
          <html>
            <body>
              <h1>Normal Clinic</h1>
              <a href="/about">About</a>
              <footer>Copyright © 2026 Normal Clinic</footer>
            </body>
          </html>
        `);
        return;
      }
      if (req.url === "/broken-assets") {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(`
          <html>
            <body>
              <img src="/missing.png" />
              <script src="/missing.js"></script>
              <script>console.error("boom");</script>
              <footer>© 2019 Old Clinic</footer>
            </body>
          </html>
        `);
        return;
      }
      if (req.url === "/hidden-iframe") {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(`
          <html>
            <body>
              <iframe src="/normal" style="display:none"></iframe>
              <script>const x = "\\x61\\x62\\x63\\x64\\x65\\x66\\x67\\x68\\x69\\x6a\\x6b\\x6c\\x6d\\x6e\\x6f\\x70\\x71";</script>
            </body>
          </html>
        `);
        return;
      }
      if (req.url === "/credit-with-link") {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(`
          <html><body>
            <footer>Designed by <a href="https://acme-web.example">Acme Web Studio</a></footer>
          </body></html>
        `);
        return;
      }
      if (req.url === "/credit-no-link") {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(`
          <html><body>
            <footer>Developed by Trichy Digital Agency | © 2026</footer>
          </body></html>
        `);
        return;
      }
      if (req.url === "/powered-by-wordpress") {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(`
          <html><body>
            <footer>Powered by <a href="https://wordpress.org">WordPress</a></footer>
          </body></html>
        `);
        return;
      }
      if (req.url === "/slow") {
        setTimeout(() => {
          res.writeHead(200, { "Content-Type": "text/html" });
          res.end("<html><body>Slow page</body></html>");
        }, 400);
        return;
      }
      res.writeHead(404);
      res.end("Not found");
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  }, 30000);

  afterAll(async () => {
    await browser.close();
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  });

  it("extracts copyright years cleanly", () => {
    expect(extractCopyrightYear("Copyright © 2019 Acme")).toBe(2019);
    expect(extractCopyrightYear("© 2018-2025 Acme")).toBe(2025);
    expect(extractCopyrightYear("No footer year here")).toBeNull();
  });

  it("loads normal page cleanly with footer year and links", async () => {
    const res = await checkWithBrowser(`${baseUrl}/normal`, { browser });
    expect(res.failedAssetsCount).toBe(0);
    expect(res.consoleErrorsCount).toBe(0);
    expect(res.detectedYear).toBe(2026);
    expect(res.links).toContain(`${baseUrl}/about`);
    expect(res.totalLoadTimeMs).toBeGreaterThanOrEqual(0);
  }, 30000);

  it("detects missing images/scripts, console errors, and old copyright year", async () => {
    const res = await checkWithBrowser(`${baseUrl}/broken-assets`, { browser });
    expect(res.failedAssetsCount).toBe(2);
    expect(res.failedUrlsSample.some((u) => u.includes("missing.png"))).toBe(true);
    expect(res.consoleErrorsCount).toBeGreaterThanOrEqual(1);
    expect(res.detectedYear).toBe(2019);
  }, 30000);

  it("detects hidden iframes and obfuscated scripts, and measures slow load", async () => {
    const iframeRes = await checkWithBrowser(`${baseUrl}/hidden-iframe`, { browser });
    expect(iframeRes.hiddenIframeCount).toBe(1);
    expect(iframeRes.obfuscatedScriptCount).toBe(1);
    expect(iframeRes.detectedYear).toBeNull();

    const slowRes = await checkWithBrowser(`${baseUrl}/slow`, { browser });
    expect(slowRes.totalLoadTimeMs).toBeGreaterThanOrEqual(350);
  }, 30000);

  it("extracts developer credit with and without links and excludes generic platforms", async () => {
    const withLink = await checkWithBrowser(`${baseUrl}/credit-with-link`, { browser });
    expect(withLink.developerName).toBe("Acme Web Studio");
    expect(withLink.developerUrl).toBe("https://acme-web.example/");

    const noLink = await checkWithBrowser(`${baseUrl}/credit-no-link`, { browser });
    expect(noLink.developerName).toBe("Trichy Digital Agency");
    expect(noLink.developerUrl).toBeNull();

    const wp = await checkWithBrowser(`${baseUrl}/powered-by-wordpress`, { browser });
    expect(wp.developerName).toBeNull();
    expect(wp.developerUrl).toBeNull();

    const normal = await checkWithBrowser(`${baseUrl}/normal`, { browser });
    expect(normal.developerName).toBeNull();
    expect(normal.developerUrl).toBeNull();
  }, 30000);

  it("extracts copyright year when year precedes symbol or follows company name", () => {
    expect(extractCopyrightYear("2025 © All rights reserved by Digitz India Technologies")).toBe(
      2025
    );
    expect(extractCopyrightYear("Copyright © Digitz India Technologies 2024")).toBe(2024);
    expect(extractCopyrightYear("2018 - 2025 © Example Co")).toBe(2025);
  });
});
