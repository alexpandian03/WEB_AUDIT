import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { extractDeveloperCredit, type FooterLinkInfo } from "./developerCreditExtractor.js";

export interface BrowserCheckResult {
  finalUrl: string;
  failedAssetsCount: number;
  failedUrlsSample: string[];
  consoleErrorsCount: number;
  ttfbMs: number | null;
  totalLoadTimeMs: number | null;
  detectedYear: number | null;
  developerName: string | null;
  developerUrl: string | null;
  metaGenerator: string | null;
  assetUrls: string[];
  footerText: string;
  links: string[];
  hiddenIframeCount: number;
  obfuscatedScriptCount: number;
}

export interface BrowserCheckOptions {
  timeoutMs?: number;
  browser?: Browser;
}

const DEFAULT_BROWSER_TIMEOUT_MS = 25000;
const TRACKED_ASSET_TYPES = new Set(["image", "script", "stylesheet", "font"]);
const MAX_FAILED_SAMPLE = 5;

/**
 * Extracts a 4-digit copyright year from footer or page text.
 * For ranges like "2018-2024", returns the latest year (2024).
 */
export function extractCopyrightYear(text: string): number | null {
  const patterns = [
    // e.g. "© 2025", "Copyright © 2018-2025", "(c) 2025"
    /(?:©|\(c\)|copyright)\s*(?:19\d{2}|20\d{2})(?:\s*[-–—to]+\s*(?:19\d{2}|20\d{2}))?/i,
    // e.g. "2025 © All rights reserved", "2018-2025 © Company"
    /(?:19\d{2}|20\d{2})(?:\s*[-–—to]+\s*(?:19\d{2}|20\d{2}))?\s*(?:©|\(c\)|copyright)/i,
    // e.g. "Copyright © Digitz India Technologies 2025"
    /(?:©|\(c\)|copyright)[^\n\r]{0,60}?(?:19\d{2}|20\d{2})/i,
    // e.g. "2025 All rights reserved"
    /(?:19\d{2}|20\d{2})\s+all\s+rights\s+reserved/i,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (!match) continue;
    const years = match[0].match(/(?:19|20)\d{2}/g);
    if (!years || years.length === 0) continue;
    const latest = Number(years[years.length - 1]);
    if (Number.isInteger(latest)) {
      return latest;
    }
  }
  return null;
}

