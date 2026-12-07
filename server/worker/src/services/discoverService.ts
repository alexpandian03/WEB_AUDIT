import { CategoryModel, CompanyModel, DiscoveryJobModel, DistrictModel } from "@web-audit/shared/models";
import {
  buildPlacesQuery,
  PlacesFatalError,
  PlacesRetryExhaustedError,
  searchPlacesText,
  type NormalizedPlace,
  type PlacesClientOptions,
} from "./placesClient.js";
import { getMonthlyPlacesRequestsUsed, getPlacesMonthlyCap } from "./quotaService.js";

const TARGET_COMPANIES_PER_CATEGORY = 100;

const SOCIAL_OR_DIRECTORY_DOMAINS = [
  "facebook.com",
  "fb.com",
  "instagram.com",
  "linkedin.com",
  "twitter.com",
  "x.com",
  "youtube.com",
  "youtu.be",
  "wa.me",
  "justdial.com",
  "indiamart.com",
  "sulekha.com",
  "linktr.ee",
] as const;

export function isSocialOrDirectoryUrl(url: string | null): boolean {
  if (!url) return false;
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    return SOCIAL_OR_DIRECTORY_DOMAINS.some(
      (domain) => hostname === domain || hostname.endsWith(`.${domain}`)
    );
  } catch {
    return false;
  }
}

export interface DiscoverOptions {
  districtName: string;
  categoryName: string;
  subArea?: string;
  maxRequests?: number;
  dryRun?: boolean;
  placesOptions?: PlacesClientOptions;
  logger?: (msg: string) => void;
}

export interface DiscoverSummary {
  dryRun: boolean;
  monthlyUsedAtStart: number;
  monthlyCap: number;
  monthlyRemainingAtStart: number;
  monthlyUsedAtEnd: number;
  monthlyRemainingAtEnd: number;
  requestsUsed: number;
  uniqueCompaniesFound: number;
  newCompaniesAdded: number;
  noWebsiteCount: number;
  pendingAuditCount: number;
  sameCategoryDuplicates: number;
  otherCategoryDuplicates: number;
  socialOrDirectoryCount: number;
  plannedQueries: string[];
}

async function upsertDiscoveredPlace(
  place: NormalizedPlace,
  districtId: unknown,
  categoryId: unknown
): Promise<{
  isNew: boolean;
  isOtherCategoryDuplicate: boolean;
  resultingStatus: "no_website" | "pending_audit" | "unchanged";
}> {
  const existing = await CompanyModel.findOne({ placeId: place.placeId }).lean();

  if (!existing) {
    const hasWebsite = place.websiteUrl !== null;
    const status = hasWebsite ? "pending_audit" : "no_website";
    await CompanyModel.create({
      placeId: place.placeId,
      name: place.name,
      phone: place.phone,
      address: place.address,
      websiteUrl: place.websiteUrl,
      hasWebsite,
      districtId,
      categoryId,
      status,
      mainIssue: null,
      issueTypes: [],
      lastAuditedAt: null,
      claimedAt: null,
      auditAttempts: 0,
    });
    return { isNew: true, isOtherCategoryDuplicate: false, resultingStatus: status };
  }

  const isOtherCategoryDuplicate = String(existing.categoryId) !== String(categoryId);
  const previousUrl = existing.websiteUrl ?? null;
  const nextUrl = place.websiteUrl;

  const updateFields: Record<string, unknown> = {
    name: place.name,
    phone: place.phone,
    address: place.address,
  };

  let resultingStatus: "no_website" | "pending_audit" | "unchanged" = "unchanged";

  if (previousUrl !== nextUrl) {
    if (nextUrl === null) {
      updateFields.websiteUrl = null;
      updateFields.hasWebsite = false;
      updateFields.status = "no_website";
      updateFields.mainIssue = null;
      updateFields.issueTypes = [];
      updateFields.claimedAt = null;
      updateFields.auditAttempts = 0;
      resultingStatus = "no_website";
    } else {
      updateFields.websiteUrl = nextUrl;
      updateFields.hasWebsite = true;
      updateFields.status = "pending_audit";
      updateFields.mainIssue = null;
      updateFields.issueTypes = [];
      updateFields.claimedAt = null;
      updateFields.auditAttempts = 0;
      resultingStatus = "pending_audit";
    }
  }

  await CompanyModel.updateOne({ _id: existing._id }, { $set: updateFields });
  return { isNew: false, isOtherCategoryDuplicate, resultingStatus };
}

