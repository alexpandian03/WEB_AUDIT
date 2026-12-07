import "dotenv/config";
import { connectWorkerDatabase, disconnectWorkerDatabase } from "../db/connect.js";
import { clearDemoData } from "../services/demoService.js";

async function main(): Promise<void> {
  await connectWorkerDatabase();
  try {
    const res = await clearDemoData();
    console.log(
      `Demo clear complete: companiesDeleted=${res.companiesDeleted}, reportsDeleted=${res.reportsDeleted}`
    );
  } finally {
    await disconnectWorkerDatabase();
  }
}

main().catch((err: unknown) => {
  const msg = err instanceof Error ? err.message : "Unknown error during demo:clear";
  console.error(`Demo clear failed: ${msg}`);
  process.exit(1);
});
