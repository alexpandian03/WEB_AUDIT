import { CompanyModel } from "@web-audit/shared/models";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  connectWorkerDatabase,
  disconnectWorkerDatabase,
  syncDatabaseIndexes,
} from "../../db/connect.js";
import {
  claimNextPendingCompany,
  releaseOrFailAuditClaim,
  runAuditQueue,
} from "../auditQueue.js";

describe("auditQueue (mongodb-memory-server)", () => {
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
    await CompanyModel.deleteMany({});
  });

  it("claims pending companies atomically without double-claiming", async () => {
    const districtId = new mongoose.Types.ObjectId();
    const categoryId = new mongoose.Types.ObjectId();

    await CompanyModel.create({
      placeId: "q1",
      name: "Queue Co",
      websiteUrl: "https://queue.example",
      hasWebsite: true,
      districtId,
      categoryId,
      status: "pending_audit",
    });

    const [first, second] = await Promise.all([
      claimNextPendingCompany(),
      claimNextPendingCompany(),
    ]);

    const claimed = [first, second].filter(Boolean);
    expect(claimed).toHaveLength(1);
    expect(claimed[0]?.auditAttempts).toBe(1);
    expect(claimed[0]?.claimedAt).toBeTruthy();
  });

  it("releases stale claims older than 10 minutes", async () => {
    const districtId = new mongoose.Types.ObjectId();
    const categoryId = new mongoose.Types.ObjectId();
    const elevenMinutesAgo = new Date(Date.now() - 11 * 60 * 1000);

    await CompanyModel.create({
      placeId: "stale_1",
      name: "Stale Co",
      websiteUrl: "https://stale.example",
      hasWebsite: true,
      districtId,
      categoryId,
      status: "pending_audit",
      claimedAt: elevenMinutesAgo,
      auditAttempts: 1,
    });

    const claimed = await claimNextPendingCompany();
    expect(claimed?.placeId).toBe("stale_1");
    expect(claimed?.auditAttempts).toBe(2);
  });

  it("marks company audit_failed after 3 failed attempts", async () => {
    const districtId = new mongoose.Types.ObjectId();
    const categoryId = new mongoose.Types.ObjectId();

    const doc = await CompanyModel.create({
      placeId: "fail_3",
      name: "Fail Co",
      websiteUrl: "https://fail.example",
      hasWebsite: true,
      districtId,
      categoryId,
      status: "pending_audit",
      auditAttempts: 2,
    });

    const summary = await runAuditQueue(
      async () => {
        throw new Error("Simulated crash");
      },
      { concurrency: 1 }
    );

    expect(summary).toEqual({ processed: 1, succeeded: 0, failed: 1 });
    const updated = await CompanyModel.findById(doc._id).lean();
    expect(updated?.status).toBe("audit_failed");
    expect(updated?.auditAttempts).toBe(3);
    expect(updated?.claimedAt).toBeNull();

    // Verify releaseOrFailAuditClaim keeps pending_audit if attempts < 3
    const doc2 = await CompanyModel.create({
      placeId: "retry_1",
      name: "Retry Co",
      websiteUrl: "https://retry.example",
      hasWebsite: true,
      districtId,
      categoryId,
      status: "pending_audit",
      claimedAt: new Date(),
      auditAttempts: 1,
    });
    await releaseOrFailAuditClaim(doc2._id, 1);
    const updated2 = await CompanyModel.findById(doc2._id).lean();
    expect(updated2?.status).toBe("pending_audit");
    expect(updated2?.claimedAt).toBeNull();
  });
});
