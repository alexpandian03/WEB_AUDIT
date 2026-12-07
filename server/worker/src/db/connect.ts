import mongoose from "mongoose";
import {
  AuditReportModel,
  CategoryModel,
  CompanyModel,
  DiscoveryJobModel,
  DistrictModel,
} from "@web-audit/shared/models";

/**
 * Connects the worker runtime to MongoDB Atlas using worker_readwrite credentials.
 */
export async function connectWorkerDatabase(): Promise<typeof mongoose> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI environment variable is required.");
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }

  return mongoose.connect(uri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 15000,
  });
}

/**
 * Ensures all collection indexes defined in DATABASE.md exist in MongoDB Atlas.
 */
export async function syncDatabaseIndexes(): Promise<void> {
  await Promise.all([
    DistrictModel.syncIndexes(),
    CategoryModel.syncIndexes(),
    CompanyModel.syncIndexes(),
    AuditReportModel.syncIndexes(),
    DiscoveryJobModel.syncIndexes(),
  ]);
}

export async function disconnectWorkerDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
