import { STATUS_LABELS, type CompanyStatus } from "@web-audit/shared";

const STATUS_STYLE_MAP: Record<CompanyStatus, string> = {
  critical: "bg-status-critical-bg text-status-critical-text",
  has_issues: "bg-status-issues-bg text-status-issues-text",
  no_website: "bg-status-noweb-bg text-status-noweb-text",
  healthy: "bg-status-healthy-bg text-status-healthy-text",
  pending_audit: "bg-status-pending-bg text-status-pending-text",
  audit_failed: "bg-status-critical-bg text-status-critical-text",
};

interface StatusBadgeProps {
  status: CompanyStatus;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const label = STATUS_LABELS[status] ?? status;
  const colorClasses = STATUS_STYLE_MAP[status] ?? "bg-status-pending-bg text-status-pending-text";

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${colorClasses}`}
    >
      {label}
    </span>
  );
}
