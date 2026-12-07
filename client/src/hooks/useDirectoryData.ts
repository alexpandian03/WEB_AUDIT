import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  fetchCompanies,
  fetchCompanyReport,
  fetchCompanySummary,
  fetchFilters,
  getCsvExportUrl,
  type CompanyItem,
  type CompanyReportData,
  type CompanySummary,
  type FiltersData,
  type PaginationMeta,
} from "../api/client";
import type { FilterValues } from "../components/FilterBar";

export function useDirectoryData(fixedStatus?: string) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [filtersData, setFiltersData] = useState<FiltersData | null>(null);
  const [summary, setSummary] = useState<CompanySummary | null>(null);
  const [items, setItems] = useState<CompanyItem[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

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
      if (next.q) sp.set("q", next.q);
      setSearchParams(sp);
    },
    [fixedStatus, setSearchParams]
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

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const queryParams = {
      districtId: values.districtId || undefined,
      categoryId: values.categoryId || undefined,
      status: values.status || undefined,
      issueType: values.issueType || undefined,
      developer: values.developer || undefined,
      hideGenericPlatforms: values.hideGenericPlatforms || undefined,
      q: values.q || undefined,
      page,
      limit: 25,
    };

    try {
      const [summaryRes, companiesRes] = await Promise.all([
        fetchCompanySummary(queryParams),
        fetchCompanies(queryParams),
      ]);
      setSummary(summaryRes);
      setItems(companiesRes.data);
      setMeta(companiesRes.meta);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not load companies. Please try again.";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [
    values.districtId,
    values.categoryId,
    values.status,
    values.issueType,
    values.developer,
    values.hideGenericPlatforms,
    values.q,
    page,
  ]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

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

  const triggerExportCsv = useCallback(() => {
    setExporting(true);
    const url = getCsvExportUrl({
      districtId: values.districtId || undefined,
      categoryId: values.categoryId || undefined,
      status: values.status || undefined,
      issueType: values.issueType || undefined,
      developer: values.developer || undefined,
      hideGenericPlatforms: values.hideGenericPlatforms || undefined,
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
    values.q,
  ]);

  const hasActiveFilters =
    Boolean(values.districtId) ||
    Boolean(values.categoryId) ||
    (!fixedStatus && Boolean(values.status)) ||
    Boolean(values.issueType) ||
    Boolean(values.developer) ||
    Boolean(values.hideGenericPlatforms) ||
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
  };
}
