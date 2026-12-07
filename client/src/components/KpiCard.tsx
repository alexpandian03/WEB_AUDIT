interface KpiCardProps {
  label: string;
  value: number | null;
  loading?: boolean;
  tone?: "default" | "noweb" | "issues" | "critical";
  onClick?: () => void;
}

const TONE_CLASS: Record<NonNullable<KpiCardProps["tone"]>, string> = {
  default: "text-text-primary",
  noweb: "text-status-noweb-text",
  issues: "text-status-issues-text",
  critical: "text-status-critical-text",
};

export function KpiCard({
  label,
  value,
  loading = false,
  tone = "default",
  onClick,
}: KpiCardProps) {
  const content = (
    <>
      <span className="block text-[13px] font-medium text-text-muted">{label}</span>
      {loading ? (
        <span className="mt-2 block h-8 w-20 animate-pulse rounded bg-surface-subtle" />
      ) : (
        <span className={`mt-1 block text-[28px] font-bold leading-9 tabular-nums ${TONE_CLASS[tone]}`}>
          {value !== null ? value.toLocaleString("en-IN") : "—"}
        </span>
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full rounded-card border border-border-default bg-surface px-5 py-4 text-left transition-colors duration-150 hover:border-border-strong hover:bg-canvas focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary"
      >
        {content}
      </button>
    );
  }

  return (
    <div className="rounded-card border border-border-default bg-surface px-5 py-4">{content}</div>
  );
}
