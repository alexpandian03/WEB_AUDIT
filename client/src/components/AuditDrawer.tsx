import { useEffect } from "react";
import { ExternalLink, X } from "lucide-react";
import type { CompanyReportData } from "../api/client";
import { formatAuditedDate } from "../utils/formatDate";
import { StatusBadge } from "./StatusBadge";

interface AuditDrawerProps {
  open: boolean;
  loading: boolean;
  error: string | null;
  data: CompanyReportData | null;
  onClose: () => void;
}

const CHECK_BADGE_MAP: Record<string, { label: string; classes: string }> = {
  pass: { label: "Pass", classes: "bg-status-healthy-bg text-status-healthy-text" },
  fail: { label: "Fail", classes: "bg-status-critical-bg text-status-critical-text" },
  warning: { label: "Warning", classes: "bg-status-issues-bg text-status-issues-text" },
  not_found: { label: "Not found", classes: "bg-status-pending-bg text-status-pending-text" },
};

function CheckPill({ status }: { status: string }) {
  const cfg = CHECK_BADGE_MAP[status] ?? CHECK_BADGE_MAP.not_found!;
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${cfg.classes}`}>
      {cfg.label}
    </span>
  );
}

export function AuditDrawer({ open, loading, error, data, onClose }: AuditDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const formattedDate = data ? formatAuditedDate(data.company.lastAuditedAt) : null;
  const checks = data?.report.checks;

  const checkRows = checks
    ? [
        {
          title: "Malware & Unsafe Links",
          status: checks.malware.status,
          explanation: checks.malware.explanation,
          metric: checks.malware.threatTypes.length > 0
            ? `Threats: ${checks.malware.threatTypes.join(", ")}`
            : null,
        },
        {
          title: "Error Pages & Reachability",
          status: checks.reachability.status,
          explanation: checks.reachability.explanation,
          metric: checks.reachability.httpCode ? `HTTP ${checks.reachability.httpCode}` : null,
        },
        {
          title: "Incomplete Loading",
          status: checks.incompleteLoading.status,
          explanation: checks.incompleteLoading.explanation,
          metric: `Failed assets: ${checks.incompleteLoading.failedAssetsCount}, Console errors: ${checks.incompleteLoading.consoleErrorsCount}`,
        },
        {
          title: "Slow Loading",
          status: checks.slowLoading.status,
          explanation: checks.slowLoading.explanation,
          metric: [
            checks.slowLoading.totalLoadTimeMs !== null
              ? `Load time: ${(checks.slowLoading.totalLoadTimeMs / 1000).toFixed(1)}s`
              : null,
            checks.slowLoading.lighthouseScore !== null
              ? `Lighthouse: ${checks.slowLoading.lighthouseScore}/100`
              : null,
          ]
            .filter(Boolean)
            .join(" · ") || null,
        },
        {
          title: "Broken Links (Home Page)",
          status: checks.brokenLinks.status,
          explanation: checks.brokenLinks.explanation,
          metric: `Checked ${checks.brokenLinks.checkedCount}, Broken ${checks.brokenLinks.brokenCount}`,
        },
        ...(checks.brokenLinks.linkSslCount && checks.brokenLinks.linkSslCount > 0
          ? [
              {
                title: "Link SSL Issues",
                status: "fail",
                explanation:
                  checks.brokenLinks.linkSslExplanation ??
                  `${checks.brokenLinks.linkSslCount} link(s) on this page point to sites with a security certificate problem.`,
                metric: `Affected links: ${checks.brokenLinks.linkSslCount}`,
              },
            ]
          : []),
        {
          title: "Load Balancer Need (Estimate Only)",
          status: checks.loadBalancer.status,
          explanation: checks.loadBalancer.explanation,
          metric: checks.loadBalancer.cdnOrLbDetected
            ? `Detected: ${checks.loadBalancer.cdnOrLbDetected}`
            : null,
        },
        {
          title: "Copyright Year",
          status: checks.copyright.status,
          explanation: checks.copyright.explanation,
          metric: checks.copyright.detectedYear ? `Detected: ${checks.copyright.detectedYear}` : null,
        },
      ]
    : [];

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <div className="fixed inset-0 bg-slate-900/40" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 flex h-full w-full max-w-xl flex-col bg-surface shadow-xl">
        <header className="flex items-start justify-between gap-md border-b border-border-default px-xl py-lg">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-text-primary">
              {data?.company.name ?? "Audit Report"}
            </h2>
            {data && (
              <div className="mt-1 flex flex-wrap items-center gap-sm text-xs text-text-muted">
                <span>
                  {data.company.districtName} · {data.company.categoryName}
                </span>
                {formattedDate && (
                  <span className="tabular-nums">Last audited: {formattedDate}</span>
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close audit report"
            className="rounded-control p-1 text-text-muted hover:bg-surface-subtle hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex-1 space-y-lg overflow-y-auto p-xl">
          {loading && (
            <div className="space-y-md">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-20 animate-pulse rounded-card bg-surface-subtle" />
              ))}
            </div>
          )}

          {error && (
            <div className="rounded-card border border-status-critical-text/30 bg-status-critical-bg p-lg text-sm text-status-critical-text">
              {error}
            </div>
          )}

          {data && !loading && !error && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-md rounded-card border border-border-default bg-canvas p-lg">
                <div className="min-w-0">
                  {data.company.websiteUrl && (
                    <a
                      href={data.company.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-primary hover:underline"
                    >
                      <span className="truncate">{data.company.websiteUrl}</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </a>
                  )}
                  {data.company.phone && (
                    <div className="mt-1 text-xs text-text-secondary tabular-nums">
                      Phone: {data.company.phone}
                    </div>
                  )}
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-secondary">
                    <span>
                      Developer:{" "}
                      {data.report.developerName ? (
                        data.report.developerUrl ? (
                          <a
                            href={data.report.developerUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-accent-primary hover:underline"
                          >
                            {data.report.developerName}
                          </a>
                        ) : (
                          <strong>{data.report.developerName}</strong>
                        )
                      ) : (
                        "None detected"
                      )}
                    </span>
                    <span>
                      Platform:{" "}
                      {data.report.platform
                        ? `${data.report.platform}${data.report.isGenericPlatform ? " (Generic)" : ""}`
                        : "Custom / Unknown"}
                    </span>
                  </div>
                </div>
                <StatusBadge status={data.company.status} />
              </div>

              <div className="space-y-md">
                {checkRows.map((row) => (
                  <div
                    key={row.title}
                    className="rounded-card border border-border-default bg-surface p-lg"
                  >
                    <div className="flex items-center justify-between gap-sm">
                      <h3 className="text-sm font-semibold text-text-primary">{row.title}</h3>
                      <CheckPill status={row.status} />
                    </div>
                    <p className="mt-2 text-sm text-text-secondary">{row.explanation}</p>
                    {row.metric && (
                      <p className="mt-1.5 font-mono text-xs text-text-muted">{row.metric}</p>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
