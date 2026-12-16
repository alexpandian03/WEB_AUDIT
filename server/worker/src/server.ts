import "dotenv/config";
import http, { type IncomingMessage, type ServerResponse } from "node:http";
import { STALE_CLAIM_WINDOW_MS, isValidObjectId } from "@web-audit/shared";
import { CategoryModel, CompanyModel, DistrictModel } from "@web-audit/shared/models";
import { connectWorkerDatabase } from "./db/connect.js";
import { runPendingAudits } from "./services/auditService.js";
import { discoverCompanies } from "./services/discoverService.js";

const WORKER_PORT = Number(process.env.PORT ?? process.env.WORKER_PORT ?? 3002);

const DISTRICT_ALIASES: Record<string, string> = {
  trichy: "Tiruchirappalli",
  tiruchy: "Tiruchirappalli",
  tiruchirapalli: "Tiruchirappalli",
  kovai: "Coimbatore",
  madras: "Chennai",
  nellai: "Tirunelveli",
  ooty: "The Nilgiris",
  nilgiris: "The Nilgiris",
  tuticorin: "Thoothukudi",
  tanjore: "Thanjavur",
};

let auditLoopRunning = false;
let stopRequested = false;
let lastAuditError: string | null = null;

function setCorsHeaders(res: ServerResponse): void {
  const origin = process.env.ALLOWED_ORIGIN ?? "*";
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  setCorsHeaders(res);
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(payload));
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function toTitleCase(value: string): string {
  return value
    .trim()
    .split(/\s+/)
    .map((word) => (word.length > 0 ? word[0]!.toUpperCase() + word.slice(1) : ""))
    .join(" ");
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > 64 * 1024) {
      throw new Error("Request body too large.");
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("JSON body must be an object.");
  }
  return parsed as Record<string, unknown>;
}

function triggerBackgroundAudits(): void {
  if (auditLoopRunning) return;
  auditLoopRunning = true;
  stopRequested = false;
  lastAuditError = null;

  void (async () => {
    try {
      while (!stopRequested) {
        const pendingCount = await CompanyModel.countDocuments({
          status: "pending_audit",
          hasWebsite: true,
          auditAttempts: { $lt: 3 },
        });
        if (pendingCount === 0) break;
        await runPendingAudits({ limit: 4 });
      }
    } catch (err: unknown) {
      lastAuditError = err instanceof Error ? err.message : "Background audit failed.";
      console.error("[worker-server] Background audit error:", lastAuditError);
    } finally {
      auditLoopRunning = false;
    }
  })();
}

async function resolveDistrictAndCategory(rawQuery: string): Promise<{
  districtName: string;
  categoryName: string;
}> {
  const inMatch = rawQuery.match(/^(.+?)\s+in\s+(.+)$/i);
  const rawCategory = (inMatch?.[1] ?? rawQuery).trim();
  const rawLocation = (inMatch?.[2] ?? "Tiruchirappalli").trim();

  const aliasKey = rawLocation.toLowerCase();
  const normalizedLocation = DISTRICT_ALIASES[aliasKey] ?? rawLocation;

  let district = await DistrictModel.findOne({
    name: { $regex: `^${escapeRegex(normalizedLocation)}$`, $options: "i" },
  }).lean();

  if (!district) {
    district = await DistrictModel.findOne({
      name: { $regex: escapeRegex(normalizedLocation), $options: "i" },
    }).lean();
  }

  if (!district) {
    const created = await DistrictModel.create({
      name: toTitleCase(normalizedLocation),
      state: "Custom",
      subAreas: [],
      isActive: true,
    });
    district = created.toObject();
  }

  let category = await CategoryModel.findOne({
    name: { $regex: `^${escapeRegex(rawCategory)}$`, $options: "i" },
  }).lean();

  if (!category) {
    const firstToken = rawCategory.split(/\s+/)[0] ?? rawCategory;
    if (firstToken.length >= 3) {
      category = await CategoryModel.findOne({
        name: { $regex: escapeRegex(firstToken), $options: "i" },
      }).lean();
    }
  }

  if (!category) {
    const created = await CategoryModel.create({
      name: toTitleCase(rawCategory),
      group: "Custom",
      isActive: true,
    });
    category = created.toObject();
  } else if (!category.isActive) {
    await CategoryModel.updateOne({ _id: category._id }, { $set: { isActive: true } });
  }

  return { districtName: district.name, categoryName: category.name };
}

