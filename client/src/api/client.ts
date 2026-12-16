import type {
  CopyrightStatus,
  DisplayStatus,
  IssueType,
} from "@web-audit/shared";

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ?? "";
const WORKER_API_BASE =
  (import.meta.env.VITE_WORKER_API_URL as string | undefined)?.replace(/\/$/, "") ?? "/worker-api";

export interface FilterDistrict {
  id: string;
  name: string;
  state: string;
}

export interface FilterCategory {
  id: string;
  name: string;
  group: string | null;
}

export interface FilterOption<T extends string = string> {
  key: T;
  label: string;
}

export interface FiltersData {
  districts: FilterDistrict[];
  categories: FilterCategory[];
  statuses: FilterOption<DisplayStatus>[];
  issueTypes: FilterOption<IssueType>[];
  developers?: string[];
}

export interface WebsiteStats {
  totalWebsites: number;
  brokenLinks: number;
  noneFound: number;
  sslIssues: number;
  copyrightCurrent: number;
  copyrightOutdated: number;
  copyrightNoYear: number;
  copyrightMissing: number;
  copyrightUnknown: number;
  pendingOrChecking: number;
  auditedWebsites: number;
}

export interface CompanySummary {
  companiesFound: number;
  noWebsite: number;
  hasIssues: number;
  critical: number;
  websiteStats?: WebsiteStats;
}

export interface CompanyItem {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  websiteUrl: string | null;
  hasWebsite: boolean;
  districtName: string;
  categoryName: string;
  status: DisplayStatus;
  statusLabel: string;
  mainIssue: string | null;
  developerName?: string | null;
  developerUrl?: string | null;
  platform?: string | null;
  isGenericPlatform?: boolean;
  issueTypes: IssueType[];
  copyrightYear?: number | null;
  copyrightStatus?: CopyrightStatus | null;
  brokenLinksCount?: number;
  checkedLinksCount?: number;
  linkSslIssuesCount?: number;
  lastAuditedAt: string | null;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface CompanyReportData {
  company: {
    id: string;
    name: string;
    phone: string | null;
    address: string | null;
    websiteUrl: string | null;
    districtName: string;
    categoryName: string;
    status: DisplayStatus;
    statusLabel: string;
    developerName?: string | null;
    developerUrl?: string | null;
    platform?: string | null;
    isGenericPlatform?: boolean;
    lastAuditedAt: string | null;
  };
  report: {
    auditedUrl: string;
    overallStatus: "healthy" | "has_issues" | "critical";
    mainIssue: string;
    developerName?: string | null;
    developerUrl?: string | null;
    platform?: string | null;
    isGenericPlatform?: boolean;
    durationMs: number;
    checks: {
      reachability: {
        status: string;
        httpCode: number | null;
        sslValid: boolean | null;
        errorType: string | null;
        explanation: string;
      };
      incompleteLoading: {
        status: string;
        failedAssetsCount: number;
        consoleErrorsCount: number;
        failedUrlsSample: string[];
        explanation: string;
      };
      slowLoading: {
        status: string;
        ttfbMs: number | null;
        totalLoadTimeMs: number | null;
        lighthouseScore: number | null;
        explanation: string;
      };
      brokenLinks: {
        status: string;
        checkedCount: number;
        brokenCount: number;
        brokenUrlsSample: string[];
        linkSslCount?: number;
        linkSslUrlsSample?: string[];
        linkSslExplanation?: string | null;
        explanation: string;
      };
      copyright: {
        status: string;
        detectedYear: number | null;
        explanation: string;
      };
      loadBalancer: {
        status: string;
        isLikelyNeeded: boolean;
        cdnOrLbDetected: string | null;
        parallelTestErrorRate: number | null;
        parallelTestSlowdownRatio: number | null;
        explanation: string;
      };
      malware: {
        status: string;
        localFlagged: boolean;
        webRiskConfirmed: boolean;
        threatTypes: string[];
        explanation: string;
      };
    };
  };
}

export interface CompanyQueryParams {
  districtId?: string;
  categoryId?: string;
  status?: string;
  issueType?: string;
  developer?: string;
  hideGenericPlatforms?: boolean;
  hasWebsite?: boolean;
  copyrightStatus?: string;
  brokenLinksFilter?: string;
  q?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function buildQueryString(params: CompanyQueryParams): string {
  const sp = new URLSearchParams();
  if (params.districtId) sp.set("districtId", params.districtId);
  if (params.categoryId) sp.set("categoryId", params.categoryId);
  if (params.status) sp.set("status", params.status);
  if (params.issueType) sp.set("issueType", params.issueType);
  if (params.developer) sp.set("developer", params.developer);
  if (params.hideGenericPlatforms) sp.set("hideGenericPlatforms", "true");
  if (params.hasWebsite !== undefined) sp.set("hasWebsite", String(params.hasWebsite));
  if (params.copyrightStatus) sp.set("copyrightStatus", params.copyrightStatus);
  if (params.brokenLinksFilter) sp.set("brokenLinksFilter", params.brokenLinksFilter);
  if (params.q) sp.set("q", params.q);
  if (params.page && params.page > 1) sp.set("page", String(params.page));
  if (params.limit) sp.set("limit", String(params.limit));
  if (params.sortBy) sp.set("sortBy", params.sortBy);
  if (params.sortOrder) sp.set("sortOrder", params.sortOrder);
  const str = sp.toString();
  return str ? `?${str}` : "";
}

async function fetchJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { signal });
  const body = (await res.json().catch(() => null)) as
    | T
    | { error?: { code?: string; message?: string } }
    | null;

