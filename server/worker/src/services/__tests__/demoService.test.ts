import {
  AuditReportModel,
  CategoryModel,
  CompanyModel,
  DistrictModel,
} from "@web-audit/shared/models";
import { MongoMemoryServer } from "mongodb-memory-server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  connectWorkerDatabase,
  disconnectWorkerDatabase,
  syncDatabaseIndexes,
} from "../../db/connect.js";
import { clearDemoData, seedDemoData } from "../demoService.js";

describe("demoService (mongodb-memory-server)", () => {
  let mongoServer: MongoMemoryServer;
  const originalUri = process.env.MONGODB_URI;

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
  });

  beforeEach(async () => {
    await Promise.all([
      DistrictModel.deleteMany({}),
      CategoryModel.deleteMany({}),
      CompanyModel.deleteMany({}),
      AuditReportModel.deleteMany({}),
    ]);
  });

  it("seeds 40 DEMO- companies across all statuses, developer/platform/link_ssl, and Checking..., and clears only DEMO- records", async () => {
    const res = await seedDemoData();
    expect(res.companiesSeeded).toBe(40);
    expect(res.reportsSeeded).toBe(26);

    const statuses = await CompanyModel.distinct("status");
    expect(statuses.sort()).toEqual([
      "audit_failed",
      "critical",
      "has_issues",
      "healthy",
      "no_website",
      "pending_audit",
    ]);

    expect(await CompanyModel.countDocuments({ developerName: { $ne: null } })).toBeGreaterThan(0);
    expect(await CompanyModel.countDocuments({ isGenericPlatform: true })).toBeGreaterThan(0);
    expect(await CompanyModel.countDocuments({ issueTypes: "link_ssl" })).toBeGreaterThan(0);
    expect(
      await CompanyModel.countDocuments({ status: "pending_audit", claimedAt: { $ne: null } })
    ).toBe(2);

    // Add one non-demo company to verify demo:clear preserves it
    const district = await DistrictModel.findOne({ name: "Tiruchirappalli" }).lean();
    const category = await CategoryModel.findOne({ isActive: true }).lean();
    await CompanyModel.create({
      placeId: "REAL_PLACE_001",
      name: "Real Business",
      hasWebsite: false,
      districtId: district!._id,
      categoryId: category!._id,
      status: "no_website",
    });

    const cleared = await clearDemoData();
    expect(cleared.companiesDeleted).toBe(40);
    expect(cleared.reportsDeleted).toBe(26);
    expect(await CompanyModel.countDocuments()).toBe(1);
    expect(await CompanyModel.findOne({ placeId: "REAL_PLACE_001" })).toBeTruthy();
  });
});
