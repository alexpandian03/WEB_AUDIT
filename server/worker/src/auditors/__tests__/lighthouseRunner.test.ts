import { describe, expect, it, vi } from "vitest";
import { runLighthouseCheck } from "../lighthouseRunner.js";

describe("lighthouseRunner", () => {
  it("extracts 0-100 performance score and kills Chrome in finally", async () => {
    const killMock = vi.fn().mockResolvedValue(undefined);
    const launchMock = vi.fn().mockResolvedValue({ port: 9222, kill: killMock });
    const lighthouseMock = vi.fn().mockResolvedValue({
      lhr: {
        categories: {
          performance: { score: 0.74 },
        },
      },
    });

    const res = await runLighthouseCheck("http://127.0.0.1:8080/normal", {
      launchChromeFn: launchMock as never,
      runLighthouseFn: lighthouseMock as never,
    });

    expect(res).toEqual({ performanceScore: 74, error: null });
    expect(killMock).toHaveBeenCalledTimes(1);
  });

  it("never throws when Lighthouse fails and still kills Chrome", async () => {
    const killMock = vi.fn().mockResolvedValue(undefined);
    const launchMock = vi.fn().mockResolvedValue({ port: 9222, kill: killMock });
    const lighthouseMock = vi.fn().mockRejectedValue(new Error("Target page crashed"));

    const res = await runLighthouseCheck("http://127.0.0.1:8080/crash", {
      launchChromeFn: launchMock as never,
      runLighthouseFn: lighthouseMock as never,
    });

    expect(res.performanceScore).toBeNull();
    expect(res.error).toContain("Target page crashed");
    expect(killMock).toHaveBeenCalledTimes(1);
  });

  it("handles timeouts gracefully without failing the audit", async () => {
    const killMock = vi.fn().mockResolvedValue(undefined);
    const launchMock = vi.fn().mockResolvedValue({ port: 9222, kill: killMock });
    const lighthouseMock = vi.fn().mockImplementation(
      () => new Promise(() => undefined) // never resolves
    );

    const res = await runLighthouseCheck("http://127.0.0.1:8080/hang", {
      timeoutMs: 40,
      launchChromeFn: launchMock as never,
      runLighthouseFn: lighthouseMock as never,
    });

    expect(res.performanceScore).toBeNull();
    expect(res.error).toContain("timed out");
    expect(killMock).toHaveBeenCalledTimes(1);
  });
});
