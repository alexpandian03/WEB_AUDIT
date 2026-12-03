export const COMPANY_STATUSES = [
  "no_website",
  "pending_audit",
  "healthy",
  "has_issues",
  "critical",
  "audit_failed",
] as const;

export type CompanyStatus = (typeof COMPANY_STATUSES)[number];

export const STATUS_LABELS: Record<CompanyStatus, string> = {
  no_website: "No website",
  pending_audit: "Not audited yet",
  healthy: "Healthy",
  has_issues: "Has issues",
  critical: "Critical",
  audit_failed: "Audit failed",
};

export const FILTERABLE_STATUSES: readonly CompanyStatus[] = [
  "no_website",
  "pending_audit",
  "healthy",
  "has_issues",
  "critical",
];
