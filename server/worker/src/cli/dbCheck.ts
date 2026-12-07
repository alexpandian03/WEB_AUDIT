import "dotenv/config";
import mongoose from "mongoose";
import { DistrictModel } from "@web-audit/shared/models";
import { connectWorkerDatabase, disconnectWorkerDatabase } from "../db/connect.js";

async function main(): Promise<void> {
  let readPassed = false;
  let writePassed = false;

  await connectWorkerDatabase();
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
        await probeCol.deleteOne({ _id: probeId });
        writePassed = true;
        console.log("WRITE: PASS");
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Unknown write error";
        console.error(`WRITE: FAIL (${msg})`);
      }
    }
  } finally {
    await disconnectWorkerDatabase();
  }

  if (!readPassed || !writePassed) {
    process.exit(1);
  }
}

main().catch((err: unknown) => {
  const msg = err instanceof Error ? err.message : "Unknown error";
  console.error(`DB check failed: ${msg}`);
  process.exit(1);
});