async function handleStatus(res: ServerResponse): Promise<void> {
  const staleCutoff = new Date(Date.now() - STALE_CLAIM_WINDOW_MS);
  const [activeAudits, pendingAudits, completedAudits] = await Promise.all([
    CompanyModel.countDocuments({
      status: "pending_audit",
      claimedAt: { $gte: staleCutoff },
    }),
    CompanyModel.countDocuments({
      status: "pending_audit",
      $or: [{ claimedAt: null }, { claimedAt: { $lt: staleCutoff } }],
    }),
    CompanyModel.countDocuments({
      hasWebsite: true,
      status: { $in: ["healthy", "has_issues", "critical", "audit_failed"] },
    }),
  ]);

  sendJson(res, 200, {
    data: {
      isRunning: auditLoopRunning && !stopRequested,
      activeAudits,
      pendingAudits,
      completedAudits,
      lastError: lastAuditError,
    },
  });
}

async function handleSearchAudit(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const body = await readJsonBody(req);
  const rawQuery = typeof body.query === "string" ? body.query.trim() : "";
  if (!rawQuery || rawQuery.length > 120) {
    sendJson(res, 400, {
      error: {
        code: "INVALID_QUERY",
        message: "query must be a non-empty string up to 120 characters.",
      },
    });
    return;
  }

  const maxRequests = Math.min(Math.max(1, Number(body.maxRequests) || 2), 3);
  const { districtName, categoryName } = await resolveDistrictAndCategory(rawQuery);
  const [districtDoc, categoryDoc] = await Promise.all([
    DistrictModel.findOne({ name: districtName }).select("_id name").lean(),
    CategoryModel.findOne({ name: categoryName }).select("_id name").lean(),
  ]);

  const summary = await discoverCompanies({
    districtName,
    categoryName,
    customQuery: rawQuery,
    maxRequests,
  });

  if (summary.pendingAuditCount > 0) {
    triggerBackgroundAudits();
  } else {
    // Also audit any existing pending websites in this district/category
    const existingPending = await CompanyModel.countDocuments({
      districtId: districtDoc?._id,
      categoryId: categoryDoc?._id,
      status: "pending_audit",
      hasWebsite: true,
    });
    if (existingPending > 0) {
      triggerBackgroundAudits();
    }
  }

  sendJson(res, 200, {
    data: {
      districtId: districtDoc ? String(districtDoc._id) : null,
      districtName,
      categoryId: categoryDoc ? String(categoryDoc._id) : null,
      categoryName,
      uniqueCompaniesFound: summary.uniqueCompaniesFound,
      newCompaniesAdded: summary.newCompaniesAdded,
      pendingAuditCount: summary.pendingAuditCount,
      noWebsiteCount: summary.noWebsiteCount,
    },
  });
}

async function handleDiscoverCategory(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const body = await readJsonBody(req);
  const districtId = typeof body.districtId === "string" ? body.districtId.trim() : "";
  const categoryId = typeof body.categoryId === "string" ? body.categoryId.trim() : "";

  if (!isValidObjectId(districtId) || !isValidObjectId(categoryId)) {
    sendJson(res, 400, {
      error: { code: "INVALID_QUERY", message: "Valid districtId and categoryId are required." },
    });
    return;
  }

  const [district, category] = await Promise.all([
    DistrictModel.findById(districtId).lean(),
    CategoryModel.findById(categoryId).lean(),
  ]);

  if (!district || !category) {
    sendJson(res, 404, {
      error: { code: "NOT_FOUND", message: "District or category not found." },
    });
    return;
  }

  if (!category.isActive) {
    await CategoryModel.updateOne({ _id: category._id }, { $set: { isActive: true } });
  }
  if (!district.isActive) {
    await DistrictModel.updateOne({ _id: district._id }, { $set: { isActive: true } });
  }

  const maxRequests =
    body.maxRequests !== undefined
      ? Math.min(Math.max(1, Number(body.maxRequests) || 10), 20)
      : undefined;

  const summary = await discoverCompanies({
    districtName: district.name,
    categoryName: category.name,
    maxRequests,
  });

  if (summary.pendingAuditCount > 0) {
    triggerBackgroundAudits();
  }

  sendJson(res, 200, {
    data: {
      districtId: String(district._id),
      districtName: district.name,
      categoryId: String(category._id),
      categoryName: category.name,
      uniqueCompaniesFound: summary.uniqueCompaniesFound,
      newCompaniesAdded: summary.newCompaniesAdded,
      pendingAuditCount: summary.pendingAuditCount,
      noWebsiteCount: summary.noWebsiteCount,
    },
  });
}

