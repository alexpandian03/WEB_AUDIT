export const ISSUE_TYPES = [
  "malware",
  "http_502",
  "http_404",
  "unreachable",
  "ssl_error",
  "incomplete_loading",
  "slow_loading",
  "broken_links",
  "link_ssl",
  "needs_load_balancer",
  "outdated_copyright",
] as const;

export type IssueType = (typeof ISSUE_TYPES)[number];

export const ISSUE_TYPE_LABELS: Record<IssueType, string> = {
  malware: "Malware / Unsafe links",
  http_502: "502 Server Error",
  http_404: "404 Page Not Found",
  unreachable: "Site Unreachable",
  ssl_error: "Expired / Invalid SSL",
  incomplete_loading: "Incomplete Loading",
  slow_loading: "Slow Loading",
  broken_links: "Broken Links",
  link_ssl: "Link SSL issues",
  needs_load_balancer: "Likely Needs Load Balancer",
  outdated_copyright: "Outdated Copyright Year",
};
