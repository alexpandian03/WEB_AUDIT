import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadLocalBlocklist, syncBlocklists } from "../blocklistSync.js";

describe("blocklistSync (mocked fetch)", () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    for (const dir of tempDirs) {
      await fs.rm(dir, { recursive: true, force: true });
    }
    tempDirs.length = 0;
  });

  it("downloads feeds, strips comments, and saves local blocklist", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "blocklist-test-"));
    tempDirs.push(dir);

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response("# URLhaus\nhttps://evil.example/payload.exe\n", { status: 200 })
      )
      .mockResolvedValueOnce(new Response("https://phish.example/login\n", { status: 200 }));

    const res = await syncBlocklists({
      outputDir: dir,
      fetchFn: fetchMock,
    });

    expect(res.feedsSucceeded).toBe(2);
    expect(res.feedsFailed).toBe(0);
    expect(res.entryCount).toBe(2);

    const loaded = await loadLocalBlocklist(dir);
    expect(loaded.has("https://evil.example/payload.exe")).toBe(true);
    expect(loaded.has("https://phish.example/login")).toBe(true);
  });

  it("falls back to existing cache when all feeds fail", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "blocklist-fallback-"));
    tempDirs.push(dir);
    await fs.writeFile(path.join(dir, "blocklist.txt"), "https://cached-evil.example\n", "utf8");

    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new Error("offline"));

    const res = await syncBlocklists({
      outputDir: dir,
      fetchFn: fetchMock,
    });

    expect(res.feedsFailed).toBe(2);
    expect(res.usedFallbackCache).toBe(true);
    expect(res.entryCount).toBe(1);
  });
});
