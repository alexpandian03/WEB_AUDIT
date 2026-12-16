import {
  AuditReportModel,
  CategoryModel,
  CompanyModel,
  DistrictModel,
} from "@web-audit/shared/models";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../app.js";
import { disconnectDatabase } from "../db/connect.js";

describe("Read-only API integration tests (supertest + mongodb-memory-server)", () => {
  let mongoServer: MongoMemoryServer;
  const originalUri = process.env.MONGODB_URI;
  const originalExportCap = process.env.MAX_EXPORT_ROWS;
  const app = createApp({ disableRateLimit: true });

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongoServer.getUri();
    await mongoose.connect(process.env.MONGODB_URI);
    await Promise.all([
      DistrictModel.syncIndexes(),
      CategoryModel.syncIndexes(),
      CompanyModel.syncIndexes(),
      AuditReportModel.syncIndexes(),
    ]);
  }, 60000);

  afterAll(async () => {
    await disconnectDatabase();
    await mongoose.disconnect();
    await mongoServer.stop();
    if (originalUri === undefined) {
      delete process.env.MONGODB_URI;
    } else {
      process.env.MONGODB_URI = originalUri;
    }
    if (originalExportCap === undefined) {
      delete process.env.MAX_EXPORT_ROWS;
    } else {
      process.env.MAX_EXPORT_ROWS = originalExportCap;
    }
  });

  beforeEach(async () => {
    delete process.env.MAX_EXPORT_ROWS;
    vi.restoreAllMocks();
    await Promise.all([
      DistrictModel.deleteMany({}),
      CategoryModel.deleteMany({}),
      CompanyModel.deleteMany({}),
      AuditReportModel.deleteMany({}),
    ]);
  });

  it("enforces GET-only (405 on non-GET) and X-Robots-Tag noindex header", async () => {
    const health = await request(app).get("/api/health");
    expect(health.status).toBe(200);
    expect(health.headers["x-robots-tag"]).toBe("noindex, nofollow");
    expect(health.body.data.status).toBe("ok");

    for (const method of ["post", "put", "patch", "delete"] as const) {
      const res = await request(app)[method]("/api/companies");
      expect(res.status).toBe(405);
      expect(res.body.error.code).toBe("METHOD_NOT_ALLOWED");
    }
  });

  it("returns active filters with Cache-Control and 'Not audited yet' label", async () => {
    await DistrictModel.create([
      { name: "Tiruchirappalli", state: "Tamil Nadu", subAreas: ["Thillai Nagar"], isActive: true },
      { name: "Chennai", state: "Tamil Nadu", subAreas: [], isActive: false },
    ]);
    await CategoryModel.create([
      { name: "Dental clinics", group: "Health", isActive: true },
      { name: "Hospitals", group: "Health", isActive: false },
    ]);

    const res = await request(app).get("/api/filters");
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toContain("s-maxage=60");
    expect(res.body.data.districts).toHaveLength(1);
    expect(res.body.data.categories).toHaveLength(1);
    const pending = res.body.data.statuses.find(
      (s: { key: string; label: string }) => s.key === "pending_audit"
    );
    expect(pending.label).toBe("Not audited yet");
  });

  it("validates query params, returns filtered companies & summary, and never reads audit_reports for list", async () => {
    const district = await DistrictModel.create({
      name: "Tiruchirappalli",
      state: "Tamil Nadu",
      subAreas: [],
      isActive: true,
    });
    const category = await CategoryModel.create({
      name: "Dental clinics",
      group: "Health",
      isActive: true,
    });

    await CompanyModel.create([
      {
        placeId: "c1",
        name: "Alpha Dental Care",
        phone: "0431-111",
        address: "1 Main Rd",
        websiteUrl: "https://alpha.example",
        hasWebsite: true,
        districtId: district._id,
        categoryId: category._id,
        status: "critical",
        mainIssue: "502 error on page",
        issueTypes: ["http_502"],
        lastAuditedAt: new Date("2026-12-02T00:00:00Z"),
      },
      {
        placeId: "c2",
        name: "Beta Medicals",
        hasWebsite: false,
        districtId: district._id,
        categoryId: category._id,
        status: "no_website",
        mainIssue: "No website",
        issueTypes: [],
      },
      {
        placeId: "c3",
        name: "Gamma Clinic",
        websiteUrl: "https://gamma.example",
        hasWebsite: true,
        districtId: district._id,
        categoryId: category._id,
        status: "pending_audit",
        issueTypes: [],
      },
    ]);

    const badLimit = await request(app).get("/api/companies?limit=51");
    expect(badLimit.status).toBe(400);
    expect(badLimit.body.error.code).toBe("INVALID_QUERY");

    const summary = await request(app).get(`/api/companies/summary?districtId=${district._id}`);
    expect(summary.status).toBe(200);
    expect(summary.headers["cache-control"]).toContain("s-maxage=60");
    expect(summary.body.data).toMatchObject({
      companiesFound: 3,
      noWebsite: 1,
      hasIssues: 0,
      critical: 1,
    });

    const reportSpy = vi.spyOn(AuditReportModel, "findOne");
    const listRes = await request(app).get("/api/companies?issueType=http_502&q=Alpha");
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.data[0].name).toBe("Alpha Dental Care");
    expect(reportSpy).not.toHaveBeenCalled();

    const pendingRes = await request(app).get("/api/companies?status=pending_audit");
    expect(pendingRes.status).toBe(200);
    expect(pendingRes.body.data[0].statusLabel).toBe("Not audited yet");
  });

  it("returns 400 on invalid report id, 404 when missing, and 200 when found", async () => {
    const badId = await request(app).get("/api/companies/not-an-id/report");
    expect(badId.status).toBe(400);
    expect(badId.body.error.code).toBe("INVALID_ID");

    const missing = await request(app).get(`/api/companies/${new mongoose.Types.ObjectId()}/report`);
    expect(missing.status).toBe(404);

    const district = await DistrictModel.create({
      name: "Tiruchirappalli",
      state: "Tamil Nadu",
      subAreas: [],
      isActive: true,
    });
    const category = await CategoryModel.create({
      name: "Dental clinics",
      group: "Health",
      isActive: true,
    });
    const co = await CompanyModel.create({
      placeId: "rep1",
      name: "Report Co",
      websiteUrl: "https://report.example",
      hasWebsite: true,
      districtId: district._id,
      categoryId: category._id,
      status: "has_issues",
      mainIssue: "Loads in 9 sec",
      issueTypes: ["slow_loading"],
      lastAuditedAt: new Date("2026-12-03T00:00:00Z"),
    });
    await AuditReportModel.create({
      companyId: co._id,
      auditedUrl: "https://report.example",
      overallStatus: "has_issues",
      mainIssue: "Loads in 9 sec",
      durationMs: 12000,
      checks: {
        reachability: { status: "pass", explanation: "Website opens normally." },
        incompleteLoading: { status: "pass", failedAssetsCount: 0, consoleErrorsCount: 0, failedUrlsSample: [], explanation: "OK" },
        slowLoading: { status: "fail", totalLoadTimeMs: 9000, explanation: "The site takes 9 seconds to load (severe). Most visitors leave after 3." },
        brokenLinks: { status: "pass", checkedCount: 1, brokenCount: 0, brokenUrlsSample: [], explanation: "OK" },
        copyright: { status: "not_found", detectedYear: null, explanation: "No copyright year found in the page footer." },
        loadBalancer: { status: "pass", isLikelyNeeded: false, explanation: "OK" },
        malware: { status: "pass", localFlagged: false, webRiskConfirmed: false, threatTypes: [], explanation: "OK" },
      },
    });

    const found = await request(app).get(`/api/companies/${co._id}/report`);
    expect(found.status).toBe(200);
    expect(found.body.data.company.name).toBe("Report Co");
    expect(found.body.data.report.checks.slowLoading.explanation).toContain("severe");
  });

  it("exports UTF-8 BOM CSV with formula neutralization and max row cap", async () => {
    process.env.MAX_EXPORT_ROWS = "2";
    const district = await DistrictModel.create({
      name: "Tiruchirappalli",
      state: "Tamil Nadu",
      subAreas: [],
      isActive: true,
    });
    const category = await CategoryModel.create({
      name: "Dental clinics",
      group: "Health",
      isActive: true,
    });
    await CompanyModel.create([
      {
        placeId: "e1",
        name: "=CMD|'/C calc'!A0",
        phone: "+91-99999",
        address: "@EvilAddr",
        hasWebsite: false,
        districtId: district._id,
        categoryId: category._id,
        status: "no_website",
      },
      {
        placeId: "e2",
        name: "B Safe Co",
        hasWebsite: false,
        districtId: district._id,
        categoryId: category._id,
        status: "no_website",
      },
      {
        placeId: "e3",
        name: "C Capped Co",
        hasWebsite: false,
        districtId: district._id,
        categoryId: category._id,
        status: "no_website",
      },
    ]);

    const csvRes = await request(app).get("/api/export/csv");
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers["content-type"]).toContain("text/csv");
    expect(csvRes.text.startsWith("\uFEFF")).toBe(true);
    expect(csvRes.text).toContain(`"'=CMD|'/C calc'!A0"`);
    expect(csvRes.text).toContain(`"'+91-99999"`);
    expect(csvRes.text).toContain(`"'@EvilAddr"`);
    expect(csvRes.text).toContain('"All Issues"');
    const lines = csvRes.text.trim().split(/\r?\n/);
    // 1 header + 2 capped rows
    expect(lines).toHaveLength(3);

    const xlsxRes = await request(app)
      .get("/api/export/xlsx")
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => callback(null, Buffer.concat(chunks)));
      });
    expect(xlsxRes.status).toBe(200);
    expect(xlsxRes.headers["content-type"]).toContain(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    expect(xlsxRes.headers["content-disposition"]).toContain("website-audit-report.xlsx");
    expect(Buffer.isBuffer(xlsxRes.body)).toBe(true);
    expect((xlsxRes.body as Buffer).subarray(0, 2).toString("utf8")).toBe("PK");
  });

  it("enforces rate limiting with 429 RATE_LIMITED", async () => {
    const limitedApp = createApp({ generalLimit: 2, exportLimit: 1 });
    expect((await request(limitedApp).get("/api/health")).status).toBe(200);
    expect((await request(limitedApp).get("/api/health")).status).toBe(200);
    const blocked = await request(limitedApp).get("/api/health");
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("RATE_LIMITED");
    expect(blocked.headers["retry-after"]).toBeDefined();
  });

  it("filters by developer, hideGenericPlatforms, and link_ssl, and exports Developer & Platform CSV columns", async () => {
    const district = await DistrictModel.create({
      name: "Tiruchirappalli",
      state: "Tamil Nadu",
      subAreas: [],
      isActive: true,
    });
    const category = await CategoryModel.create({
      name: "Dental clinics",
      group: "Health",
      isActive: true,
    });

    await CompanyModel.create([
      {
        placeId: "f1",
        name: "Custom Site Co",
        websiteUrl: "https://custom.example",
        hasWebsite: true,
        districtId: district._id,
        categoryId: category._id,
        status: "has_issues",
        mainIssue: "1 link SSL issue",
        developerName: "Acme (Trichy) Studio",
        platform: null,
        isGenericPlatform: false,
        issueTypes: ["link_ssl"],
      },
      {
        placeId: "f2",
        name: "WP Site Co",
        websiteUrl: "https://wp.example",
        hasWebsite: true,
        districtId: district._id,
        categoryId: category._id,
        status: "healthy",
        mainIssue: "No issues",
        developerName: "Beta Agency",
        platform: "WordPress",
        isGenericPlatform: true,
        issueTypes: [],
      },
    ]);

    const filtersRes = await request(app).get("/api/filters");
    expect(filtersRes.body.data.developers).toEqual(["Acme (Trichy) Studio", "Beta Agency"]);
    expect(
      filtersRes.body.data.issueTypes.some((i: { key: string }) => i.key === "link_ssl")
    ).toBe(true);

    const devRes = await request(app).get("/api/companies?developer=Acme%20(Trichy)");
    expect(devRes.status).toBe(200);
    expect(devRes.body.data).toHaveLength(1);
    expect(devRes.body.data[0].name).toBe("Custom Site Co");

    const hideGenericRes = await request(app).get("/api/companies?hideGenericPlatforms=true");
    expect(hideGenericRes.status).toBe(200);
    expect(hideGenericRes.body.data).toHaveLength(1);
    expect(hideGenericRes.body.data[0].name).toBe("Custom Site Co");

    const sslRes = await request(app).get("/api/companies?issueType=link_ssl");
    expect(sslRes.status).toBe(200);
    expect(sslRes.body.data).toHaveLength(1);

    const csvRes = await request(app).get("/api/export/csv");
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain('"Developer","Platform"');
    expect(csvRes.text).toContain('"Acme (Trichy) Studio",""');
    expect(csvRes.text).toContain('"Beta Agency","WordPress"');
  });

  it("derives 'Checking...' state from recent claim without exposing claimedAt and never counts it as Couldn't check", async () => {
    const district = await DistrictModel.create({
      name: "Tiruchirappalli",
      state: "Tamil Nadu",
      subAreas: [],
      isActive: true,
    });
    const category = await CategoryModel.create({
      name: "Dental clinics",
      group: "Health",
      isActive: true,
    });

    await CompanyModel.create([
      {
        placeId: "chk1",
        name: "Active Checking Co",
        websiteUrl: "https://checking.example",
        hasWebsite: true,
        districtId: district._id,
        categoryId: category._id,
        status: "pending_audit",
        claimedAt: new Date(),
        auditAttempts: 1,
      },
      {
        placeId: "fail1",
        name: "Failed Max Attempts Co",
        websiteUrl: "https://failed.example",
        hasWebsite: true,
        districtId: district._id,
        categoryId: category._id,
        status: "audit_failed",
        claimedAt: null,
        auditAttempts: 3,
      },
    ]);

    const checkingRes = await request(app).get("/api/companies?status=checking");
    expect(checkingRes.status).toBe(200);
    expect(checkingRes.body.data).toHaveLength(1);
    expect(checkingRes.body.data[0].status).toBe("checking");
    expect(checkingRes.body.data[0].statusLabel).toBe("Checking...");
    expect(checkingRes.body.data[0].claimedAt).toBeUndefined();
    expect(checkingRes.body.data[0].auditAttempts).toBeUndefined();

    const failedRes = await request(app).get("/api/companies?status=audit_failed");
    expect(failedRes.status).toBe(200);
    expect(failedRes.body.data).toHaveLength(1);
    expect(failedRes.body.data[0].name).toBe("Failed Max Attempts Co");
    expect(failedRes.body.data[0].statusLabel).toBe("Couldn't check");

    const summaryRes = await request(app).get("/api/companies/summary");
    expect(summaryRes.body.data).toMatchObject({
      companiesFound: 2,
      noWebsite: 0,
      hasIssues: 0,
      critical: 0,
      websiteStats: {
        totalWebsites: 2,
        pendingOrChecking: 1,
        auditedWebsites: 1,
      },
    });

    const csvRes = await request(app).get("/api/export/csv?status=checking");
    expect(csvRes.text).toContain('"Checking..."');
    expect(csvRes.text).not.toContain("Couldn't check");
  });
});
