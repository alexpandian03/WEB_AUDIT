import {
  AuditReportModel,
  CategoryModel,
  CompanyModel,
  DiscoveryJobModel,
  DistrictModel,
} from "@web-audit/shared/models";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  connectWorkerDatabase,
  disconnectWorkerDatabase,
  syncDatabaseIndexes,
} from "../../db/connect.js";
import { BUSINESS_CATEGORIES } from "../../seed/categories.js";
import { TAMIL_NADU_DISTRICTS } from "../../seed/districts.js";
import { seedDatabase } from "../seedService.js";

describe("worker database indexes, unique constraints, and idempotent seed", () => {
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
      DiscoveryJobModel.deleteMany({}),
    ]);
  });

  it("fails clearly when MONGODB_URI is missing in connectWorkerDatabase", async () => {
    const prev = process.env.MONGODB_URI;
    delete process.env.MONGODB_URI;
    try {
      await expect(connectWorkerDatabase()).rejects.toThrow("MONGODB_URI");
    } finally {
      if (prev !== undefined) {
        process.env.MONGODB_URI = prev;
      }
    }
  });

  it("creates all required indexes from DATABASE.md", async () => {
    const companyIndexes = await CompanyModel.collection.indexes();
    const indexNames = companyIndexes.map((idx) => idx.name);

    expect(indexNames).toContain("placeId_1");
    expect(indexNames).toContain("districtId_1_categoryId_1_status_1");
    expect(indexNames).toContain("status_1_districtId_1_categoryId_1");
    expect(indexNames).toContain("categoryId_1_status_1");
    expect(indexNames).toContain("issueTypes_1_districtId_1_categoryId_1");
    expect(indexNames).toContain("name_text");
    expect(indexNames).toContain("status_1_claimedAt_1_auditAttempts_1");

    const reportIndexes = await AuditReportModel.collection.indexes();
    const reportCompanyIdx = reportIndexes.find((idx) => idx.name === "companyId_1");
    expect(reportCompanyIdx?.unique).toBe(true);
  });

  it("enforces unique placeId on companies", async () => {
    const districtId = new mongoose.Types.ObjectId();
    const categoryId = new mongoose.Types.ObjectId();

    await CompanyModel.create({
      placeId: "unique_place_001",
      name: "First Clinic",
      hasWebsite: false,
      districtId,
      categoryId,
      status: "no_website",
    });

    await expect(
      CompanyModel.create({
        placeId: "unique_place_001",
        name: "Duplicate Clinic",
        hasWebsite: false,
        districtId,
        categoryId,
        status: "no_website",
      })
    ).rejects.toThrow(/E11000|duplicate key/i);
  });

  it("seeds 38 districts and 50+ categories idempotently with identical counts", async () => {
    expect(TAMIL_NADU_DISTRICTS).toHaveLength(38);
    expect(BUSINESS_CATEGORIES.length).toBeGreaterThanOrEqual(50);

    await seedDatabase();
    const firstDistrictCount = await DistrictModel.countDocuments();
    const firstCategoryCount = await CategoryModel.countDocuments();

    await seedDatabase();
    const secondDistrictCount = await DistrictModel.countDocuments();
    const secondCategoryCount = await CategoryModel.countDocuments();

    expect(firstDistrictCount).toBe(38);
    expect(secondDistrictCount).toBe(38);
    expect(firstCategoryCount).toBe(BUSINESS_CATEGORIES.length);
    expect(secondCategoryCount).toBe(BUSINESS_CATEGORIES.length);

    const activeDistricts = await DistrictModel.find({ isActive: true }).lean();
    expect(activeDistricts.map((d) => d.name)).toEqual(["Tiruchirappalli"]);

    const activeCategories = await CategoryModel.find({ isActive: true }).lean();
    expect(activeCategories.map((c) => c.name).sort()).toEqual([
      "Dental clinics",
      "Digital marketing agencies",
      "Real estate agents",
    ]);
  });

  it("does not overwrite a manually changed isActive flag on re-seed", async () => {
    await seedDatabase();

    await DistrictModel.updateOne({ name: "Chennai" }, { $set: { isActive: true } });
    await CategoryModel.updateOne({ name: "Dental clinics" }, { $set: { isActive: false } });

    await seedDatabase();

    const chennai = await DistrictModel.findOne({ name: "Chennai" }).lean();
    const dental = await CategoryModel.findOne({ name: "Dental clinics" }).lean();

    expect(chennai?.isActive).toBe(true);
    expect(dental?.isActive).toBe(false);
  });
});
