import "dotenv/config";
import { connectWorkerDatabase, disconnectWorkerDatabase } from "../db/connect.js";
import { seedDemoData } from "../services/demoService.js";

async function main(): Promise<void> {
  await connectWorkerDatabase();
  try {
    const res = await seedDemoData();
    console.log(
      `Demo seed complete: companiesSeeded=${res.companiesSeeded}, reportsSeeded=${res.reportsSeeded}`
    );
  } finally {
    await disconnectWorkerDatabase();
  }
}

main().catch((err: unknown) => {
  const msg = err instanceof Error ? err.message : "Unknown error during demo:seed";
  console.error(`Demo seed failed: ${msg}`);
  process.exit(1);
});
