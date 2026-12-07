import { STATUS_LABELS, type DisplayStatus } from "@web-audit/shared";
import { Loader2 } from "lucide-react";

const STATUS_STYLE_MAP: Record<DisplayStatus, string> = {
  critical: "bg-status-critical-bg text-status-critical-text",
  has_issues: "bg-status-issues-bg text-status-issues-text",
  no_website: "bg-status-noweb-bg text-status-noweb-text",
  healthy: "bg-status-healthy-bg text-status-healthy-text",
  pending_audit: "bg-status-pending-bg text-status-pending-text",
  checking: "bg-status-checking-bg text-status-checking-text",
  audit_failed: "bg-status-critical-bg text-status-critical-text",
};

interface StatusBadgeProps {
  status: DisplayStatus;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const label = STATUS_LABELS[status] ?? status;
  const colorClasses = STATUS_STYLE_MAP[status] ?? "bg-status-pending-bg text-status-pending-text";

  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${colorClasses}`}
    >
      {status === "checking" && (
        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" data-testid="checking-spinner" />
      )}
      <span>{label}</span>
    </span>
  );
}
