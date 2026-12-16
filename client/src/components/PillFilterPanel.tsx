import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Download, Filter, RotateCcw, Search } from "lucide-react";
import type { FiltersData, WebsiteStats } from "../api/client";
import type { FilterValues } from "./FilterBar";

interface PillFilterPanelProps {
  filtersData: FiltersData | null;
  values: FilterValues;
  totalMatching: number;
  websiteStats?: WebsiteStats;
  onChange: (next: FilterValues) => void;
  onReset: () => void;
  onExportCsv?: () => void;
  onExportXlsx?: () => void;
  exporting?: boolean;
}

interface PillOption {
  key: string;
  label: string;
  count?: number;
}

export function PillFilterPanel({
  filtersData,
  values,
  totalMatching,
  websiteStats,
  onChange,
  onReset,
  onExportCsv,
  onExportXlsx,
  exporting = false,
}: PillFilterPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const [searchInput, setSearchInput] = useState(values.q);
  const [developerInput, setDeveloperInput] = useState(values.developer ?? "");

  useEffect(() => {
    setSearchInput(values.q);
  }, [values.q]);

  useEffect(() => {
    setDeveloperInput(values.developer ?? "");
  }, [values.developer]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput !== values.q) {
        onChange({ ...values, q: searchInput });
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, values, onChange]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (developerInput !== (values.developer ?? "")) {
        onChange({ ...values, developer: developerInput });
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [developerInput, values, onChange]);

  const totalWebsites = websiteStats?.totalWebsites ?? totalMatching;

  const copyrightPills: PillOption[] = [
    { key: "", label: "All", count: totalWebsites },
    { key: "current", label: "Current", count: websiteStats?.copyrightCurrent ?? 0 },
    { key: "outdated", label: "Outdated", count: websiteStats?.copyrightOutdated ?? 0 },
    { key: "no_year", label: "No Year", count: websiteStats?.copyrightNoYear ?? 0 },
    { key: "missing", label: "Missing", count: websiteStats?.copyrightMissing ?? 0 },
    { key: "unknown", label: "Couldn't Check", count: websiteStats?.copyrightUnknown ?? 0 },
  ];

  const brokenLinkPills: PillOption[] = [
    { key: "", label: "All", count: totalWebsites },
    { key: "has_broken", label: "Has broken", count: websiteStats?.brokenLinks ?? 0 },
    { key: "none_found", label: "None found", count: websiteStats?.noneFound ?? 0 },
    { key: "has_ssl_issues", label: "Has SSL issues", count: websiteStats?.sslIssues ?? 0 },
  ];

  const sortValue =
    values.sortBy === "brokenLinksCount"
      ? "most_broken"
      : values.sortBy === "lastAuditedAt"
        ? "last_audited"
        : "name";

  const handleSortChange = (nextSort: string) => {
    if (nextSort === "most_broken") {
      onChange({ ...values, sortBy: "brokenLinksCount", sortOrder: "desc" });
    } else if (nextSort === "last_audited") {
      onChange({ ...values, sortBy: "lastAuditedAt", sortOrder: "desc" });
    } else {
      onChange({ ...values, sortBy: "name", sortOrder: "asc" });
    }
  };

  const hasActiveFilters =
    Boolean(values.districtId) ||
    Boolean(values.categoryId) ||
    Boolean(values.copyrightStatus) ||
    Boolean(values.brokenLinksFilter) ||
    Boolean(values.developer) ||
    Boolean(values.hideGenericPlatforms) ||
    Boolean(values.q);

  return (
    <div className="space-y-md">
      {/* Results Bar */}
      <div className="flex flex-wrap items-center justify-between gap-md">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 text-base font-bold text-text-primary">
            <span>Results</span>
            <span className="rounded-full bg-surface-subtle px-2.5 py-0.5 text-xs font-semibold text-text-secondary tabular-nums">
              {totalMatching} of {totalWebsites}
            </span>
          </div>

          <span className="rounded-full border border-border-default bg-surface px-3 py-1 text-xs font-medium text-text-secondary">
            Broken Links{" "}
            <strong className="ml-1 text-text-primary">{websiteStats?.brokenLinks ?? 0}</strong>
          </span>
          <span className="rounded-full border border-border-default bg-surface px-3 py-1 text-xs font-medium text-text-secondary">
            Outdated{" "}
            <strong className="ml-1 text-text-primary">
              {websiteStats?.copyrightOutdated ?? 0}
            </strong>
          </span>
          <span className="rounded-full border border-border-default bg-surface px-3 py-1 text-xs font-medium text-text-secondary">
            SSL Issues{" "}
            <strong className="ml-1 text-text-primary">{websiteStats?.sslIssues ?? 0}</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
            />
            <input
              type="search"
              aria-label="Search results"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search results..."
              maxLength={100}
              className="h-9 w-44 rounded-full border border-border-default bg-surface pl-8 pr-3 text-xs text-text-primary placeholder:text-text-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary sm:w-52"
            />
          </div>

          <select
            aria-label="Sort results"
            value={sortValue}
            onChange={(e) => handleSortChange(e.target.value)}
            className="h-9 rounded-full border border-border-default bg-surface px-3 text-xs font-medium text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary"
          >
            <option value="most_broken">Most broken links</option>
            <option value="name">Name A–Z</option>
            <option value="last_audited">Last audited</option>
          </select>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border-default bg-surface px-3.5 text-xs font-medium text-text-primary hover:bg-canvas"
          >
            <Filter className="h-3.5 w-3.5" />
            <span>Filters</span>
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          {onExportXlsx && (
            <button
              type="button"
              onClick={onExportXlsx}
              disabled={exporting}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-accent-primary px-4 text-xs font-semibold text-white transition-colors hover:bg-accent-primary/90 disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{exporting ? "Exporting..." : "Export Excel"}</span>
            </button>
          )}

          {onExportCsv && (
            <button
              type="button"
              onClick={onExportCsv}
              disabled={exporting}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border-default bg-surface px-3.5 text-xs font-medium text-text-primary transition-colors hover:bg-canvas disabled:opacity-60"
            >
              <span>CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* Collapsible 3-column Pill Filter Panel */}
      {expanded && (
        <div className="rounded-card border border-border-default bg-surface p-lg shadow-sm">
          <div className="grid grid-cols-1 gap-lg lg:grid-cols-3 lg:divide-x lg:divide-border-default">
            {/* Column 1: Copyright Status */}
            <div className="space-y-2.5 lg:pr-lg">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                Copyright Status
              </div>
              <div className="flex flex-wrap gap-2">
                {copyrightPills.map((pill) => {
                  const active = (values.copyrightStatus ?? "") === pill.key;
                  return (
                    <button
                      key={pill.key || "all"}
                      type="button"
                      onClick={() => onChange({ ...values, copyrightStatus: pill.key })}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? "border-accent-primary bg-accent-primary text-white"
                          : "border-border-default bg-surface text-text-secondary hover:bg-canvas hover:text-text-primary"
                      }`}
                    >
                      <span>{pill.label}</span>
                      {pill.count !== undefined && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                            active
                              ? "bg-white/20 text-white"
                              : "bg-surface-subtle text-text-muted"
                          }`}
                        >
                          {pill.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Column 2: Broken Links & SSL */}
            <div className="space-y-2.5 lg:px-lg">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                Broken Links &amp; SSL
              </div>
              <div className="flex flex-wrap gap-2">
                {brokenLinkPills.map((pill) => {
                  const active = (values.brokenLinksFilter ?? "") === pill.key;
                  return (
                    <button
                      key={pill.key || "all"}
                      type="button"
                      onClick={() => onChange({ ...values, brokenLinksFilter: pill.key })}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? "border-accent-primary bg-accent-primary text-white"
                          : "border-border-default bg-surface text-text-secondary hover:bg-canvas hover:text-text-primary"
                      }`}
                    >
                      <span>{pill.label}</span>
                      {pill.count !== undefined && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                            active
                              ? "bg-white/20 text-white"
                              : "bg-surface-subtle text-text-muted"
                          }`}
                        >
                          {pill.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Column 3: Developer Attribution */}
            <div className="space-y-2.5 lg:pl-lg">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                Developer Attribution
              </div>
              <div className="space-y-2">
                <select
                  aria-label="Developer"
                  value={values.developer ?? ""}
                  onChange={(e) => onChange({ ...values, developer: e.target.value })}
                  className="h-9 w-full rounded-control border border-border-default bg-surface px-3 text-xs text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary"
                >
                  <option value="">All developers</option>
                  {(filtersData?.developers ?? []).map((dev) => (
                    <option key={dev} value={dev}>
                      {dev}
                    </option>
                  ))}
                </select>
                <input
                  type="search"
                  aria-label="Developer Search"
                  value={developerInput}
                  onChange={(e) => setDeveloperInput(e.target.value)}
                  placeholder="Filter by agency or developer name..."
                  maxLength={100}
                  className="h-9 w-full rounded-control border border-border-default bg-surface px-3 text-xs text-text-primary placeholder:text-text-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary"
                />
                <label className="flex cursor-pointer items-center justify-between pt-1 text-xs text-text-secondary">
                  <span>Hide generic platforms (WordPress, Shopify)</span>
                  <input
                    type="checkbox"
                    aria-label="Hide generic platforms"
                    checked={Boolean(values.hideGenericPlatforms)}
                    onChange={(e) =>
                      onChange({ ...values, hideGenericPlatforms: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-border-strong text-accent-primary focus:ring-accent-primary"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* District / Category & Reset row */}
          <div className="mt-md flex flex-wrap items-center justify-between gap-md border-t border-border-default pt-md">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="District"
                value={values.districtId}
                onChange={(e) => onChange({ ...values, districtId: e.target.value })}
                className="h-8 rounded-control border border-border-default bg-canvas px-2.5 text-xs text-text-primary"
              >
                <option value="">All Districts</option>
                {filtersData?.districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Category"
                value={values.categoryId}
                onChange={(e) => onChange({ ...values, categoryId: e.target.value })}
                className="h-8 rounded-control border border-border-default bg-canvas px-2.5 text-xs text-text-primary"
              >
                <option value="">All Categories</option>
                {filtersData?.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={onReset}
                className="inline-flex h-8 items-center gap-1.5 rounded-control border border-border-strong bg-surface px-3 text-xs font-medium text-text-primary hover:bg-canvas"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Filters</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
