import {
  CategoryModel,
  CompanyModel,
  DiscoveryJobModel,
  DistrictModel,
} from "@web-audit/shared/models";
import { MongoMemoryServer } from "mongodb-memory-server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  connectWorkerDatabase,
  disconnectWorkerDatabase,
  syncDatabaseIndexes,
} from "../../db/connect.js";
import { discoverCompanies } from "../discoverService.js";
import { seedDatabase } from "../seedService.js";

const FAKE_KEY = "AIzaSy_SECRET_TEST_KEY_DO_NOT_LOG";
const noSleep = async () => undefined;

function makeResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("discoverCompanies (mocked Places API + mongodb-memory-server)", () => {
  let mongoServer: MongoMemoryServer;
  const originalUri = process.env.MONGODB_URI;
  const originalCap = process.env.PLACES_MONTHLY_REQUEST_CAP;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongoServer.getUri();
    await connectWorkerDatabase();
    await syncDatabaseIndexes();
  }, 60000);

  afterAll(async () => {
    await disconnectWorkerDatabase();
    await mongoServer.stop();
    if (originalUri === undefined) {
      delete process.env.MONGODB_URI;
    } else {
      process.env.MONGODB_URI = originalUri;
    }
    if (originalCap === undefined) {
      delete process.env.PLACES_MONTHLY_REQUEST_CAP;
    } else {
      process.env.PLACES_MONTHLY_REQUEST_CAP = originalCap;
    }
  });

  beforeEach(async () => {
    delete process.env.PLACES_MONTHLY_REQUEST_CAP;
    await Promise.all([
      DistrictModel.deleteMany({}),
      CategoryModel.deleteMany({}),
      CompanyModel.deleteMany({}),
      DiscoveryJobModel.deleteMany({}),
    ]);
    await seedDatabase();
  });

  it("refuses inactive districts or categories", async () => {
    await DistrictModel.updateOne({ name: "Chennai" }, { $set: { isActive: false } });
    await expect(
      discoverCompanies({
        districtName: "Chennai",
        categoryName: "Dental clinics",
        placesOptions: { apiKey: FAKE_KEY, sleepFn: noSleep },
      })
    ).rejects.toThrow(/inactive/i);

    await CategoryModel.updateOne({ name: "Hospitals" }, { $set: { isActive: false } });
    await expect(
      discoverCompanies({
        districtName: "Tiruchirappalli",
        categoryName: "Hospitals",
        placesOptions: { apiKey: FAKE_KEY, sleepFn: noSleep },
      })
    ).rejects.toThrow(/inactive/i);
  });

  it("--dry-run prints plan and makes zero API calls or discovery_jobs", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const logs: string[] = [];

    const summary = await discoverCompanies({
      districtName: "Tiruchirappalli",
      categoryName: "Dental clinics",
      subArea: "Srirangam",
      maxRequests: 3,
      dryRun: true,
      placesOptions: { apiKey: FAKE_KEY, fetchFn: fetchMock, sleepFn: noSleep },
      logger: (m) => logs.push(m),
    });

    expect(summary.dryRun).toBe(true);
    expect(summary.requestsUsed).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await DiscoveryJobModel.countDocuments()).toBe(0);
    expect(logs.join("\n")).not.toContain(FAKE_KEY);
  });

  it("dedupes by placeId, splits no_website vs pending_audit, and counts social/directory URLs", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      makeResponse(200, {
        places: [
          { id: "p1", displayName: { text: "Dental One" }, websiteUri: "https://dental1.example" },
          { id: "p1", displayName: { text: "Dental One Dup" }, websiteUri: "https://dental1.example" },
          { id: "p2", displayName: { text: "No Web Dental" } },
          { id: "p3", displayName: { text: "Insta Dental" }, websiteUri: "https://instagram.com/instadental" },
        ],
      })
    );

    const logs: string[] = [];
    const summary = await discoverCompanies({
      districtName: "Tiruchirappalli",
      categoryName: "Dental clinics",
      subArea: "Srirangam",
      maxRequests: 1,
      placesOptions: { apiKey: FAKE_KEY, fetchFn: fetchMock, sleepFn: noSleep },
      logger: (m) => logs.push(m),
    });

    expect(summary.requestsUsed).toBe(1);
    expect(summary.uniqueCompaniesFound).toBe(3);
    expect(summary.newCompaniesAdded).toBe(3);
    expect(summary.noWebsiteCount).toBe(1);
    expect(summary.pendingAuditCount).toBe(2);
    expect(summary.sameCategoryDuplicates).toBe(1);
    expect(summary.socialOrDirectoryCount).toBe(1);

    const p2 = await CompanyModel.findOne({ placeId: "p2" }).lean();
    const p3 = await CompanyModel.findOne({ placeId: "p3" }).lean();
    expect(p2?.status).toBe("no_website");
    expect(p2?.hasWebsite).toBe(false);
    expect(p3?.status).toBe("pending_audit");
    expect(p3?.hasWebsite).toBe(true);
    expect(logs.join("\n")).not.toContain(FAKE_KEY);
  });

  it("never resets an already-audited company on re-run when websiteUrl is unchanged, and handles websiteUrl changes", async () => {
    const district = await DistrictModel.findOne({ name: "Tiruchirappalli" }).lean();
    const category = await CategoryModel.findOne({ name: "Dental clinics" }).lean();
    const otherCat = await CategoryModel.findOne({ name: "Real estate agents" }).lean();

    await CompanyModel.create([
      {
        placeId: "audited_same",
        name: "Audited Co",
        websiteUrl: "https://audited.example",
        hasWebsite: true,
        districtId: district!._id,
        categoryId: category!._id,
        status: "healthy",
        mainIssue: "No issues",
        issueTypes: [],
        lastAuditedAt: new Date("2026-12-01T00:00:00Z"),
      },
      {
        placeId: "added_site",
        name: "Was No Site",
        websiteUrl: null,
        hasWebsite: false,
        districtId: district!._id,
        categoryId: category!._id,
        status: "no_website",
      },
      {
        placeId: "removed_site",
        name: "Lost Site",
        websiteUrl: "https://old.example",
        hasWebsite: true,
        districtId: district!._id,
        categoryId: category!._id,
        status: "has_issues",
        mainIssue: "Slow loading",
        issueTypes: ["slow_loading"],
      },
      {
        placeId: "other_cat_co",
        name: "Other Cat Co",
        websiteUrl: "https://other.example",
        hasWebsite: true,
        districtId: district!._id,
        categoryId: otherCat!._id,
        status: "healthy",
      },
    ]);

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      makeResponse(200, {
        places: [
          { id: "audited_same", displayName: { text: "Audited Co" }, websiteUri: "https://audited.example" },
          { id: "added_site", displayName: { text: "Was No Site" }, websiteUri: "https://new.example" },
          { id: "removed_site", displayName: { text: "Lost Site" } },
          { id: "other_cat_co", displayName: { text: "Other Cat Co" }, websiteUri: "https://other.example" },
        ],
      })
    );

    const summary = await discoverCompanies({
      districtName: "Tiruchirappalli",
      categoryName: "Dental clinics",
      subArea: "Srirangam",
      placesOptions: { apiKey: FAKE_KEY, fetchFn: fetchMock, sleepFn: noSleep },
      logger: () => undefined,
    });

    const auditedSame = await CompanyModel.findOne({ placeId: "audited_same" }).lean();
    expect(auditedSame?.status).toBe("healthy");
    expect(auditedSame?.mainIssue).toBe("No issues");

    const addedSite = await CompanyModel.findOne({ placeId: "added_site" }).lean();
    expect(addedSite?.hasWebsite).toBe(true);
    expect(addedSite?.status).toBe("pending_audit");

    const removedSite = await CompanyModel.findOne({ placeId: "removed_site" }).lean();
    expect(removedSite?.hasWebsite).toBe(false);
    expect(removedSite?.status).toBe("no_website");
    expect(removedSite?.issueTypes).toEqual([]);

    const otherCatCo = await CompanyModel.findOne({ placeId: "other_cat_co" }).lean();
    expect(String(otherCatCo?.categoryId)).toBe(String(otherCat!._id));
    expect(summary.otherCategoryDuplicates).toBe(1);
  });

  it("marks discovery_jobs failed on 403 and stops immediately", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(makeResponse(403, { error: "API not enabled" }));

    await expect(
      discoverCompanies({
        districtName: "Tiruchirappalli",
        categoryName: "Dental clinics",
        placesOptions: { apiKey: FAKE_KEY, fetchFn: fetchMock, sleepFn: noSleep },
        logger: () => undefined,
      })
    ).rejects.toThrow(/403/);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const job = await DiscoveryJobModel.findOne({}).lean();
    expect(job?.status).toBe("failed");
    expect(job?.placesRequestsUsed).toBe(1);
    expect(job?.errorMessage).toContain("403");
    expect(job?.errorMessage).not.toContain(FAKE_KEY);
  });

  it("enforces PLACES_MONTHLY_REQUEST_CAP and --max-requests", async () => {
    process.env.PLACES_MONTHLY_REQUEST_CAP = "2";
    const district = await DistrictModel.findOne({ name: "Tiruchirappalli" }).lean();
    const category = await CategoryModel.findOne({ name: "Dental clinics" }).lean();

    await DiscoveryJobModel.create({
      districtId: district!._id,
      categoryId: category!._id,
      status: "completed",
      placesRequestsUsed: 2,
      startedAt: new Date(),
    });

    const fetchMock = vi.fn<typeof fetch>();
    await expect(
      discoverCompanies({
        districtName: "Tiruchirappalli",
        categoryName: "Dental clinics",
        placesOptions: { apiKey: FAKE_KEY, fetchFn: fetchMock, sleepFn: noSleep },
        logger: () => undefined,
      })
    ).rejects.toThrow(/cap/i);
    expect(fetchMock).not.toHaveBeenCalled();

    // Now allow 1 more request via cap=3, and test --max-requests 1 across multiple sub-areas
    process.env.PLACES_MONTHLY_REQUEST_CAP = "3";
    fetchMock.mockResolvedValue(
      makeResponse(200, {
        places: [{ id: "p_cap", displayName: { text: "Cap Clinic" } }],
        nextPageToken: "next_tok",
      })
    );

    const summary = await discoverCompanies({
      districtName: "Tiruchirappalli",
      categoryName: "Dental clinics",
      maxRequests: 1,
      placesOptions: { apiKey: FAKE_KEY, fetchFn: fetchMock, sleepFn: noSleep },
      logger: () => undefined,
    });
    expect(summary.requestsUsed).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
