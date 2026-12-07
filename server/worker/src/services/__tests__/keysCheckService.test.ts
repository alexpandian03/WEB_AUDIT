import { CategoryModel, DiscoveryJobModel, DistrictModel } from "@web-audit/shared/models";
import { MongoMemoryServer } from "mongodb-memory-server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { connectWorkerDatabase, disconnectWorkerDatabase } from "../../db/connect.js";
import { runKeysCheck } from "../keysCheckService.js";
import { seedDatabase } from "../seedService.js";
import { resetWebRiskClientState } from "../webRiskClient.js";

describe("keysCheckService (mocked Google APIs + mongodb-memory-server)", () => {
  let mongoServer: MongoMemoryServer;
  const origMongo = process.env.MONGODB_URI;
  const origPlaces = process.env.GOOGLE_PLACES_API_KEY;
  const origWebRisk = process.env.GOOGLE_WEB_RISK_API_KEY;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongoServer.getUri();
    await connectWorkerDatabase();
  }, 60000);

  afterAll(async () => {
    await disconnectWorkerDatabase();
    await mongoServer.stop();
    if (origMongo === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = origMongo;
    if (origPlaces === undefined) delete process.env.GOOGLE_PLACES_API_KEY;
    else process.env.GOOGLE_PLACES_API_KEY = origPlaces;
    if (origWebRisk === undefined) delete process.env.GOOGLE_WEB_RISK_API_KEY;
    else process.env.GOOGLE_WEB_RISK_API_KEY = origWebRisk;
  });

  beforeEach(async () => {
    resetWebRiskClientState();
    await Promise.all([
      DistrictModel.deleteMany({}),
      CategoryModel.deleteMany({}),
      DiscoveryJobModel.deleteMany({}),
    ]);
    await seedDatabase();
  });

  it("reports missing env vars and FAILs cleanly without printing secrets", async () => {
    const savedUri = process.env.MONGODB_URI;
    delete process.env.MONGODB_URI;
    delete process.env.GOOGLE_PLACES_API_KEY;
    delete process.env.GOOGLE_WEB_RISK_API_KEY;

    const logs: string[] = [];
    const res = await runKeysCheck({ skipConnect: true, logger: (m) => logs.push(m) });

    expect(res.missingEnvVars).toEqual([
      "MONGODB_URI",
      "GOOGLE_PLACES_API_KEY",
      "GOOGLE_WEB_RISK_API_KEY",
    ]);
    expect(res.atlasReadWrite).toBe(false);
    expect(res.placesKey).toBe(false);
    expect(res.webRiskKey).toBe(false);
    expect(logs.join("\n")).toContain("Missing environment variables");

    process.env.MONGODB_URI = savedUri;
  });

  it("checks Atlas, runs 1 Places request (pageSize: 1) logged to discovery_jobs, and 1 Web Risk lookup", async () => {
    process.env.GOOGLE_PLACES_API_KEY = "FAKE_PLACES_SECRET";
    process.env.GOOGLE_WEB_RISK_API_KEY = "FAKE_WEBRISK_SECRET";

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ places: [] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 200 }));

    const logs: string[] = [];
    const res = await runKeysCheck({
      skipConnect: true,
      fetchFn: fetchMock,
      logger: (m) => logs.push(m),
    });

    expect(res).toEqual({
      missingEnvVars: [],
      atlasReadWrite: true,
      placesKey: true,
      webRiskKey: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(await DiscoveryJobModel.countDocuments({ placesRequestsUsed: 1 })).toBe(1);
    const logText = logs.join("\n");
    expect(logText).not.toContain("FAKE_PLACES_SECRET");
    expect(logText).not.toContain("FAKE_WEBRISK_SECRET");
  });
});