export async function discoverCompanies(options: DiscoverOptions): Promise<DiscoverSummary> {
  const log = options.logger ?? ((msg: string) => console.log(msg));

  const district = await DistrictModel.findOne({ name: options.districtName }).lean();
  if (!district) {
    throw new Error(`District "${options.districtName}" not found. Run npm run seed first.`);
  }
  if (!district.isActive) {
    throw new Error(`District "${options.districtName}" is inactive.`);
  }

  const category = await CategoryModel.findOne({ name: options.categoryName }).lean();
  if (!category) {
    throw new Error(`Category "${options.categoryName}" not found. Run npm run seed first.`);
  }
  if (!category.isActive) {
    throw new Error(`Category "${options.categoryName}" is inactive.`);
  }

  const subAreasToSearch = options.subArea
    ? [options.subArea]
    : district.subAreas.length > 0
      ? district.subAreas
      : [district.name];

  const plannedQueries = subAreasToSearch.map((subArea) =>
    buildPlacesQuery(category.name, subArea, district.name)
  );

  const monthlyCap = getPlacesMonthlyCap();
  const monthlyUsedAtStart = await getMonthlyPlacesRequestsUsed();
  const monthlyRemainingAtStart = Math.max(0, monthlyCap - monthlyUsedAtStart);

  log(
    `Monthly Places API usage at start: ${monthlyUsedAtStart} / ${monthlyCap} (remaining: ${monthlyRemainingAtStart})`
  );

  const effectiveBudget =
    options.maxRequests !== undefined
      ? Math.min(options.maxRequests, monthlyRemainingAtStart)
      : monthlyRemainingAtStart;

  if (options.dryRun) {
    log("DRY RUN: Zero Google Places API calls will be made.");
    log(`Sub-areas (${subAreasToSearch.length}): ${subAreasToSearch.join(", ")}`);
    log(`Planned queries:\n  - ${plannedQueries.join("\n  - ")}`);
    log(`Maximum requests for this run: ${effectiveBudget}`);
    return {
      dryRun: true,
      monthlyUsedAtStart,
      monthlyCap,
      monthlyRemainingAtStart,
      monthlyUsedAtEnd: monthlyUsedAtStart,
      monthlyRemainingAtEnd: monthlyRemainingAtStart,
      requestsUsed: 0,
      uniqueCompaniesFound: 0,
      newCompaniesAdded: 0,
      noWebsiteCount: 0,
      pendingAuditCount: 0,
      sameCategoryDuplicates: 0,
      otherCategoryDuplicates: 0,
      socialOrDirectoryCount: 0,
      plannedQueries,
    };
  }

  if (monthlyRemainingAtStart <= 0) {
    throw new Error(
      `Monthly Places API request cap (${monthlyCap}) reached (${monthlyUsedAtStart} used). Refusing to start.`
    );
  }
  if (options.maxRequests !== undefined && options.maxRequests <= 0) {
    throw new Error("--max-requests must be a positive integer.");
  }

  const job = await DiscoveryJobModel.create({
    districtId: district._id,
    categoryId: category._id,
    status: "running",
    placesRequestsUsed: 0,
    companiesFound: 0,
    newCompaniesAdded: 0,
    startedAt: new Date(),
  });

  let requestsUsed = 0;
  let newCompaniesAdded = 0;
  let noWebsiteCount = 0;
  let pendingAuditCount = 0;
  let sameCategoryDuplicates = 0;
  let otherCategoryDuplicates = 0;
  let socialOrDirectoryCount = 0;
  const seenPlaceIds = new Set<string>();

  try {
    for (const query of plannedQueries) {
      const existingCategoryCount = await CompanyModel.countDocuments({
        districtId: district._id,
        categoryId: category._id,
      });
      if (existingCategoryCount >= TARGET_COMPANIES_PER_CATEGORY) {
        break;
      }

      const remainingBudget = effectiveBudget - requestsUsed;
      if (remainingBudget <= 0) {
        break;
      }

      const queryResult = await searchPlacesText(query, remainingBudget, options.placesOptions);
      requestsUsed += queryResult.requestsAttempted;

      for (const place of queryResult.places) {
        if (seenPlaceIds.has(place.placeId)) {
          sameCategoryDuplicates += 1;
          continue;
        }
        seenPlaceIds.add(place.placeId);

        if (isSocialOrDirectoryUrl(place.websiteUrl)) {
          socialOrDirectoryCount += 1;
        }

        const outcome = await upsertDiscoveredPlace(place, district._id, category._id);
        if (outcome.isNew) {
          newCompaniesAdded += 1;
        } else if (outcome.isOtherCategoryDuplicate) {
          otherCategoryDuplicates += 1;
        } else {
          sameCategoryDuplicates += 1;
        }

        if (outcome.resultingStatus === "no_website") {
          noWebsiteCount += 1;
        } else if (outcome.resultingStatus === "pending_audit") {
          pendingAuditCount += 1;
        }
      }
    }

    await DiscoveryJobModel.updateOne(
      { _id: job._id },
      {
        $set: {
          status: "completed",
          placesRequestsUsed: requestsUsed,
          companiesFound: seenPlaceIds.size,
          newCompaniesAdded,
          completedAt: new Date(),
        },
      }
    );

    const monthlyUsedAtEnd = monthlyUsedAtStart + requestsUsed;
    const monthlyRemainingAtEnd = Math.max(0, monthlyCap - monthlyUsedAtEnd);

    log(
      `Discovery complete:\n` +
        `  Requests used this run: ${requestsUsed}\n` +
        `  Monthly Places API usage at end: ${monthlyUsedAtEnd} / ${monthlyCap} (remaining: ${monthlyRemainingAtEnd})\n` +
        `  Unique companies found: ${seenPlaceIds.size}\n` +
        `  New companies added: ${newCompaniesAdded}\n` +
        `  No-website count (new/updated): ${noWebsiteCount}\n` +
        `  Pending-audit count (new/updated): ${pendingAuditCount}\n` +
        `  Duplicates (same category): ${sameCategoryDuplicates}\n` +
        `  Duplicates (other category): ${otherCategoryDuplicates}\n` +
        `  Social/directory URLs counted: ${socialOrDirectoryCount}`
    );

    return {
      dryRun: false,
      monthlyUsedAtStart,
      monthlyCap,
      monthlyRemainingAtStart,
      monthlyUsedAtEnd,
      monthlyRemainingAtEnd,
      requestsUsed,
      uniqueCompaniesFound: seenPlaceIds.size,
      newCompaniesAdded,
      noWebsiteCount,
      pendingAuditCount,
      sameCategoryDuplicates,
      otherCategoryDuplicates,
      socialOrDirectoryCount,
      plannedQueries,
    };
  } catch (err) {
    if (err instanceof PlacesFatalError || err instanceof PlacesRetryExhaustedError) {
      requestsUsed += err.requestsAttempted;
    }
    const safeMessage = err instanceof Error ? err.message : "Unknown discovery error";
    await DiscoveryJobModel.updateOne(
      { _id: job._id },
      {
        $set: {
          status: "failed",
          placesRequestsUsed: requestsUsed,
          companiesFound: seenPlaceIds.size,
          newCompaniesAdded,
          errorMessage: safeMessage,
          completedAt: new Date(),
        },
      }
    );
    throw err;
  }
}
