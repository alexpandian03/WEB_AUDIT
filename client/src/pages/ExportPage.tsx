import { useEffect, useState } from "react";
import { MAX_EXPORT_ROWS } from "@web-audit/shared";
import { Download } from "lucide-react";
import {
  fetchCompanySummary,
  fetchFilters,
  getCsvExportUrl,
  getXlsxExportUrl,
  type FiltersData,
} from "../api/client";

export function ExportPage() {
  const [filtersData, setFiltersData] = useState<FiltersData | null>(null);
  const [districtId, setDistrictId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [status, setStatus] = useState("");
  const [issueType, setIssueType] = useState("");
  const [developer, setDeveloper] = useState("");
  const [hideGenericPlatforms, setHideGenericPlatforms] = useState(false);
  const [matchingCount, setMatchingCount] = useState<number | null>(null);
  const [loadingCount, setLoadingCount] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchFilters()
      .then(setFiltersData)
      .catch(() => setError("Could not load filter options."));
  }, []);

  useEffect(() => {
    setLoadingCount(true);
    setError(null);
    fetchCompanySummary({
      districtId: districtId || undefined,
      categoryId: categoryId || undefined,
      status: status || undefined,
      issueType: issueType || undefined,
      developer: developer || undefined,
      hideGenericPlatforms: hideGenericPlatforms || undefined,
    })
      .then((res) => setMatchingCount(res.companiesFound))
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Could not load matching count.")
      )
      .finally(() => setLoadingCount(false));
  }, [districtId, categoryId, status, issueType, developer, hideGenericPlatforms]);

  const handleDownloadXlsx = () => {
    setExporting(true);
    const url = getXlsxExportUrl({
      districtId: districtId || undefined,
      categoryId: categoryId || undefined,
      status: status || undefined,
      issueType: issueType || undefined,
      developer: developer || undefined,
      hideGenericPlatforms: hideGenericPlatforms || undefined,
    });
    window.location.assign(url);
    setTimeout(() => setExporting(false), 1200);
  };

  const handleDownloadCsv = () => {
    setExporting(true);
    const url = getCsvExportUrl({
      districtId: districtId || undefined,
      categoryId: categoryId || undefined,
      status: status || undefined,
      issueType: issueType || undefined,
      developer: developer || undefined,
      hideGenericPlatforms: hideGenericPlatforms || undefined,
    });
    window.location.assign(url);
    setTimeout(() => setExporting(false), 1200);
  };

  return (
    <section className="space-y-xl">
      <header className="space-y-xs">
        <h1 className="text-2xl font-bold leading-8 text-text-primary">Export</h1>
        <p className="text-sm leading-5 text-text-secondary">
          Download a filtered CSV list of discovered companies and plain-English main issues.
        </p>
      </header>

      <div className="max-w-[640px] space-y-xl rounded-card border border-border-default bg-surface p-xl">
        <div className="grid grid-cols-1 gap-lg sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-text-secondary">District</span>
            <select
              aria-label="Export District"
              value={districtId}
              onChange={(e) => setDistrictId(e.target.value)}
              className="h-[38px] rounded-control border border-border-default bg-surface px-md text-sm text-text-primary"
            >
              <option value="">All Districts</option>
              {filtersData?.districts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-text-secondary">Category</span>
            <select
              aria-label="Export Category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="h-[38px] rounded-control border border-border-default bg-surface px-md text-sm text-text-primary"
            >
              <option value="">All Categories</option>
              {filtersData?.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-text-secondary">Status</span>
            <select
              aria-label="Export Status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="h-[38px] rounded-control border border-border-default bg-surface px-md text-sm text-text-primary"
            >
              <option value="">All</option>
              {filtersData?.statuses.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-text-secondary">Issue Type</span>
            <select
              aria-label="Export Issue Type"
              value={issueType}
              onChange={(e) => setIssueType(e.target.value)}
              className="h-[38px] rounded-control border border-border-default bg-surface px-md text-sm text-text-primary"
            >
              <option value="">All Issues</option>
              {filtersData?.issueTypes.map((issue) => (
                <option key={issue.key} value={issue.key}>
                  {issue.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-text-secondary">Developer</span>
            <input
              type="search"
              aria-label="Export Developer"
              placeholder="Filter by agency or developer name"
              maxLength={100}
              value={developer}
              onChange={(e) => setDeveloper(e.target.value)}
              className="h-[38px] rounded-control border border-border-default bg-surface px-md text-sm text-text-primary placeholder:text-text-muted"
            />
          </label>

          <label className="flex h-[38px] cursor-pointer items-center gap-2 self-end rounded-control border border-border-default bg-canvas px-md text-sm text-text-primary">
            <input
              type="checkbox"
              checked={hideGenericPlatforms}
              onChange={(e) => setHideGenericPlatforms(e.target.checked)}
              className="h-4 w-4 rounded border-border-strong text-accent-primary"
            />
            <span className="text-xs font-medium">Hide generic platforms</span>
          </label>
        </div>

        {error && (
          <div className="rounded-control border border-status-critical-text/30 bg-status-critical-bg p-md text-sm text-status-critical-text">
            {error}
          </div>
        )}

        <div className="rounded-control border border-border-default bg-canvas p-lg text-sm">
          <div className="font-medium text-text-primary tabular-nums">
            {loadingCount
              ? "Counting matching companies..."
              : `${(matchingCount ?? 0).toLocaleString("en-IN")} companies match your selection`}
          </div>
          <p className="mt-1 text-xs text-text-muted">
            Exports are capped at {MAX_EXPORT_ROWS.toLocaleString("en-IN")} rows per download due to
            serverless timeout limits. Narrow filters if your selection exceeds this cap.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-md">
          <button
            type="button"
            disabled={exporting || loadingCount || matchingCount === 0}
            onClick={handleDownloadXlsx}
            className="inline-flex h-[38px] items-center gap-2 rounded-control bg-accent-primary px-lg text-sm font-medium text-on-dark transition-colors hover:bg-accent-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{exporting ? "Preparing export..." : "Download Excel (.xlsx)"}</span>
          </button>
          <button
            type="button"
            disabled={exporting || loadingCount || matchingCount === 0}
            onClick={handleDownloadCsv}
            className="inline-flex h-[38px] items-center gap-2 rounded-control border border-border-strong bg-surface px-lg text-sm font-medium text-text-primary transition-colors hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Download CSV</span>
          </button>
        </div>
      </div>
    </section>
  );
}
