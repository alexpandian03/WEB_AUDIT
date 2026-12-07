import http from "node:http";
import type { AddressInfo } from "node:net";
import { AuditReportModel, CompanyModel } from "@web-audit/shared/models";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  connectWorkerDatabase,
  disconnectWorkerDatabase,
  syncDatabaseIndexes,
} from "../../db/connect.js";
import { runPendingAudits } from "../auditService.js";

describe("auditService end-to-end (local fixture HTTP + mongodb-memory-server)", () => {
  let mongoServer: MongoMemoryServer;
  let httpServer: http.Server;
  let baseUrl: string;
  const originalUri = process.env.MONGODB_URI;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongoServer.getUri();
    await connectWorkerDatabase();
    await syncDatabaseIndexes();

    httpServer = http.createServer((req, res) => {
      if (req.url === "/favicon.ico") {
        res.writeHead(204);
        res.end();
        return;
      }
      if (req.url === "/healthy") {
        res.writeHead(200, { "Content-Type": "text/html", Server: "cloudflare" });
        res.end(
          `<html><body><a href="${baseUrl}/about">About</a><footer>© 2026 Healthy Co</footer></body></html>`
        );
        return;
      }
      if (req.url === "/about") {
        res.writeHead(200);
        res.end("About");
        return;
      }
      if (req.url === "/502") {
        res.writeHead(502);
        res.end("Bad Gateway");
        return;
      }
      res.writeHead(200);
      res.end("OK");
    });

    await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
    const addr = httpServer.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  }, 60000);

  afterAll(async () => {
    await new Promise<void>((resolve, reject) =>
      httpServer.close((err) => (err ? reject(err) : resolve()))
    );
    await disconnectWorkerDatabase();
    await mongoServer.stop();
    if (originalUri === undefined) {
      delete process.env.MONGODB_URI;
    } else {
      process.env.MONGODB_URI = originalUri;
    }
  });

  beforeEach(async () => {
    await Promise.all([CompanyModel.deleteMany({}), AuditReportModel.deleteMany({})]);
  });

  it("audits pending companies, classifies healthy and critical, and saves audit_reports", async () => {
    const districtId = new mongoose.Types.ObjectId();
    const categoryId = new mongoose.Types.ObjectId();

    const healthyCo = await CompanyModel.create({
      placeId: "e2e_healthy",
      name: "Healthy Clinic",
      websiteUrl: `${baseUrl}/healthy`,
      hasWebsite: true,
      districtId,
      categoryId,
      status: "pending_audit",
    });

    const brokenCo = await CompanyModel.create({
      placeId: "e2e_502",
      name: "Broken Clinic",
      websiteUrl: `${baseUrl}/502`,
      hasWebsite: true,
      districtId,
      categoryId,
      status: "pending_audit",
    });

    const summary = await runPendingAudits({
      concurrency: 2,
      pipelineOptions: {
        currentYear: 2026,
        httpOptions: { retryDelayMs: 0 },
        lighthouseOptions: {
          launchChromeFn: (async () => ({ port: 9222, kill: async () => undefined })) as never,
          runLighthouseFn: (async () => ({
            lhr: { categories: { performance: { score: 0.92 } } },
          })) as never,
        },
        linkOptions: { delayMs: 0 },
        loadBalancerOptions: { resolveCnameFn: async () => [] },
        malwareOptions: { blocklist: new Set(), webRiskOptions: { apiKey: "" } },
      },
    });

    expect(summary).toEqual({ processed: 2, succeeded: 2, failed: 0 });

    const updatedHealthy = await CompanyModel.findById(healthyCo._id).lean();
    expect(updatedHealthy?.status).toBe("healthy");
    expect(updatedHealthy?.mainIssue).toBe("No issues");
    expect(updatedHealthy?.lastAuditedAt).toBeTruthy();

    const updatedBroken = await CompanyModel.findById(brokenCo._id).lean();
    expect(updatedBroken?.status).toBe("critical");
    expect(updatedBroken?.issueTypes).toContain("http_502");

    const brokenReport = await AuditReportModel.findOne({ companyId: brokenCo._id }).lean();
    expect(brokenReport?.checks.reachability.httpCode).toBe(502);
  }, 30000);
});
