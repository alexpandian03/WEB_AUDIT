import "dotenv/config";
import {
  connectWorkerDatabase,
  disconnectWorkerDatabase,
  syncDatabaseIndexes,
} from "../db/connect.js";
import { seedDatabase } from "../services/seedService.js";

async function main(): Promise<void> {
  await connectWorkerDatabase();
  try {
    await syncDatabaseIndexes();
    const result = await seedDatabase();
    console.log(
      `Seed complete: districts(upserted=${result.districtsUpserted}, matched=${result.districtsMatched}), ` +
        `categories(upserted=${result.categoriesUpserted}, matched=${result.categoriesMatched})`
    );
  } finally {
    await disconnectWorkerDatabase();
  }
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : "Unknown error during seed";
  console.error(`Seed failed: ${message}`);
  process.exit(1);
});
