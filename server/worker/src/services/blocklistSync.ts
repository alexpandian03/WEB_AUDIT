import fs from "node:fs/promises";
import path from "node:path";

export const DEFAULT_BLOCKLIST_FEEDS = [
  "https://urlhaus.abuse.ch/downloads/text_online/",
  "https://openphish.com/feed.txt",
] as const;

export const DEFAULT_BLOCKLIST_DIR = path.resolve(process.cwd(), "server/worker/data/blocklists");
const BLOCKLIST_FILENAME = "blocklist.txt";

export interface BlocklistSyncOptions {
  feeds?: readonly string[];
  outputDir?: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

export interface BlocklistSyncResult {
  entryCount: number;
  feedsSucceeded: number;
  feedsFailed: number;
  usedFallbackCache: boolean;
}

export function parseBlocklistLines(rawText: string): string[] {
  const entries: string[] = [];
  for (const line of rawText.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    entries.push(trimmed.toLowerCase());
  }
  return entries;
}

export async function syncBlocklists(
  options: BlocklistSyncOptions = {}
): Promise<BlocklistSyncResult> {
  const feeds = options.feeds ?? DEFAULT_BLOCKLIST_FEEDS;
  const outputDir = options.outputDir ?? DEFAULT_BLOCKLIST_DIR;
  const timeoutMs = options.timeoutMs ?? 15000;
  const fetchFn = options.fetchFn ?? fetch;

  const collected = new Set<string>();
  let feedsSucceeded = 0;
  let feedsFailed = 0;

  for (const feedUrl of feeds) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchFn(feedUrl, {
        method: "GET",
        headers: { "User-Agent": "WebsiteAuditBot/1.0 (+internal-audit)" },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        feedsFailed += 1;
        continue;
      }
      const text = await res.text();
      for (const entry of parseBlocklistLines(text)) {
        collected.add(entry);
      }
      feedsSucceeded += 1;
    } catch {
      clearTimeout(timer);
      feedsFailed += 1;
    }
  }

  const targetFile = path.join(outputDir, BLOCKLIST_FILENAME);

  if (collected.size === 0) {
    try {
      const existing = await fs.readFile(targetFile, "utf8");
      const existingEntries = parseBlocklistLines(existing);
      return {
        entryCount: existingEntries.length,
        feedsSucceeded,
        feedsFailed,
        usedFallbackCache: true,
      };
    } catch {
      return {
        entryCount: 0,
        feedsSucceeded,
        feedsFailed,
        usedFallbackCache: false,
      };
    }
  }

  await fs.mkdir(outputDir, { recursive: true });
  await fs.writeFile(targetFile, Array.from(collected).join("\n"), "utf8");

  return {
    entryCount: collected.size,
    feedsSucceeded,
    feedsFailed,
    usedFallbackCache: false,
  };
}

export async function loadLocalBlocklist(
  outputDir: string = DEFAULT_BLOCKLIST_DIR
): Promise<Set<string>> {
  const targetFile = path.join(outputDir, BLOCKLIST_FILENAME);
  try {
    const raw = await fs.readFile(targetFile, "utf8");
    return new Set(parseBlocklistLines(raw));
  } catch {
    return new Set<string>();
  }
}
