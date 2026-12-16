import "dotenv/config";
import { CategoryModel, DistrictModel } from "@web-audit/shared/models";
import {
  connectWorkerDatabase,
  disconnectWorkerDatabase,
  syncDatabaseIndexes,
} from "../db/connect.js";
import { seedDatabase } from "../services/seedService.js";

async function main(): Promise<void> {
  const activateAll = process.argv.includes("--activate-all");
  await connectWorkerDatabase();
  try {
    await syncDatabaseIndexes();
    const result = await seedDatabase();
    if (activateAll) {
      await Promise.all([
        CategoryModel.updateMany({}, { $set: { isActive: true } }),
        DistrictModel.updateMany({}, { $set: { isActive: true } }),
      ]);
    }
    console.log(
      `Seed complete: districts(upserted=${result.districtsUpserted}, matched=${result.districtsMatched}), ` +
        `categories(upserted=${result.categoriesUpserted}, matched=${result.categoriesMatched})` +
        (activateAll ? ", activatedAllCategories=true" : "")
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
