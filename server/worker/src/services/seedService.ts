import { CategoryModel, DistrictModel } from "@web-audit/shared/models";
import { BUSINESS_CATEGORIES, type SeedCategory } from "../seed/categories.js";
import { TAMIL_NADU_DISTRICTS, type SeedDistrict } from "../seed/districts.js";

export interface SeedResult {
  districtsUpserted: number;
  districtsMatched: number;
  categoriesUpserted: number;
  categoriesMatched: number;
}

/**
 * Idempotently loads districts (with subAreas) and categories into MongoDB Atlas.
 * Uses $setOnInsert for isActive so manual isActive changes are never overwritten.
 */
export async function seedDatabase(
  districts: readonly SeedDistrict[] = TAMIL_NADU_DISTRICTS,
  categories: readonly SeedCategory[] = BUSINESS_CATEGORIES
): Promise<SeedResult> {
  const districtOps = districts.map((district) => ({
    updateOne: {
      filter: { name: district.name, state: district.state },
      update: {
        $set: {
          subAreas: district.subAreas,
        },
        $setOnInsert: {
          name: district.name,
          state: district.state,
          isActive: district.isActive,
        },
      },
      upsert: true,
    },
  }));

  const categoryOps = categories.map((category) => ({
    updateOne: {
      filter: { name: category.name },
      update: {
        $set: {
          group: category.group,
        },
        $setOnInsert: {
          name: category.name,
          isActive: category.isActive,
        },
      },
      upsert: true,
    },
  }));

  const [districtRes, categoryRes] = await Promise.all([
    districtOps.length > 0 ? DistrictModel.bulkWrite(districtOps) : null,
    categoryOps.length > 0 ? CategoryModel.bulkWrite(categoryOps) : null,
  ]);

  return {
    districtsUpserted: districtRes?.upsertedCount ?? 0,
    districtsMatched: districtRes?.matchedCount ?? 0,
    categoriesUpserted: categoryRes?.upsertedCount ?? 0,
    categoriesMatched: categoryRes?.matchedCount ?? 0,
  };
}