async function handleStart(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const body = await readJsonBody(req);
  const filter: Record<string, unknown> = { hasWebsite: true };

  if (typeof body.districtId === "string" && body.districtId.trim()) {
    if (!isValidObjectId(body.districtId.trim())) {
      sendJson(res, 400, { error: { code: "INVALID_QUERY", message: "Invalid districtId." } });
      return;
    }
    filter.districtId = body.districtId.trim();
  }

  if (typeof body.categoryId === "string" && body.categoryId.trim()) {
    if (!isValidObjectId(body.categoryId.trim())) {
      sendJson(res, 400, { error: { code: "INVALID_QUERY", message: "Invalid categoryId." } });
      return;
    }
    filter.categoryId = body.categoryId.trim();
  }

  // First resume any remaining pending websites; if none are pending, re-queue all matching websites
  let pendingCount = await CompanyModel.countDocuments({
    ...filter,
    status: "pending_audit",
    auditAttempts: { $lt: 3 },
  });

  if (pendingCount === 0) {
    const resetRes = await CompanyModel.updateMany(filter, {
      $set: {
        status: "pending_audit",
        claimedAt: null,
        auditAttempts: 0,
      },
    });
    pendingCount = resetRes.modifiedCount;
  } else {
    await CompanyModel.updateMany(
      { ...filter, status: "pending_audit", claimedAt: { $ne: null } },
      { $set: { claimedAt: null } }
    );
  }

  if (pendingCount > 0) {
    stopRequested = false;
    triggerBackgroundAudits();
  }

  sendJson(res, 200, {
    data: { queued: pendingCount, started: pendingCount > 0 },
  });
}

async function handleStop(res: ServerResponse): Promise<void> {
  stopRequested = true;
  await CompanyModel.updateMany(
    { status: "pending_audit", claimedAt: { $ne: null } },
    { $set: { claimedAt: null } }
  );
  sendJson(res, 200, {
    data: { stopped: true },
  });
}

async function handleRefresh(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const body = await readJsonBody(req);
  const filter: Record<string, unknown> = { hasWebsite: true };

  if (typeof body.districtId === "string" && body.districtId.trim()) {
    if (!isValidObjectId(body.districtId.trim())) {
      sendJson(res, 400, { error: { code: "INVALID_QUERY", message: "Invalid districtId." } });
      return;
    }
    filter.districtId = body.districtId.trim();
  }

  if (typeof body.categoryId === "string" && body.categoryId.trim()) {
    if (!isValidObjectId(body.categoryId.trim())) {
      sendJson(res, 400, { error: { code: "INVALID_QUERY", message: "Invalid categoryId." } });
      return;
    }
    filter.categoryId = body.categoryId.trim();
  }

  const updateRes = await CompanyModel.updateMany(filter, {
    $set: {
      status: "pending_audit",
      claimedAt: null,
      auditAttempts: 0,
    },
  });

  if (updateRes.modifiedCount > 0) {
    triggerBackgroundAudits();
  }

  sendJson(res, 200, {
    data: { queued: updateRes.modifiedCount },
  });
}

async function startWorkerServer(): Promise<void> {
  await connectWorkerDatabase();

  const server = http.createServer((req, res) => {
    void (async () => {
      if (req.method === "OPTIONS") {
        setCorsHeaders(res);
        res.writeHead(204);
        res.end();
        return;
      }

      const urlPath = (req.url ?? "/").split("?")[0];

      try {
        if (req.method === "GET" && (urlPath === "/api/worker/status" || urlPath === "/status")) {
          await handleStatus(res);
          return;
        }
        if (
          req.method === "POST" &&
          (urlPath === "/api/worker/search-audit" || urlPath === "/search-audit")
        ) {
          await handleSearchAudit(req, res);
          return;
        }
        if (
          req.method === "POST" &&
          (urlPath === "/api/worker/discover-category" || urlPath === "/discover-category")
        ) {
          await handleDiscoverCategory(req, res);
          return;
        }
        if (req.method === "POST" && (urlPath === "/api/worker/start" || urlPath === "/start")) {
          await handleStart(req, res);
          return;
        }
        if (req.method === "POST" && (urlPath === "/api/worker/refresh" || urlPath === "/refresh")) {
          await handleRefresh(req, res);
          return;
        }
        if (req.method === "POST" && (urlPath === "/api/worker/stop" || urlPath === "/stop")) {
          await handleStop(res);
          return;
        }

        sendJson(res, 404, { error: { code: "NOT_FOUND", message: "Worker route not found." } });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Worker server error.";
        console.error("[worker-server] Request error:", message);
        sendJson(res, 500, { error: { code: "WORKER_ERROR", message } });
      }
    })();
  });

  server.listen(WORKER_PORT, () => {
    console.log(`Worker trigger server listening on http://localhost:${WORKER_PORT}`);
  });
}

startWorkerServer().catch((err: unknown) => {
  console.error("Failed to start worker server:", err);
  process.exit(1);
});
