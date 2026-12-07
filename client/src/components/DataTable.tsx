import { ExternalLink } from "lucide-react";
import type { CompanyItem, PaginationMeta } from "../api/client";
import { formatAuditedDate } from "../utils/formatDate";
import { StatusBadge } from "./StatusBadge";

interface DataTableProps {
  items: CompanyItem[];
  meta: PaginationMeta | null;
  loading: boolean;
  error: string | null;
  hasActiveFilters: boolean;
  emptyMessage?: string;
  showContactColumns?: boolean;
  onRetry: () => void;
  onResetFilters?: () => void;
  onPageChange: (page: number) => void;
  onSelectCompany?: (company: CompanyItem) => void;
}

function isAuditedStatus(status: CompanyItem["status"]): boolean {
  return status === "healthy" || status === "has_issues" || status === "critical";
}

export function DataTable({
  items,
  meta,
  loading,
  error,
  hasActiveFilters,
  emptyMessage,
  showContactColumns = false,
  onRetry,
  onResetFilters,
  onPageChange,
  onSelectCompany,
}: DataTableProps) {
  if (error) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-md rounded-card border border-status-critical-text/30 bg-status-critical-bg px-lg py-md text-sm text-status-critical-text"
      >
        <span>{error}</span>
        <button
          type="button"
          onClick={onRetry}
          className="rounded-control border border-status-critical-text/40 bg-surface px-md py-1.5 text-xs font-semibold text-status-critical-text hover:bg-canvas"
        >
          Retry
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="overflow-hidden rounded-card border border-border-default bg-surface">
        <div className="divide-y divide-border-default">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between gap-lg px-lg py-4">
              <div className="h-4 w-48 animate-pulse rounded bg-surface-subtle" />
              <div className="h-4 w-28 animate-pulse rounded bg-surface-subtle" />
              <div className="h-5 w-24 animate-pulse rounded-full bg-surface-subtle" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="rounded-card border border-border-default bg-surface p-2xl text-center">
        <p className="text-sm text-text-secondary">
          {hasActiveFilters
            ? "No companies match your selected filters. Try clearing one or more filters."
            : (emptyMessage ?? "No companies discovered yet. Check back once data collection runs have completed.")}
        </p>
        {hasActiveFilters && onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-lg inline-flex h-[38px] items-center rounded-control border border-border-strong bg-surface px-lg text-sm font-medium text-text-primary hover:bg-canvas"
          >
            Reset Filters
          </button>
        )}
      </div>
    );
  }

  const startIndex = meta ? (meta.page - 1) * meta.limit + 1 : 1;
  const endIndex = meta ? Math.min(meta.page * meta.limit, meta.total) : items.length;

  return (
    <div className="space-y-md">
      {/* Desktop Table */}
      <div className="hidden overflow-x-auto rounded-card border border-border-default bg-surface md:block">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-border-default bg-surface-subtle text-xs font-semibold text-text-secondary">
              <th className="px-lg py-md">Company</th>
              <th className="px-lg py-md">Category</th>
              {showContactColumns && <th className="px-lg py-md">Phone</th>}
              {showContactColumns && <th className="px-lg py-md">Developer</th>}
              <th className="px-lg py-md">Website</th>
              <th className="px-lg py-md">Status</th>
              <th className="px-lg py-md">Main issue</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-default text-sm">
            {items.map((company) => {
              const audited = isAuditedStatus(company.status);
              const formattedDate = audited ? formatAuditedDate(company.lastAuditedAt) : null;
              const clickable = audited && Boolean(onSelectCompany);

              return (
                <tr
                  key={company.id}
                  onClick={clickable ? () => onSelectCompany?.(company) : undefined}
                  className={
                    clickable
                      ? "cursor-pointer transition-colors hover:bg-canvas"
                      : "transition-colors"
                  }
                >
                  <td className="px-lg py-3.5 align-top">
                    <div className="font-medium text-text-primary">{company.name}</div>
                    {showContactColumns && company.address && (
                      <div className="mt-0.5 text-xs text-text-muted">{company.address}</div>
                    )}
                  </td>
                  <td className="px-lg py-3.5 align-top text-text-secondary">
                    <div>{company.categoryName}</div>
                    {showContactColumns && (
                      <div className="mt-0.5 text-xs text-text-muted">{company.districtName}</div>
                    )}
                  </td>
                  {showContactColumns && (
                    <td className="px-lg py-3.5 align-top text-text-secondary tabular-nums">
                      {company.phone ?? "—"}
                    </td>
                  )}
                  {showContactColumns && (
                    <td className="px-lg py-3.5 align-top text-text-secondary">
                      {company.developerName ?? "—"}
                    </td>
                  )}
                  <td
                    className="px-lg py-3.5 align-top"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {company.websiteUrl ? (
                      <a
                        href={company.websiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-accent-primary hover:underline"
                      >
                        <span className="max-w-[200px] truncate">{company.websiteUrl}</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      </a>
                    ) : (
                      <span className="text-text-muted">—</span>
                    )}
                  </td>
                  <td className="px-lg py-3.5 align-top">
                    <StatusBadge status={company.status} />
                  </td>
                  <td className="px-lg py-3.5 align-top">
                    <div className="text-text-secondary">{company.mainIssue ?? "—"}</div>
                    {formattedDate && (
                      <div className="mt-0.5 text-xs text-text-muted tabular-nums">
                        Last audited: {formattedDate}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Stacked Cards */}
      <div className="space-y-md md:hidden">
        {items.map((company) => {
          const audited = isAuditedStatus(company.status);
          const formattedDate = audited ? formatAuditedDate(company.lastAuditedAt) : null;
          const clickable = audited && Boolean(onSelectCompany);

          return (
            <div
              key={company.id}
              onClick={clickable ? () => onSelectCompany?.(company) : undefined}
              className={`rounded-card border border-border-default bg-surface p-lg ${
                clickable ? "cursor-pointer hover:bg-canvas" : ""
              }`}
            >
              <div className="flex items-start justify-between gap-sm">
                <div className="font-medium text-text-primary">{company.name}</div>
                <StatusBadge status={company.status} />
              </div>
              <div className="mt-1 text-xs text-text-muted">
                {company.categoryName} · {company.districtName}
              </div>
              <div className="mt-2 text-sm text-text-secondary">{company.mainIssue ?? "—"}</div>
              {formattedDate && (
                <div className="mt-1 text-xs text-text-muted tabular-nums">
                  Last audited: {formattedDate}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Pagination */}
      {meta && meta.total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-md text-xs text-text-secondary tabular-nums">
          <span>
            Showing {startIndex}–{endIndex} of {meta.total.toLocaleString("en-IN")} companies
          </span>
          <div className="flex items-center gap-sm">
            <button
              type="button"
              disabled={meta.page <= 1}
              onClick={() => onPageChange(meta.page - 1)}
              className="rounded-control border border-border-strong bg-surface px-md py-1.5 font-medium text-text-primary hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-50"
            >
              Previous
            </button>
            <span>
              Page {meta.page} of {meta.totalPages}
            </span>
            <button
              type="button"
              disabled={meta.page >= meta.totalPages}
              onClick={() => onPageChange(meta.page + 1)}
              className="rounded-control border border-border-strong bg-surface px-md py-1.5 font-medium text-text-primary hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
