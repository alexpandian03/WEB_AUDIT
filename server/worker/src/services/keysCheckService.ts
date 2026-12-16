import { CategoryModel, DiscoveryJobModel, DistrictModel } from "@web-audit/shared/models";
import mongoose from "mongoose";
import { connectWorkerDatabase, disconnectWorkerDatabase } from "../db/connect.js";
import { checkUrlWithWebRisk } from "./webRiskClient.js";

const PLACES_TEXT_SEARCH_URL = "https://places.googleapis.com/v1/places:searchText";

export interface KeysCheckResult {
  missingEnvVars: string[];
  atlasReadWrite: boolean;
  placesKey: boolean;
  webRiskKey: boolean;
}

export interface KeysCheckOptions {
  fetchFn?: typeof fetch;
  logger?: (msg: string) => void;
  skipConnect?: boolean;
}

export async function runKeysCheck(options: KeysCheckOptions = {}): Promise<KeysCheckResult> {
  const log = options.logger ?? ((msg: string) => console.log(msg));
  const fetchFn = options.fetchFn ?? fetch;

  const requiredVars = ["MONGODB_URI", "GOOGLE_PLACES_API_KEY", "GOOGLE_WEB_RISK_API_KEY"];
  const missingEnvVars = requiredVars.filter((name) => !process.env[name]);

  if (missingEnvVars.length > 0) {
    log(`Missing environment variables: ${missingEnvVars.join(", ")}`);
  }

  let atlasReadWrite = false;
  let placesKey = false;
  let webRiskKey = false;

  // 1. Atlas worker read & write
  if (process.env.MONGODB_URI) {
    try {
      if (!options.skipConnect) {
        await connectWorkerDatabase();
      }
      await DistrictModel.countDocuments();
      const db = mongoose.connection.db;
      if (db) {
        const probeCol = db.collection("_keys_check_probe");
        const probeId = new mongoose.Types.ObjectId();
        await probeCol.insertOne({ _id: probeId, createdAt: new Date() });
        await probeCol.deleteOne({ _id: probeId });
        atlasReadWrite = true;
      }
    } catch {
      atlasReadWrite = false;
    }
  }
  log(`Atlas worker (read & write): ${atlasReadWrite ? "PASS" : "FAIL"}`);

  // 2. Google Places key: exactly ONE smallest request (pageSize: 1), counted in discovery_jobs
  const placesApiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (placesApiKey) {
    let requestAttempted = false;
    try {
      requestAttempted = true;
      const res = await fetchFn(PLACES_TEXT_SEARCH_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": placesApiKey,
          "X-Goog-FieldMask": "places.id",
        },
        body: JSON.stringify({
          textQuery: "Dental clinics in Tiruchirappalli, Tamil Nadu",
          pageSize: 1,
        }),
      });
      placesKey = res.ok;
    } catch {
      placesKey = false;
    }

    if (requestAttempted && atlasReadWrite) {
      try {
        const [district, category] = await Promise.all([
          DistrictModel.findOne({ isActive: true }).lean(),
          CategoryModel.findOne({ isActive: true }).lean(),
        ]);
        if (district && category) {
          await DiscoveryJobModel.create({
            districtId: district._id,
            categoryId: category._id,
            status: placesKey ? "completed" : "failed",
            placesRequestsUsed: 1,
            companiesFound: 0,
            newCompaniesAdded: 0,
            errorMessage: placesKey ? null : "keys:check Places probe failed",
            startedAt: new Date(),
            completedAt: new Date(),
          });
        }
      } catch {
        // Non-fatal if seed hasn't run yet
      }
    }
  }
  log(`Google Places API key: ${placesKey ? "PASS" : "FAIL"}`);

  // 3. Google Web Risk key: exactly ONE lookup of a harmless known-good URL
  let webRiskError: string | null = null;
  if (process.env.GOOGLE_WEB_RISK_API_KEY) {
    const wr = await checkUrlWithWebRisk("https://example.com", {
      fetchFn,
      cache: new Map(),
    });
    webRiskKey = wr.checked && wr.error === null;
    webRiskError = wr.error;
  }
  log(
    `Google Web Risk API key: ${webRiskKey ? "PASS" : `FAIL${webRiskError ? ` (${webRiskError})` : ""}`}`
  );

  if (!options.skipConnect && process.env.MONGODB_URI) {
    await disconnectWorkerDatabase().catch(() => undefined);
  }

  return {
    missingEnvVars,
    atlasReadWrite,
    placesKey,
    webRiskKey,
  };
}
