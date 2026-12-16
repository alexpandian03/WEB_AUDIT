import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  fetchCompanies,
  fetchCompanyReport,
  fetchCompanySummary,
  fetchFilters,
  fetchWorkerStatus,
  getCsvExportUrl,
  getXlsxExportUrl,
  triggerSearchAudit,
  triggerStartAudits,
  triggerStopAudits,
  type CompanyItem,
  type CompanyReportData,
  type CompanySummary,
  type FiltersData,
  type PaginationMeta,
} from "../api/client";
import type { FilterValues } from "../components/FilterBar";

export interface UseDirectoryOptions {
  hasWebsiteOnly?: boolean;
  defaultSortBy?: string;
  defaultSortOrder?: "asc" | "desc";
}

export function useDirectoryData(fixedStatus?: string, options?: UseDirectoryOptions) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [filtersData, setFiltersData] = useState<FiltersData | null>(null);
  const [summary, setSummary] = useState<CompanySummary | null>(null);
  const [items, setItems] = useState<CompanyItem[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [searching, setSearching] = useState(false);
  const [starting, setStarting] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [workerRunning, setWorkerRunning] = useState(false);
  const [workerError, setWorkerError] = useState<string | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerError, setDrawerError] = useState<string | null>(null);
  const [drawerData, setDrawerData] = useState<CompanyReportData | null>(null);

  const values: FilterValues = {
    districtId: searchParams.get("districtId") ?? "",
    categoryId: searchParams.get("categoryId") ?? "",
    status: fixedStatus ?? (searchParams.get("status") ?? ""),
    issueType: searchParams.get("issueType") ?? "",
    developer: searchParams.get("developer") ?? "",
    hideGenericPlatforms: searchParams.get("hideGenericPlatforms") === "true",
    copyrightStatus: searchParams.get("copyrightStatus") ?? "",
    brokenLinksFilter: searchParams.get("brokenLinksFilter") ?? "",
    sortBy: searchParams.get("sortBy") ?? options?.defaultSortBy ?? "name",
    sortOrder:
      (searchParams.get("sortOrder") as "asc" | "desc" | null) ??
      options?.defaultSortOrder ??
      "asc",
    q: searchParams.get("q") ?? "",
  };
  const page = Math.max(1, Number(searchParams.get("page")) || 1);

  const updateFilters = useCallback(
    (next: FilterValues) => {
      const sp = new URLSearchParams();
      if (next.districtId) sp.set("districtId", next.districtId);
      if (next.categoryId) sp.set("categoryId", next.categoryId);
      if (!fixedStatus && next.status) sp.set("status", next.status);
      if (next.issueType) sp.set("issueType", next.issueType);
      if (next.developer) sp.set("developer", next.developer);
      if (next.hideGenericPlatforms) sp.set("hideGenericPlatforms", "true");
      if (next.copyrightStatus) sp.set("copyrightStatus", next.copyrightStatus);
      if (next.brokenLinksFilter) sp.set("brokenLinksFilter", next.brokenLinksFilter);
      if (next.sortBy && next.sortBy !== (options?.defaultSortBy ?? "name")) {
        sp.set("sortBy", next.sortBy);
      }
      if (next.sortOrder && next.sortOrder !== (options?.defaultSortOrder ?? "asc")) {
        sp.set("sortOrder", next.sortOrder);
      }
      if (next.q) sp.set("q", next.q);
      setSearchParams(sp);
    },
    [fixedStatus, options?.defaultSortBy, options?.defaultSortOrder, setSearchParams]
  );

  const resetFilters = useCallback(() => {
    setSearchParams(new URLSearchParams());
  }, [setSearchParams]);

  const setPage = useCallback(
    (nextPage: number) => {
      const sp = new URLSearchParams(searchParams);
      if (nextPage > 1) {
        sp.set("page", String(nextPage));
      } else {
        sp.delete("page");
      }
      setSearchParams(sp);
    },
    [searchParams, setSearchParams]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchFilters(controller.signal)
      .then(setFiltersData)
      .catch(() => {
        // Handled by main data error state if API is unreachable
      });
    return () => controller.abort();
  }, []);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      setError(null);
      const queryParams = {
        districtId: values.districtId || undefined,
        categoryId: values.categoryId || undefined,
        status: values.status || undefined,
        issueType: values.issueType || undefined,
        developer: values.developer || undefined,
        hideGenericPlatforms: values.hideGenericPlatforms || undefined,
        hasWebsite: options?.hasWebsiteOnly ? true : undefined,
        copyrightStatus: values.copyrightStatus || undefined,
        brokenLinksFilter: values.brokenLinksFilter || undefined,
        q: values.q || undefined,
        page,
        limit: 25,
        sortBy: values.sortBy || undefined,
        sortOrder: values.sortOrder || undefined,
      };

      try {
        const [summaryRes, companiesRes, workerStatusRes] = await Promise.all([
          fetchCompanySummary({
            ...queryParams,
            status: undefined,
            copyrightStatus: undefined,
            brokenLinksFilter: undefined,
            hasWebsite: undefined,
          }),
          fetchCompanies(queryParams),
          fetchWorkerStatus().catch(() => null),
        ]);
        setSummary(summaryRes);
        setItems(companiesRes.data);
        setMeta(companiesRes.meta);
        if (workerStatusRes) {
          setWorkerRunning(workerStatusRes.isRunning);
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Could not load companies. Please try again.";
        setError(message);
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [
      values.districtId,
      values.categoryId,
      values.status,
      values.issueType,
      values.developer,
      values.hideGenericPlatforms,
      values.copyrightStatus,
      values.brokenLinksFilter,
      values.sortBy,
      values.sortOrder,
      values.q,
      options?.hasWebsiteOnly,
      page,
    ]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const pendingOrCheckingCount = summary?.websiteStats?.pendingOrChecking ?? 0;

  useEffect(() => {
    if (!workerRunning || pendingOrCheckingCount <= 0) return;
    const timer = setInterval(() => {
      void loadData(true);
    }, 2500);
    return () => clearInterval(timer);
  }, [workerRunning, pendingOrCheckingCount, loadData]);

  const openReport = useCallback(async (company: CompanyItem) => {
    setDrawerOpen(true);
    setDrawerLoading(true);
    setDrawerError(null);
    setDrawerData(null);
    try {
      const report = await fetchCompanyReport(company.id);
      setDrawerData(report);
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : "Could not load audit report.");
    } finally {
      setDrawerLoading(false);
    }
  }, []);

  const closeReport = useCallback(() => {
    setDrawerOpen(false);
  }, []);

  const runSearchAudit = useCallback(
    async (query: string) => {
      setSearching(true);
      setWorkerError(null);
      try {
        const res = await triggerSearchAudit(query, 2);
        const refreshedFilters = await fetchFilters().catch(() => null);
        if (refreshedFilters) {
          setFiltersData(refreshedFilters);
        }
        const sp = new URLSearchParams();
        if (res.districtId) sp.set("districtId", res.districtId);
        if (res.categoryId) sp.set("categoryId", res.categoryId);
        setSearchParams(sp);
        await loadData(false);
      } catch (err) {
        setWorkerError(
          err instanceof Error
            ? err.message
            : "Could not start website discovery. Make sure the worker server is running."
        );
      } finally {
        setSearching(false);
      }
    },
    [loadData, setSearchParams]
  );

  const runStartAudits = useCallback(async () => {
    setStarting(true);
    setWorkerError(null);
    try {
      const res = await triggerStartAudits({
        districtId: values.districtId || undefined,
        categoryId: values.categoryId || undefined,
      });
      setWorkerRunning(res.started);
      await loadData(false);
    } catch (err) {
      setWorkerError(
        err instanceof Error
          ? err.message
          : "Could not start audits. Make sure the worker server is running."
      );
    } finally {
      setStarting(false);
    }
  }, [loadData, values.categoryId, values.districtId]);

  const runStopAudits = useCallback(async () => {
    setStopping(true);
    setWorkerError(null);
    try {
      await triggerStopAudits();
      setWorkerRunning(false);
      await loadData(false);
    } catch (err) {
      setWorkerError(
        err instanceof Error
          ? err.message
          : "Could not stop audits. Make sure the worker server is running."
      );
    } finally {
      setStopping(false);
    }
  }, [loadData]);

  const triggerExportXlsx = useCallback(() => {
    setExporting(true);
    const url = getXlsxExportUrl({
      districtId: values.districtId || undefined,
      categoryId: values.categoryId || undefined,
      status: values.status || undefined,
      issueType: values.issueType || undefined,
      developer: values.developer || undefined,
      hideGenericPlatforms: values.hideGenericPlatforms || undefined,
      hasWebsite: options?.hasWebsiteOnly ? true : undefined,
      copyrightStatus: values.copyrightStatus || undefined,
      brokenLinksFilter: values.brokenLinksFilter || undefined,
      q: values.q || undefined,
    });
    window.location.assign(url);
    setTimeout(() => setExporting(false), 1200);
  }, [
    values.districtId,
    values.categoryId,
    values.status,
    values.issueType,
    values.developer,
    values.hideGenericPlatforms,
    values.copyrightStatus,
    values.brokenLinksFilter,
    values.q,
    options?.hasWebsiteOnly,
  ]);

  const triggerExportCsv = useCallback(() => {
    setExporting(true);
    const url = getCsvExportUrl({
      districtId: values.districtId || undefined,
      categoryId: values.categoryId || undefined,
      status: values.status || undefined,
      issueType: values.issueType || undefined,
      developer: values.developer || undefined,
      hideGenericPlatforms: values.hideGenericPlatforms || undefined,
      hasWebsite: options?.hasWebsiteOnly ? true : undefined,
      copyrightStatus: values.copyrightStatus || undefined,
      brokenLinksFilter: values.brokenLinksFilter || undefined,
      q: values.q || undefined,
    });
    window.location.assign(url);
    setTimeout(() => setExporting(false), 1200);
  }, [
    values.districtId,
    values.categoryId,
    values.status,
    values.issueType,
    values.developer,
    values.hideGenericPlatforms,
    values.copyrightStatus,
    values.brokenLinksFilter,
    values.q,
    options?.hasWebsiteOnly,
  ]);

  const hasActiveFilters =
    Boolean(values.districtId) ||
    Boolean(values.categoryId) ||
    (!fixedStatus && Boolean(values.status)) ||
    Boolean(values.issueType) ||
    Boolean(values.developer) ||
    Boolean(values.hideGenericPlatforms) ||
    Boolean(values.copyrightStatus) ||
    Boolean(values.brokenLinksFilter) ||
    Boolean(values.q);

  return {
    filtersData,
    summary,
    items,
    meta,
    loading,
    error,
    values,
    hasActiveFilters,
    exporting,
    searching,
    starting,
    stopping,
    workerRunning,
    workerError,
    drawerOpen,
    drawerLoading,
    drawerError,
    drawerData,
    updateFilters,
    resetFilters,
    setPage,
    reload: loadData,
    openReport,
    closeReport,
    triggerExportCsv,
    triggerExportXlsx,
    runSearchAudit,
    runStartAudits,
    runStopAudits,
  };
}
