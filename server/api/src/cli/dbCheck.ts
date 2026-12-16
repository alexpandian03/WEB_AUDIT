import "dotenv/config";
import mongoose from "mongoose";
import { DistrictModel } from "@web-audit/shared/models";
import { connectToDatabase, disconnectDatabase } from "../db/connect.js";

async function main(): Promise<void> {
  let readPassed = false;
  let writeRejectedPassed = false;

  await connectToDatabase();
  try {
    try {
      await DistrictModel.countDocuments();
      readPassed = true;
      console.log("READ: PASS");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unknown read error";
      console.error(`READ: FAIL (${msg})`);
    }

    const db = mongoose.connection.db;
    if (db) {
      const probeCol = db.collection("_db_check_probe");
      const probeId = new mongoose.Types.ObjectId();
      try {
        await probeCol.insertOne({ _id: probeId, createdAt: new Date() });
        // If write unexpectedly succeeded, clean it up and report FAIL
        await probeCol.deleteOne({ _id: probeId }).catch(() => undefined);
        console.error("WRITE REJECTED: FAIL (database user was allowed to write)");
      } catch {
        writeRejectedPassed = true;
        console.log("WRITE REJECTED: PASS (read-only user cannot write)");
      }
    }
  } finally {
    await disconnectDatabase();
  }

  if (!readPassed || !writeRejectedPassed) {
    process.exit(1);
  }
}

main().catch((err: unknown) => {
  const msg = err instanceof Error ? err.message : "Unknown error";
  console.error(`DB check failed: ${msg}`);
  process.exit(1);
});
