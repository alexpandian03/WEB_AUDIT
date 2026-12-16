import { useEffect, useState } from "react";
import { Download, RotateCcw, Search } from "lucide-react";
import type { FiltersData } from "../api/client";

export interface FilterValues {
  districtId: string;
  categoryId: string;
  status: string;
  issueType: string;
  developer?: string;
  hideGenericPlatforms?: boolean;
  copyrightStatus?: string;
  brokenLinksFilter?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  q: string;
}

interface FilterBarProps {
  filtersData: FiltersData | null;
  values: FilterValues;
  onChange: (next: FilterValues) => void;
  onReset: () => void;
  hideStatus?: boolean;
  hideIssueType?: boolean;
  statusOptionsOverride?: Array<{ key: string; label: string }>;
  onExportCsv?: () => void;
  onExportXlsx?: () => void;
  exporting?: boolean;
}

export function FilterBar({
  filtersData,
  values,
  onChange,
  onReset,
  hideStatus = false,
  hideIssueType = false,
  statusOptionsOverride,
  onExportCsv,
  onExportXlsx,
  exporting = false,
}: FilterBarProps) {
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

  const hasActiveFilters =
    Boolean(values.districtId) ||
    Boolean(values.categoryId) ||
    (!hideStatus && Boolean(values.status)) ||
    (!hideIssueType && Boolean(values.issueType)) ||
    Boolean(values.developer) ||
    Boolean(values.hideGenericPlatforms) ||
    Boolean(values.q);

  const statusOptions = statusOptionsOverride ?? filtersData?.statuses ?? [];

  return (
    <div className="rounded-card border border-border-default bg-surface p-lg">
      <div className="grid grid-cols-1 gap-md sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end lg:gap-lg">
        <label className="flex min-w-[150px] flex-1 flex-col gap-1">
          <span className="text-xs font-semibold text-text-secondary">District</span>
          <select
            aria-label="District"
            value={values.districtId}
            onChange={(e) => onChange({ ...values, districtId: e.target.value })}
            className="h-[38px] rounded-control border border-border-default bg-surface px-md text-sm text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary"
          >
            <option value="">All Districts</option>
            {filtersData?.districts.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex min-w-[160px] flex-1 flex-col gap-1">
          <span className="text-xs font-semibold text-text-secondary">Category</span>
          <select
            aria-label="Category"
            value={values.categoryId}
            onChange={(e) => onChange({ ...values, categoryId: e.target.value })}
            className="h-[38px] rounded-control border border-border-default bg-surface px-md text-sm text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary"
          >
            <option value="">All Categories</option>
            {filtersData?.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>

        {!hideStatus && (
          <label className="flex min-w-[150px] flex-1 flex-col gap-1">
            <span className="text-xs font-semibold text-text-secondary">Status</span>
            <select
              aria-label="Status"
              value={values.status}
              onChange={(e) => onChange({ ...values, status: e.target.value })}
              className="h-[38px] rounded-control border border-border-default bg-surface px-md text-sm text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary"
            >
              <option value="">All</option>
              {statusOptions.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        )}

        {!hideIssueType && (
          <label className="flex min-w-[170px] flex-1 flex-col gap-1">
            <span className="text-xs font-semibold text-text-secondary">Issue</span>
            <select
              aria-label="Issue Type"
              value={values.issueType}
              onChange={(e) => onChange({ ...values, issueType: e.target.value })}
              className="h-[38px] rounded-control border border-border-default bg-surface px-md text-sm text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary"
            >
              <option value="">All Issues</option>
              {filtersData?.issueTypes.map((issue) => (
                <option key={issue.key} value={issue.key}>
                  {issue.label}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="flex min-w-[200px] flex-[1.4] flex-col gap-1">
          <span className="text-xs font-semibold text-text-secondary">Search</span>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search company name"
              placeholder="Search company name..."
              maxLength={100}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="h-[38px] w-full rounded-control border border-border-default bg-surface pl-9 pr-md text-sm text-text-primary placeholder:text-text-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary"
            />
          </div>
        </label>

        {!hideIssueType && (
          <>
            <label className="flex min-w-[160px] flex-1 flex-col gap-1">
              <span className="text-xs font-semibold text-text-secondary">Developer</span>
              <select
                aria-label="Developer"
                value={
                  (filtersData?.developers ?? []).includes(values.developer ?? "")
                    ? (values.developer ?? "")
                    : ""
                }
                onChange={(e) => {
                  setDeveloperInput(e.target.value);
                  onChange({ ...values, developer: e.target.value });
                }}
                className="h-[38px] rounded-control border border-border-default bg-surface px-md text-sm text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary"
              >
                <option value="">All Developers</option>
                {(filtersData?.developers ?? []).map((dev) => (
                  <option key={dev} value={dev}>
                    {dev}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex min-w-[200px] flex-[1.2] flex-col gap-1">
              <span className="text-xs font-semibold text-text-secondary">Developer Search</span>
              <input
                type="search"
                aria-label="Filter by agency or developer name"
                placeholder="Filter by agency or developer name"
                maxLength={100}
                value={developerInput}
                onChange={(e) => setDeveloperInput(e.target.value)}
                className="h-[38px] w-full rounded-control border border-border-default bg-surface px-md text-sm text-text-primary placeholder:text-text-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary"
              />
            </label>

            <label className="flex h-[38px] cursor-pointer items-center gap-2 rounded-control border border-border-default bg-canvas px-md text-sm text-text-primary">
              <input
                type="checkbox"
                aria-label="Hide generic platforms"
                checked={Boolean(values.hideGenericPlatforms)}
                onChange={(e) =>
                  onChange({ ...values, hideGenericPlatforms: e.target.checked })
                }
                className="h-4 w-4 rounded border-border-strong text-accent-primary focus:ring-accent-primary"
              />
              <span className="whitespace-nowrap text-xs font-medium">Hide generic platforms</span>
            </label>
          </>
        )}

        <div className="flex items-center gap-sm sm:col-span-2 lg:col-span-1">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex h-[38px] items-center gap-1.5 rounded-control border border-border-strong bg-surface px-md text-sm font-medium text-text-primary transition-colors hover:bg-canvas focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Filters</span>
            </button>
          )}
          {onExportXlsx && (
            <button
              type="button"
              disabled={exporting}
              onClick={onExportXlsx}
              className="inline-flex h-[38px] items-center gap-2 rounded-control bg-accent-primary px-lg text-sm font-medium text-on-dark transition-colors hover:bg-accent-primary-hover disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>{exporting ? "Preparing export..." : "Export Excel"}</span>
            </button>
          )}
          {onExportCsv && (
            <button
              type="button"
              disabled={exporting}
              onClick={onExportCsv}
              className="inline-flex h-[38px] items-center gap-2 rounded-control border border-border-strong bg-surface px-md text-sm font-medium text-text-primary transition-colors hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
