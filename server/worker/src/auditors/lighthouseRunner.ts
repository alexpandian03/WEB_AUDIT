import * as chromeLauncher from "chrome-launcher";
import lighthouse from "lighthouse";
import { chromium } from "playwright";

export interface LighthouseResult {
  performanceScore: number | null;
  error: string | null;
}

export interface LighthouseOptions {
  timeoutMs?: number;
  launchChromeFn?: typeof chromeLauncher.launch;
  runLighthouseFn?: typeof lighthouse;
}

const DEFAULT_LIGHTHOUSE_TIMEOUT_MS = 30000;

/**
 * Runs Lighthouse locally for performance scoring.
 * Never throws: any Lighthouse/Chrome failure returns performanceScore: null
 * so the rest of the website audit still completes.
 */
export async function runLighthouseCheck(
  targetUrl: string,
  options: LighthouseOptions = {}
): Promise<LighthouseResult> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_LIGHTHOUSE_TIMEOUT_MS;
  const launchChromeFn = options.launchChromeFn ?? chromeLauncher.launch;
  const runLighthouseFn = options.runLighthouseFn ?? lighthouse;

  let chrome: chromeLauncher.LaunchedChrome | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  try {
    const chromePath = chromium.executablePath();
    chrome = await launchChromeFn({
      chromePath,
      chromeFlags: ["--headless", "--no-sandbox", "--disable-gpu"],
    });

    const lhPromise = runLighthouseFn(targetUrl, {
      port: chrome.port,
      output: "json",
      onlyCategories: ["performance"],
      logLevel: "silent",
    });

    const timeoutPromise = new Promise<undefined>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`Lighthouse timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    const runnerResult = await Promise.race([lhPromise, timeoutPromise]);
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }

    const rawScore = runnerResult?.lhr?.categories?.performance?.score;
    if (typeof rawScore !== "number") {
      return { performanceScore: null, error: "Lighthouse did not return a performance score." };
    }

    return {
      performanceScore: Math.round(rawScore * 100),
      error: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown Lighthouse error";
    return {
      performanceScore: null,
      error: message,
    };
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
    if (chrome) {
      await Promise.resolve(chrome.kill()).catch(() => undefined);
    }
  }
}
