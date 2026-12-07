import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkUrlWithWebRisk, resetWebRiskClientState } from "../webRiskClient.js";

const FAKE_KEY = "AIzaSy_WEBRISK_SECRET_TEST_KEY";

describe("webRiskClient (mocked fetch)", () => {
  const tempDirs: string[] = [];

  beforeEach(() => {
    resetWebRiskClientState();
  });

  afterEach(async () => {
    for (const dir of tempDirs) {
      await fs.rm(dir, { recursive: true, force: true });
    }
    tempDirs.length = 0;
  });

  it("keeps result as not confirmed when GOOGLE_WEB_RISK_API_KEY is missing", async () => {
    const original = process.env.GOOGLE_WEB_RISK_API_KEY;
    delete process.env.GOOGLE_WEB_RISK_API_KEY;
    try {
      const fetchMock = vi.fn<typeof fetch>();
      const res = await checkUrlWithWebRisk("https://suspected.example", {
        fetchFn: fetchMock,
      });
      expect(res.checked).toBe(false);
      expect(res.confirmed).toBe(false);
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      if (original !== undefined) process.env.GOOGLE_WEB_RISK_API_KEY = original;
    }
  });

  it("confirms threat and caches URL so same URL is not checked twice", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "webrisk-"));
    tempDirs.push(dir);
    const usageFile = path.join(dir, "usage.json");

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ threat: { threatTypes: ["MALWARE"] } }), { status: 200 })
    );

    const first = await checkUrlWithWebRisk("https://bad.example", {
      apiKey: FAKE_KEY,
      usageFilePath: usageFile,
      fetchFn: fetchMock,
    });
    const second = await checkUrlWithWebRisk("https://bad.example", {
      apiKey: FAKE_KEY,
      usageFilePath: usageFile,
      fetchFn: fetchMock,
    });

    expect(first.confirmed).toBe(true);
    expect(first.threatTypes).toEqual(["MALWARE"]);
    expect(second.confirmed).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const headers = fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(headers["X-Goog-Api-Key"]).toBe(FAKE_KEY);
  });

  it("stops calling on 403/quota error and enforces monthly cap", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "webrisk-cap-"));
    tempDirs.push(dir);
    const usageFile = path.join(dir, "usage.json");

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response("", { status: 403 }));
    const res403 = await checkUrlWithWebRisk("https://site1.example", {
      apiKey: FAKE_KEY,
      usageFilePath: usageFile,
      fetchFn: fetchMock,
    });
    expect(res403.checked).toBe(false);
    expect(res403.confirmed).toBe(false);

    // Subsequent call in same process should not hit fetch because 403 disabled it
    const resAfter = await checkUrlWithWebRisk("https://site2.example", {
      apiKey: FAKE_KEY,
      usageFilePath: usageFile,
      fetchFn: fetchMock,
    });
    expect(resAfter.checked).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    resetWebRiskClientState();
    const resCap = await checkUrlWithWebRisk("https://site3.example", {
      apiKey: FAKE_KEY,
      usageFilePath: usageFile,
      monthlyCap: 1,
      fetchFn: fetchMock,
    });
    expect(resCap.checked).toBe(false);
    expect(resCap.error).toContain("cap");
  });
});
