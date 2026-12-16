import { ISSUE_TYPES, type IssueType } from "../constants/issueTypes.js";
import {
  BROKEN_LINKS_FILTERS,
  COPYRIGHT_STATUSES,
  DISPLAY_STATUSES,
  type BrokenLinksFilter,
  type CopyrightStatus,
  type DisplayStatus,
} from "../constants/statuses.js";

export const MAX_PAGE_SIZE = 50;
export const DEFAULT_PAGE_SIZE = 25;
export const MAX_EXPORT_ROWS = 2000;
export const MAX_SEARCH_LENGTH = 100;

export const ALLOWED_SORT_FIELDS = [
  "name",
  "status",
  "lastAuditedAt",
  "createdAt",
  "brokenLinksCount",
  "copyrightYear",
] as const;
export type SortField = (typeof ALLOWED_SORT_FIELDS)[number];

export const ALLOWED_SORT_ORDERS = ["asc", "desc"] as const;
export type SortOrder = (typeof ALLOWED_SORT_ORDERS)[number];

export interface ValidatedCompanyQuery {
  districtId?: string;
  categoryId?: string;
  status?: DisplayStatus;
  issueType?: IssueType;
  developer?: string;
  hideGenericPlatforms?: boolean;
  hasWebsite?: boolean;
  copyrightStatus?: CopyrightStatus | "unknown";
  brokenLinksFilter?: BrokenLinksFilter;
  q?: string;
  page: number;
  limit: number;
  sortBy: SortField;
  sortOrder: SortOrder;
}

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; code: "INVALID_QUERY" | "INVALID_ID"; message: string };

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

export function isValidObjectId(value: string): boolean {
  return OBJECT_ID_REGEX.test(value);
}

function asString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function validateCompanyQuery(
  raw: Record<string, unknown>
): ValidationResult<ValidatedCompanyQuery> {
  const result: ValidatedCompanyQuery = {
    page: 1,
    limit: DEFAULT_PAGE_SIZE,
    sortBy: "name",
    sortOrder: "asc",
  };

  const districtId = asString(raw.districtId);
  if (districtId !== undefined) {
    if (!isValidObjectId(districtId)) {
      return { ok: false, code: "INVALID_QUERY", message: "Invalid districtId format." };
    }
    result.districtId = districtId;
  }

  const categoryId = asString(raw.categoryId);
  if (categoryId !== undefined) {
    if (!isValidObjectId(categoryId)) {
      return { ok: false, code: "INVALID_QUERY", message: "Invalid categoryId format." };
    }
    result.categoryId = categoryId;
  }

  const status = asString(raw.status);
  if (status !== undefined) {
    if (!(DISPLAY_STATUSES as readonly string[]).includes(status)) {
      return { ok: false, code: "INVALID_QUERY", message: "Invalid status value." };
    }
    result.status = status as DisplayStatus;
  }

  const issueType = asString(raw.issueType);
  if (issueType !== undefined) {
    if (!(ISSUE_TYPES as readonly string[]).includes(issueType)) {
      return { ok: false, code: "INVALID_QUERY", message: "Invalid issueType value." };
    }
    result.issueType = issueType as IssueType;
  }

  const q = asString(raw.q);
  if (q !== undefined) {
    if (q.length > MAX_SEARCH_LENGTH) {
      return {
        ok: false,
        code: "INVALID_QUERY",
        message: `Search query must be at most ${MAX_SEARCH_LENGTH} characters.`,
      };
    }
    result.q = q;
  }

  const developer = asString(raw.developer);
  if (developer !== undefined) {
    if (developer.length > MAX_SEARCH_LENGTH) {
      return {
        ok: false,
        code: "INVALID_QUERY",
        message: `developer filter must be at most ${MAX_SEARCH_LENGTH} characters.`,
      };
    }
    result.developer = developer;
  }

  if (raw.hideGenericPlatforms !== undefined && raw.hideGenericPlatforms !== "") {
    if (raw.hideGenericPlatforms === "true" || raw.hideGenericPlatforms === true) {
      result.hideGenericPlatforms = true;
    } else if (raw.hideGenericPlatforms === "false" || raw.hideGenericPlatforms === false) {
      result.hideGenericPlatforms = false;
    } else {
      return {
        ok: false,
        code: "INVALID_QUERY",
        message: "hideGenericPlatforms must be true or false.",
      };
    }
  }

  if (raw.hasWebsite !== undefined && raw.hasWebsite !== "") {
    if (raw.hasWebsite === "true" || raw.hasWebsite === true) {
      result.hasWebsite = true;
    } else if (raw.hasWebsite === "false" || raw.hasWebsite === false) {
      result.hasWebsite = false;
    } else {
      return {
        ok: false,
        code: "INVALID_QUERY",
        message: "hasWebsite must be true or false.",
      };
    }
  }

  const copyrightStatus = asString(raw.copyrightStatus);
  if (copyrightStatus !== undefined) {
    if (
      copyrightStatus !== "unknown" &&
      !(COPYRIGHT_STATUSES as readonly string[]).includes(copyrightStatus)
    ) {
      return { ok: false, code: "INVALID_QUERY", message: "Invalid copyrightStatus value." };
    }
    result.copyrightStatus = copyrightStatus as CopyrightStatus | "unknown";
  }

  const brokenLinksFilter = asString(raw.brokenLinksFilter);
  if (brokenLinksFilter !== undefined) {
    if (!(BROKEN_LINKS_FILTERS as readonly string[]).includes(brokenLinksFilter)) {
      return { ok: false, code: "INVALID_QUERY", message: "Invalid brokenLinksFilter value." };
    }
    result.brokenLinksFilter = brokenLinksFilter as BrokenLinksFilter;
  }

  if (raw.page !== undefined && raw.page !== "") {
    const pageNum = Number(raw.page);
    if (!Number.isInteger(pageNum) || pageNum < 1) {
      return { ok: false, code: "INVALID_QUERY", message: "page must be an integer >= 1." };
    }
    result.page = pageNum;
  }

  if (raw.limit !== undefined && raw.limit !== "") {
    const limitNum = Number(raw.limit);
    if (!Number.isInteger(limitNum) || limitNum < 1 || limitNum > MAX_PAGE_SIZE) {
      return {
        ok: false,
        code: "INVALID_QUERY",
        message: `limit must be an integer between 1 and ${MAX_PAGE_SIZE}.`,
      };
    }
    result.limit = limitNum;
  }

  const sortBy = asString(raw.sortBy);
  if (sortBy !== undefined) {
    if (!(ALLOWED_SORT_FIELDS as readonly string[]).includes(sortBy)) {
      return { ok: false, code: "INVALID_QUERY", message: "Invalid sortBy field." };
    }
    result.sortBy = sortBy as SortField;
  }

  const sortOrder = asString(raw.sortOrder);
  if (sortOrder !== undefined) {
    if (!(ALLOWED_SORT_ORDERS as readonly string[]).includes(sortOrder)) {
      return { ok: false, code: "INVALID_QUERY", message: "sortOrder must be asc or desc." };
    }
    result.sortOrder = sortOrder as SortOrder;
  }

  return { ok: true, value: result };
}
