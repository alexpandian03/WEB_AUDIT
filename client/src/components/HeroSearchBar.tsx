import { useState, type FormEvent } from "react";
import { Loader2, Play, Search, ShieldCheck, Sparkles, Square, Zap } from "lucide-react";

interface HeroSearchBarProps {
  onSearchAudit: (query: string) => Promise<void>;
  onStartAudits?: () => Promise<void>;
  onStopAudits?: () => Promise<void>;
  searching: boolean;
  starting?: boolean;
  stopping?: boolean;
  error?: string | null;
  auditingTotal?: number;
  auditingCompleted?: number;
  isAuditing?: boolean;
  isPaused?: boolean;
}

const EXAMPLE_QUERIES = [
  "Hospitals in Trichy",
  "Dental clinics in Tiruchirappalli",
  "IT companies in trichy",
  "Best cafes in Austin",
];

export function HeroSearchBar({
  onSearchAudit,
  onStartAudits,
  onStopAudits,
  searching,
  starting = false,
  stopping = false,
  error = null,
  auditingTotal = 0,
  auditingCompleted = 0,
  isAuditing = false,
  isPaused = false,
}: HeroSearchBarProps) {
  const [query, setQuery] = useState("");

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed || searching) return;
    void onSearchAudit(trimmed);
  };

  const handleChipClick = (chip: string) => {
    setQuery(chip);
    if (!searching) {
      void onSearchAudit(chip);
    }
  };

  const progressPct =
    auditingTotal > 0 ? Math.min(100, Math.round((auditingCompleted / auditingTotal) * 100)) : 0;

  return (
    <div className="rounded-card border border-border-default bg-surface p-xl shadow-sm">
      <div className="flex flex-col gap-lg lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-2xl space-y-md">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-pink-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-pink-600">
            <span className="h-1.5 w-1.5 rounded-full bg-pink-500" />
            Website Audit
          </div>

          <div className="space-y-xs">
            <h1 className="text-3xl font-extrabold tracking-tight text-text-primary sm:text-4xl">
              Find what&apos;s holding a website back.
            </h1>
            <p className="text-sm leading-6 text-text-secondary">
              Search any business or topic to discover public websites, then get a clear instant
              view of their accessibility, copyright freshness, agency detection, and broken links.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
              />
              <input
                type="text"
                aria-label="Search businesses and location to audit"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="IT companies in trichy"
                maxLength={120}
                className="h-11 w-full rounded-control border border-border-strong bg-surface pl-10 pr-4 text-sm text-text-primary placeholder:text-text-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary"
              />
            </div>
            <button
              type="submit"
              disabled={searching || !query.trim()}
              className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-control bg-accent-primary px-6 text-sm font-semibold text-white transition-colors hover:bg-accent-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {searching && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{searching ? "Discovering..." : "Audit websites"}</span>
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-text-muted">Try:</span>
            {EXAMPLE_QUERIES.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={searching}
                onClick={() => handleChipClick(chip)}
                className="rounded-full border border-border-default bg-canvas px-3 py-1 font-medium text-text-secondary transition-colors hover:border-accent-primary/40 hover:text-text-primary disabled:opacity-50"
              >
                {chip}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-text-muted">
            <span className="inline-flex items-center gap-1.5">
              <Zap className="h-3.5 w-3.5 text-sky-600" />
              Real-time Maps Search
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              SSL &amp; Deep Link Crawler
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-pink-500" />
              Agency &amp; Freshness Checks
            </span>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-control border border-status-critical-text/30 bg-status-critical-bg px-3.5 py-2 text-xs text-status-critical-text"
            >
              {error}
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-col items-start gap-3 lg:items-end">
          {(isAuditing || auditingTotal > 0) && (
            <div className="flex flex-wrap items-center gap-2.5">
              <div
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium ${
                  isAuditing
                    ? "border-sky-200 bg-sky-50 text-sky-700"
                    : "border-border-default bg-canvas text-text-secondary"
                }`}
              >
                {isAuditing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {isAuditing
                    ? `Auditing: ${auditingCompleted}/${auditingTotal} (${progressPct}%)`
                    : isPaused
                      ? `Paused: ${auditingCompleted}/${auditingTotal} (${progressPct}%)`
                      : `Audited: ${auditingCompleted}/${auditingTotal} (100%)`}
                </span>
              </div>

              {isAuditing && onStopAudits && (
                <button
                  type="button"
                  disabled={stopping}
                  onClick={() => void onStopAudits()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-status-critical-text/30 bg-status-critical-bg px-3.5 py-1.5 text-xs font-medium text-status-critical-text transition-colors hover:bg-red-100 disabled:opacity-60"
                >
                  <Square className="h-3 w-3 fill-current" />
                  <span>{stopping ? "Stopping..." : "Stop"}</span>
                </button>
              )}

              {onStartAudits && (
                <button
                  type="button"
                  disabled={starting}
                  onClick={() => void onStartAudits()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-accent-primary/40 bg-accent-primary px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-accent-primary/90 disabled:opacity-60"
                >
                  {starting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3 w-3 fill-current" />
                  )}
                  <span>{starting ? "Starting..." : "Start"}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
