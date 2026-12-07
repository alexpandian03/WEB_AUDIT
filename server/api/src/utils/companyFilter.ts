import type { ValidatedCompanyQuery } from "@web-audit/shared";
import { CategoryModel, DistrictModel } from "@web-audit/shared/models";
import mongoose from "mongoose";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function buildMongoCompanyFilter(query: ValidatedCompanyQuery): Record<string, unknown> {
  const filter: Record<string, unknown> = {};

  if (query.districtId) {
    filter.districtId = new mongoose.Types.ObjectId(query.districtId);
  }
  if (query.categoryId) {
    filter.categoryId = new mongoose.Types.ObjectId(query.categoryId);
  }
  if (query.status) {
    filter.status = query.status;
  }
  if (query.issueType) {
    filter.issueTypes = query.issueType;
  }
  if (query.developer) {
    filter.developerName = { $regex: escapeRegex(query.developer), $options: "i" };
  }
  if (query.hideGenericPlatforms) {
    filter.isGenericPlatform = { $ne: true };
  }
  if (query.q) {
    filter.$text = { $search: query.q };
  }

  return filter;
}

export async function getLookupMaps(): Promise<{
  districtMap: Map<string, string>;
  categoryMap: Map<string, string>;
}> {
  const [districts, categories] = await Promise.all([
    DistrictModel.find({}, { _id: 1, name: 1 }).lean(),
    CategoryModel.find({}, { _id: 1, name: 1 }).lean(),
  ]);

  const districtMap = new Map(districts.map((d) => [String(d._id), d.name]));
  const categoryMap = new Map(categories.map((c) => [String(c._id), c.name]));
  return { districtMap, categoryMap };
}