export async function checkWithBrowser(
  targetUrl: string,
  options: BrowserCheckOptions = {}
): Promise<BrowserCheckResult> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_BROWSER_TIMEOUT_MS;
  const ownsBrowser = !options.browser;
  const browser = options.browser ?? (await chromium.launch({ headless: true }));

  let context: BrowserContext | null = null;
  let page: Page | null = null;

  try {
    context = await browser.newContext({
      ignoreHTTPSErrors: true,
      userAgent: "WebsiteAuditBot/1.0 (+internal-audit)",
    });
    page = await context.newPage();

    const failedUrlsSet = new Set<string>();
    let consoleErrorsCount = 0;

    const isTrackedFailedAsset = (resourceType: string, url: string): boolean => {
      if (!TRACKED_ASSET_TYPES.has(resourceType)) return false;
      return !url.toLowerCase().endsWith("/favicon.ico");
    };

    page.on("requestfailed", (req) => {
      if (isTrackedFailedAsset(req.resourceType(), req.url())) {
        failedUrlsSet.add(req.url());
      }
    });

    page.on("response", (res) => {
      if (res.status() >= 400 && isTrackedFailedAsset(res.request().resourceType(), res.url())) {
        failedUrlsSet.add(res.url());
      }
    });

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrorsCount += 1;
      }
    });

    page.on("pageerror", () => {
      consoleErrorsCount += 1;
    });

    const startTime = Date.now();
    await page.goto(targetUrl, { waitUntil: "load", timeout: timeoutMs });
    const wallLoadMs = Date.now() - startTime;

    const metrics = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0] as
        | PerformanceNavigationTiming
        | undefined;
      const ttfb =
        nav && nav.responseStart > nav.requestStart
          ? Math.round(nav.responseStart - nav.requestStart)
          : null;
      const domLoad =
        nav && nav.loadEventEnd > nav.startTime
          ? Math.round(nav.loadEventEnd - nav.startTime)
          : null;

      const footerEl = document.querySelector(
        "footer, [role='contentinfo'], #footer, .footer, [data-elementor-type='footer']"
      );
      const bottomBodyText = document.body?.innerText?.slice(-1500) || "";
      const footerText = footerEl?.textContent?.trim()
        ? `${(footerEl as HTMLElement).innerText || footerEl.textContent}\n${bottomBodyText}`
        : bottomBodyText;
      const footerScope = footerEl ?? document.body;
      const footerLinks: FooterLinkInfo[] = Array.from(
        footerScope ? footerScope.querySelectorAll("a[href]") : []
      ).map((el) => {
        const a = el as HTMLAnchorElement;
        return {
          text: (a.innerText || a.textContent || "").trim(),
          href: a.href,
          surroundingText: (a.parentElement?.innerText || a.innerText || "").trim(),
        };
      });

      const metaGen = document.querySelector('meta[name="generator" i]');
      const metaGenerator = metaGen?.getAttribute("content")?.trim() || null;

      const assetUrls = Array.from(
        document.querySelectorAll("img[src], script[src], link[href]")
      )
        .map((el) => el.getAttribute("src") || el.getAttribute("href") || "")
        .filter((val) => Boolean(val));

      const anchorEls = Array.from(document.querySelectorAll("a[href]"));
      const hrefs = anchorEls
        .map((a) => (a as HTMLAnchorElement).href)
        .filter((href) => Boolean(href));

      const iframes = Array.from(document.querySelectorAll("iframe"));
      let hiddenIframes = 0;
      for (const frame of iframes) {
        const style = window.getComputedStyle(frame);
        const rect = frame.getBoundingClientRect();
        if (
          style.display === "none" ||
          style.visibility === "hidden" ||
          rect.width <= 1 ||
          rect.height <= 1
        ) {
          hiddenIframes += 1;
        }
      }

      const scripts = Array.from(document.querySelectorAll("script:not([src])"));
      let obfuscatedScripts = 0;
      for (const script of scripts) {
        const text = script.textContent || "";
        if (
          /eval\s*\(\s*atob\s*\(/i.test(text) ||
          /eval\s*\(\s*unescape\s*\(/i.test(text) ||
          /\\x[0-9a-f]{2}(?:.*\\x[0-9a-f]{2}){15,}/i.test(text)
        ) {
          obfuscatedScripts += 1;
        }
      }

      return {
        ttfb,
        domLoad,
        footerText,
        footerLinks,
        metaGenerator,
        assetUrls,
        hrefs,
        hiddenIframes,
        obfuscatedScripts,
      };
    });

    const uniqueLinks = Array.from(new Set(metrics.hrefs));
    const failedUrlsSample = Array.from(failedUrlsSet).slice(0, MAX_FAILED_SAMPLE);
    const developerCredit = extractDeveloperCredit(metrics.footerText, metrics.footerLinks);

    return {
      finalUrl: page.url(),
      failedAssetsCount: failedUrlsSet.size,
      failedUrlsSample,
      consoleErrorsCount,
      ttfbMs: metrics.ttfb,
      totalLoadTimeMs: metrics.domLoad ?? wallLoadMs,
      detectedYear: extractCopyrightYear(metrics.footerText),
      developerName: developerCredit.developerName,
      developerUrl: developerCredit.developerUrl,
      metaGenerator: metrics.metaGenerator,
      assetUrls: metrics.assetUrls,
      footerText: metrics.footerText,
      links: uniqueLinks,
      hiddenIframeCount: metrics.hiddenIframes,
      obfuscatedScriptCount: metrics.obfuscatedScripts,
    };
  } finally {
    if (page) {
      await page.close().catch(() => undefined);
    }
    if (context) {
      await context.close().catch(() => undefined);
    }
    if (ownsBrowser) {
      await browser.close().catch(() => undefined);
    }
  }
}
