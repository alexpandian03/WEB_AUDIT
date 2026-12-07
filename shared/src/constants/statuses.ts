export const STALE_CLAIM_WINDOW_MS = 10 * 60 * 1000;

export const COMPANY_STATUSES = [
  "no_website",
  "pending_audit",
  "healthy",
  "has_issues",
  "critical",
  "audit_failed",
] as const;

export type CompanyStatus = (typeof COMPANY_STATUSES)[number];

export const DISPLAY_STATUSES = [...COMPANY_STATUSES, "checking"] as const;
export type DisplayStatus = (typeof DISPLAY_STATUSES)[number];

export const STATUS_LABELS: Record<DisplayStatus, string> = {
  no_website: "No website",
  pending_audit: "Not audited yet",
  checking: "Checking...",
  healthy: "Healthy",
  has_issues: "Has issues",
  critical: "Critical",
  audit_failed: "Couldn't check",
};

export const FILTERABLE_STATUSES: readonly DisplayStatus[] = [
  "no_website",
  "pending_audit",
  "checking",
  "healthy",
  "has_issues",
  "critical",
  "audit_failed",
];
