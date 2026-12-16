import {
  STALE_CLAIM_WINDOW_MS,
  type CompanyStatus,
  type DisplayStatus,
  type ValidatedCompanyQuery,
} from "@web-audit/shared";
import { CategoryModel, DistrictModel } from "@web-audit/shared/models";
import mongoose from "mongoose";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Derives the public/UI status without exposing internal claim timestamps.
 */
export function getEffectiveStatus(
  company: { status: string; claimedAt?: Date | null },
  now: Date = new Date()
): DisplayStatus {
  if (company.status === "pending_audit" && company.claimedAt) {
    const staleCutoff = now.getTime() - STALE_CLAIM_WINDOW_MS;
    if (new Date(company.claimedAt).getTime() >= staleCutoff) {
      return "checking";
    }
  }
  return company.status as CompanyStatus;
}

export function buildMongoCompanyFilter(
  query: ValidatedCompanyQuery,
  now: Date = new Date()
): Record<string, unknown> {
  const filter: Record<string, unknown> = {};

  if (query.districtId) {
    filter.districtId = new mongoose.Types.ObjectId(query.districtId);
  }
  if (query.categoryId) {
    filter.categoryId = new mongoose.Types.ObjectId(query.categoryId);
  }
  if (query.status) {
    const staleCutoff = new Date(now.getTime() - STALE_CLAIM_WINDOW_MS);
    if (query.status === "checking") {
      filter.status = "pending_audit";
      filter.claimedAt = { $gte: staleCutoff };
    } else if (query.status === "pending_audit") {
      filter.status = "pending_audit";
      filter.$or = [{ claimedAt: null }, { claimedAt: { $lt: staleCutoff } }];
    } else {
      filter.status = query.status;
    }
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
  if (query.hasWebsite !== undefined) {
    filter.hasWebsite = query.hasWebsite;
  }
  if (query.copyrightStatus) {
    filter.copyrightStatus = query.copyrightStatus === "unknown" ? null : query.copyrightStatus;
  }
  if (query.brokenLinksFilter === "has_broken") {
    filter.brokenLinksCount = { $gt: 0 };
  } else if (query.brokenLinksFilter === "none_found") {
    filter.brokenLinksCount = 0;
    filter.linkSslIssuesCount = 0;
    if (!filter.status) {
      filter.status = { $in: ["healthy", "has_issues", "critical"] };
    }
  } else if (query.brokenLinksFilter === "has_ssl_issues") {
    filter.linkSslIssuesCount = { $gt: 0 };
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
