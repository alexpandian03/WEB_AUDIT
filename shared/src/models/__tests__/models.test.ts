import mongoose from "mongoose";
import { describe, expect, it } from "vitest";
import {
  AuditReportModel,
  CategoryModel,
  CompanyModel,
  DiscoveryJobModel,
  DistrictModel,
} from "../index.js";

describe("shared Mongoose models", () => {
  it("registers all 5 expected models without connecting to a DB", () => {
    expect(DistrictModel.modelName).toBe("District");
    expect(CategoryModel.modelName).toBe("Category");
    expect(CompanyModel.modelName).toBe("Company");
    expect(AuditReportModel.modelName).toBe("AuditReport");
    expect(DiscoveryJobModel.modelName).toBe("DiscoveryJob");
  });

  it("enforces Company enum and auditAttempts bounds via validateSync", () => {
    const validCompany = new CompanyModel({
      placeId: "place_123",
      name: "City Care Clinic",
      hasWebsite: true,
      districtId: new mongoose.Types.ObjectId(),
      categoryId: new mongoose.Types.ObjectId(),
      status: "pending_audit",
      issueTypes: ["slow_loading"],
      auditAttempts: 1,
    });
    expect(validCompany.validateSync()).toBeUndefined();

    const invalidCompany = new CompanyModel({
      placeId: "place_456",
      name: "Bad Status Co",
      hasWebsite: true,
      districtId: new mongoose.Types.ObjectId(),
      categoryId: new mongoose.Types.ObjectId(),
      status: "invalid_status",
      auditAttempts: 4,
    });
    const err = invalidCompany.validateSync();
    expect(err?.errors.status).toBeDefined();
    expect(err?.errors.auditAttempts).toBeDefined();
  });

  it("defines required indexes on Company including text index and issueTypes", () => {
    const indexes = CompanyModel.schema.indexes();
    const hasTextIndex = indexes.some(([fields]) => fields.name === "text");
    const hasIssueTypesIndex = indexes.some(([fields]) => fields.issueTypes === 1);
    const hasQueueIndex = indexes.some(
      ([fields]) => fields.status === 1 && fields.claimedAt === 1 && fields.auditAttempts === 1
    );
    expect(hasTextIndex).toBe(true);
    expect(hasIssueTypesIndex).toBe(true);
    expect(hasQueueIndex).toBe(true);
  });
});
