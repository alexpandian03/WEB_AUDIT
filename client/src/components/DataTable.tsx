import { ArrowRight, Clock, ExternalLink, FileText, Loader2 } from "lucide-react";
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
  variant?: "default" | "website_audit" | "no_website";
  onRetry: () => void;
  onResetFilters?: () => void;
  onPageChange: (page: number) => void;
  onSelectCompany?: (company: CompanyItem) => void;
}

function isAuditedStatus(status: CompanyItem["status"]): boolean {
  return status === "healthy" || status === "has_issues" || status === "critical";
}

function formatDisplayUrl(url: string): string {
  return url.replace(/^https?:\/\//i, "");
}

function renderCopyrightCell(company: CompanyItem) {
  if (company.status === "pending_audit") {
    return <span className="text-xs text-text-muted">In queue</span>;
  }
  if (company.status === "checking") {
    return <span className="text-xs font-medium text-sky-600">Checking...</span>;
  }
  if (company.copyrightStatus === "outdated") {
    return (
      <div className="space-y-1">
        <span className="inline-flex rounded-full border border-pink-200 bg-pink-50 px-2.5 py-0.5 text-xs font-semibold text-pink-600">
          Outdated
        </span>
        {company.copyrightYear && (
          <div className="text-xs text-text-muted tabular-nums">{company.copyrightYear}</div>
        )}
      </div>
    );
  }
  if (company.copyrightStatus === "current") {
    return (
      <div className="space-y-1">
        <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
          Current
        </span>
        {company.copyrightYear && (
          <div className="text-xs text-text-muted tabular-nums">{company.copyrightYear}</div>
        )}
      </div>
    );
  }
  if (company.copyrightStatus === "no_year") {
    return (
      <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
        No year
      </span>
    );
  }
  return (
    <span className="inline-flex rounded-full border border-border-default bg-surface-subtle px-2.5 py-0.5 text-xs font-medium text-text-muted">
      Unknown
    </span>
  );
}

export function DataTable({
  items,
  meta,
  loading,
  error,
  hasActiveFilters,
  emptyMessage,
  showContactColumns = false,
  variant = "default",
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
      <div className="hidden overflow-hidden rounded-card border border-border-default bg-surface xl:block">
        {variant === "website_audit" ? (
          <table className="w-full table-fixed border-collapse text-left">
            <thead>
              <tr className="border-b border-border-default bg-surface-subtle text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                <th className="w-[37%] px-md py-md">Website</th>
                <th className="w-[12%] px-md py-md">Copyright</th>
                <th className="w-[16%] px-md py-md">Developer</th>
                <th className="w-[11%] px-md py-md">Broken Links</th>
                <th className="w-[11%] px-md py-md">Link SSL Issues</th>
                <th className="w-[13%] px-md py-md text-right">Audit Logs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-default text-sm">
              {items.map((company) => {
                const audited = isAuditedStatus(company.status);
                const formattedDate = audited ? formatAuditedDate(company.lastAuditedAt) : null;
                const clickable = (audited || company.status === "audit_failed") && Boolean(onSelectCompany);
                const initial = (company.name.trim()[0] ?? "W").toUpperCase();
                const isNoWebsite = company.status === "no_website" || !company.hasWebsite;
                const isChecking = company.status === "checking";
                const isQueued = company.status === "pending_audit";
                const brokenCount = company.brokenLinksCount ?? 0;
                const checkedCount = company.checkedLinksCount ?? 0;
                const sslIssuesCount = company.linkSslIssuesCount ?? 0;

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
                    <td className="px-lg py-3.5 align-middle">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-bold ${
                            isQueued
                              ? "bg-surface-subtle text-text-muted"
                              : "bg-sky-100 text-sky-700"
                          }`}
                        >
                          {initial}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-text-primary">
                            {company.name}
                          </div>
                          <div
                            className="mt-0.5 flex flex-wrap items-center gap-2 text-xs"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {company.websiteUrl ? (
                              <a
                                href={company.websiteUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-text-muted hover:text-accent-primary hover:underline"
                              >
                                <span className="max-w-[240px] truncate">
                                  {formatDisplayUrl(company.websiteUrl)}
                                </span>
                                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                              </a>
                            ) : (
                              <span className="text-text-muted">No website</span>
                            )}
                            {formattedDate && (
                              <span className="text-[11px] text-text-muted tabular-nums">
                                · Last audited: {formattedDate}
                              </span>
                            )}
                            {audited && company.mainIssue && (
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                  company.status === "critical"
                                    ? "bg-status-critical-bg text-status-critical-text"
                                    : company.status === "has_issues"
                                      ? "bg-status-issues-bg text-status-issues-text"
                                      : "bg-status-healthy-bg text-status-healthy-text"
                                }`}
                              >
                                {company.mainIssue}
                              </span>
                            )}
                          </div>
                          {showContactColumns && (
                            <div className="mt-1 space-y-0.5 text-xs text-text-muted">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span>
                                  {company.categoryName} · {company.districtName}
                                </span>
                                {company.phone && (
                                  <a
                                    href={`tel:${company.phone}`}
                                    onClick={(e) => e.stopPropagation()}
                                    className="font-medium text-accent-primary hover:underline tabular-nums"
                                  >
                                    {company.phone}
                                  </a>
                                )}
                              </div>
                              {company.address && (
                                <div className="truncate">{company.address}</div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="px-lg py-3.5 align-middle">
                      {isNoWebsite ? (
                        <span className="text-xs text-text-muted">—</span>
                      ) : (
                        renderCopyrightCell(company)
                      )}
                    </td>

                    <td className="px-lg py-3.5 align-middle">
                      {isNoWebsite ? (
                        <span className="text-xs text-text-muted">—</span>
                      ) : isQueued ? (
                        <span className="text-xs text-text-muted">In queue</span>
                      ) : isChecking ? (
                        <span className="text-xs font-medium text-sky-600">Checking...</span>
                      ) : company.developerName ? (
                        <div>
                          <div className="font-semibold text-text-primary">
                            {company.developerName}
                          </div>
                          <div className="text-xs text-text-muted">Agency</div>
                        </div>
                      ) : company.platform ? (
                        <div>
                          <div className="font-medium text-text-secondary">{company.platform}</div>
                          <div className="text-xs text-text-muted">Platform</div>
                        </div>
                      ) : (
                        <span className="text-xs italic text-text-muted">None found</span>
                      )}
                    </td>

                    <td className="px-lg py-3.5 align-middle tabular-nums">
                      {isNoWebsite ? (
                        <span className="text-xs text-text-muted">—</span>
                      ) : isQueued ? (
                        <span className="text-xs text-text-muted">Queued</span>
                      ) : isChecking ? (
                        <span className="text-xs font-medium text-sky-600">Scanning...</span>
                      ) : checkedCount > 0 ? (
                        <span className="text-xs text-text-muted">
                          <strong
                            className={`text-sm ${
                              brokenCount > 0 ? "text-pink-600" : "text-text-primary"
                            }`}
                          >
                            {brokenCount}
                          </strong>{" "}
                          / {checkedCount}
                        </span>
                      ) : (
                        <span className="text-xs italic text-text-muted">None found</span>
                      )}
                    </td>

                    <td className="px-lg py-3.5 align-middle">
                      {isNoWebsite || isQueued || isChecking ? (
                        <span className="text-xs text-text-muted">—</span>
                      ) : sslIssuesCount > 0 ? (
                        <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                          {sslIssuesCount} {sslIssuesCount === 1 ? "issue" : "issues"}
                        </span>
                      ) : (
                        <span className="text-xs italic text-text-muted">None found</span>
                      )}
                    </td>

                    <td
                      className="px-lg py-3.5 text-right align-middle"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {isNoWebsite ? (
                        <StatusBadge status="no_website" />
                      ) : isQueued ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-border-default bg-surface-subtle px-3 py-1 text-xs font-medium text-text-muted">
                          <Clock className="h-3.5 w-3.5" />
                          In queue
                        </span>
                      ) : isChecking ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-medium text-sky-700">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Auditing now
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectCompany?.(company)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-100"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>View Logs</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : variant === "no_website" ? (
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-border-default bg-surface-subtle text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                <th className="px-lg py-md">Company</th>
                <th className="px-lg py-md">Category</th>
                <th className="px-lg py-md">Phone</th>
                <th className="px-lg py-md text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-default text-sm">
              {items.map((company) => {
                const initial = (company.name.trim()[0] ?? "C").toUpperCase();
                return (
                  <tr key={company.id} className="transition-colors hover:bg-canvas">
                    <td className="px-lg py-3.5 align-middle">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-sm font-bold text-blue-700">
                          {initial}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-text-primary">{company.name}</div>
                          {company.address && (
                            <div className="mt-0.5 text-xs text-text-muted">{company.address}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-lg py-3.5 align-middle">
                      <div className="font-medium text-text-primary">{company.categoryName}</div>
                      <div className="text-xs text-text-muted">{company.districtName}</div>
                    </td>
                    <td className="px-lg py-3.5 align-middle tabular-nums">
                      {company.phone ? (
                        <a
                          href={`tel:${company.phone}`}
                          className="font-medium text-accent-primary hover:underline"
                        >
                          {company.phone}
                        </a>
                      ) : (
                        <span className="text-xs italic text-text-muted">Not listed</span>
                      )}
                    </td>
                    <td className="px-lg py-3.5 text-right align-middle">
                      <StatusBadge status={company.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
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
        )}
      </div>

      {/* Mobile & Tablet Responsive Cards */}
      <div className="space-y-md xl:hidden">
        {items.map((company) => {
          const audited = isAuditedStatus(company.status);
          const formattedDate = audited ? formatAuditedDate(company.lastAuditedAt) : null;
          const clickable = (audited || company.status === "audit_failed") && Boolean(onSelectCompany);
          const isNoWebsite = company.status === "no_website" || !company.hasWebsite;
          const isChecking = company.status === "checking";
          const isQueued = company.status === "pending_audit";
          const brokenCount = company.brokenLinksCount ?? 0;
          const checkedCount = company.checkedLinksCount ?? 0;
          const sslIssuesCount = company.linkSslIssuesCount ?? 0;

          return (
            <div
              key={company.id}
              onClick={clickable ? () => onSelectCompany?.(company) : undefined}
              className={`rounded-card border border-border-default bg-surface p-lg ${
                clickable ? "cursor-pointer hover:bg-canvas" : ""
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-sm">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-text-primary break-words">{company.name}</div>
                  {company.websiteUrl && (
                    <a
                      href={company.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="mt-0.5 inline-flex max-w-full items-center gap-1 text-xs text-accent-primary hover:underline"
                    >
                      <span className="truncate">{formatDisplayUrl(company.websiteUrl)}</span>
                      <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                    </a>
                  )}
                </div>
                <StatusBadge status={company.status} />
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-text-muted">
                <span>
                  {company.categoryName} · {company.districtName}
                </span>
                {company.phone && (
                  <a
                    href={`tel:${company.phone}`}
                    onClick={(e) => e.stopPropagation()}
                    className="font-medium text-accent-primary hover:underline tabular-nums"
                  >
                    {company.phone}
                  </a>
                )}
              </div>

              {!isNoWebsite && variant === "website_audit" ? (
                <div className="mt-3 grid grid-cols-2 gap-3 border-t border-border-default pt-3 text-xs sm:grid-cols-4">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                      Copyright
                    </div>
                    <div className="mt-1">{renderCopyrightCell(company)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                      Developer
                    </div>
                    <div className="mt-1 text-text-primary">
                      {isQueued
                        ? "In queue"
                        : isChecking
                          ? "Checking..."
                          : company.developerName ?? company.platform ?? "None found"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                      Broken Links
                    </div>
                    <div className="mt-1 tabular-nums">
                      {isQueued
                        ? "Queued"
                        : isChecking
                          ? "Scanning..."
                          : checkedCount > 0
                            ? `${brokenCount} / ${checkedCount}`
                            : "None found"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                      Link SSL
                    </div>
                    <div className="mt-1">
                      {isQueued || isChecking
                        ? "—"
                        : sslIssuesCount > 0
                          ? `${sslIssuesCount} issues`
                          : "None found"}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-2 text-sm text-text-secondary">{company.mainIssue ?? "—"}</div>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                {formattedDate ? (
                  <div className="text-xs text-text-muted tabular-nums">
                    Last audited: {formattedDate}
                  </div>
                ) : (
                  <span />
                )}
                {!isNoWebsite && !isQueued && !isChecking && onSelectCompany && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectCompany(company);
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-100"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>View Logs</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                )}
              </div>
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