  if (!res.ok) {
    const errBody = body as { error?: { code?: string; message?: string } } | null;
    throw new ApiClientError(
      res.status,
      errBody?.error?.code ?? "REQUEST_FAILED",
      errBody?.error?.message ?? "Could not load data. Please try again."
    );
  }
  if (!body) {
    throw new ApiClientError(
      res.status,
      "INVALID_RESPONSE",
      "API returned an invalid response. Check that VITE_API_BASE_URL points to your deployed API."
    );
  }
  return body as T;
}

export async function fetchFilters(signal?: AbortSignal): Promise<FiltersData> {
  const res = await fetchJson<{ data: FiltersData }>("/api/filters", signal);
  return res.data;
}

export async function fetchCompanySummary(
  params: CompanyQueryParams,
  signal?: AbortSignal
): Promise<CompanySummary> {
  const qs = buildQueryString({ ...params, page: undefined, limit: undefined });
  const res = await fetchJson<{ data: CompanySummary }>(`/api/companies/summary${qs}`, signal);
  return res.data;
}

export async function fetchCompanies(
  params: CompanyQueryParams,
  signal?: AbortSignal
): Promise<{ data: CompanyItem[]; meta: PaginationMeta }> {
  const qs = buildQueryString(params);
  return fetchJson<{ data: CompanyItem[]; meta: PaginationMeta }>(`/api/companies${qs}`, signal);
}

export async function fetchCompanyReport(
  companyId: string,
  signal?: AbortSignal
): Promise<CompanyReportData> {
  const res = await fetchJson<{ data: CompanyReportData }>(
    `/api/companies/${encodeURIComponent(companyId)}/report`,
    signal
  );
  return res.data;
}

export function getCsvExportUrl(params: CompanyQueryParams): string {
  const qs = buildQueryString({ ...params, page: undefined, limit: undefined });
  return `${API_BASE}/api/export/csv${qs}`;
}

export function getXlsxExportUrl(params: CompanyQueryParams): string {
  const qs = buildQueryString({ ...params, page: undefined, limit: undefined });
  return `${API_BASE}/api/export/xlsx${qs}`;
}

export interface SearchAuditResponse {
  districtId: string | null;
  districtName: string;
  categoryId: string | null;
  categoryName: string;
  uniqueCompaniesFound: number;
  newCompaniesAdded: number;
  pendingAuditCount: number;
  noWebsiteCount: number;
}

export interface WorkerStatusResponse {
  isRunning: boolean;
  activeAudits: number;
  pendingAudits: number;
  completedAudits: number;
  lastError: string | null;
}

async function fetchWorkerJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${WORKER_API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const body = (await res.json().catch(() => null)) as
    | { data?: T; error?: { code?: string; message?: string } }
    | null;

  if (!res.ok) {
    throw new ApiClientError(
      res.status,
      body?.error?.code ?? "WORKER_REQUEST_FAILED",
      body?.error?.message ?? "Worker service is unavailable. Make sure the worker server is running."
    );
  }
  return body!.data as T;
}

export async function triggerSearchAudit(
  query: string,
  maxRequests = 2
): Promise<SearchAuditResponse> {
  return fetchWorkerJson<SearchAuditResponse>("/search-audit", {
    method: "POST",
    body: JSON.stringify({ query, maxRequests }),
  });
}

export async function triggerStartAudits(params?: {
  districtId?: string;
  categoryId?: string;
}): Promise<{ queued: number; started: boolean }> {
  return fetchWorkerJson<{ queued: number; started: boolean }>("/start", {
    method: "POST",
    body: JSON.stringify(params ?? {}),
  });
}

export async function triggerForceRefresh(params?: {
  districtId?: string;
  categoryId?: string;
}): Promise<{ queued: number }> {
  return fetchWorkerJson<{ queued: number }>("/refresh", {
    method: "POST",
    body: JSON.stringify(params ?? {}),
  });
}

export async function triggerStopAudits(): Promise<{ stopped: boolean }> {
  return fetchWorkerJson<{ stopped: boolean }>("/stop", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function fetchWorkerStatus(): Promise<WorkerStatusResponse> {
  return fetchWorkerJson<WorkerStatusResponse>("/status");
}

export interface CategoryCountItem {
  id: string;
  name: string;
  group: string;
  isActive: boolean;
  totalCompanies: number;
  withWebsite: number;
  noWebsite: number;
  hasIssues: number;
  critical: number;
  pendingAudit: number;
}

export async function fetchCategoryCounts(
  districtId?: string,
  signal?: AbortSignal
): Promise<CategoryCountItem[]> {
  const qs = districtId ? `?districtId=${encodeURIComponent(districtId)}` : "";
  const res = await fetchJson<{ data: CategoryCountItem[] }>(`/api/categories/counts${qs}`, signal);
  return res.data;
}

export async function triggerDiscoverCategory(
  districtId: string,
  categoryId: string
): Promise<SearchAuditResponse> {
  return fetchWorkerJson<SearchAuditResponse>("/discover-category", {
    method: "POST",
    body: JSON.stringify({ districtId, categoryId }),
  });
}
