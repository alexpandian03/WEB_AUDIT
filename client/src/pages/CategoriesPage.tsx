import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Search, Sparkles } from "lucide-react";
import {
  fetchCategoryCounts,
  fetchFilters,
  triggerDiscoverCategory,
  type CategoryCountItem,
  type FilterDistrict,
} from "../api/client";

export function CategoriesPage() {
  const navigate = useNavigate();
  const [districts, setDistricts] = useState<FilterDistrict[]>([]);
  const [districtId, setDistrictId] = useState("");
  const [categories, setCategories] = useState<CategoryCountItem[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [discoveringId, setDiscoveringId] = useState<string | null>(null);
  const [discoverMessage, setDiscoverMessage] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchFilters(controller.signal)
      .then((res) => {
        setDistricts(res.districts);
        const trichy = res.districts.find((d) =>
          d.name.toLowerCase().includes("tiruchirappalli")
        );
        const initial = trichy ?? res.districts[0];
        if (initial) {
          setDistrictId(initial.id);
        }
      })
      .catch(() => {
        setError("Could not load districts.");
      });
    return () => controller.abort();
  }, []);

  const loadCounts = useCallback(async (selectedDistrictId: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchCategoryCounts(selectedDistrictId || undefined);
      setCategories(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load categories.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!districtId && districts.length > 0) return;
    void loadCounts(districtId);
  }, [districtId, districts.length, loadCounts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (c) => c.name.toLowerCase().includes(q) || c.group.toLowerCase().includes(q)
    );
  }, [categories, search]);

  const grouped = useMemo(() => {
    const map = new Map<string, CategoryCountItem[]>();
    for (const item of filtered) {
      const list = map.get(item.group) ?? [];
      list.push(item);
      map.set(item.group, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const handleDiscoverCategory = async (category: CategoryCountItem) => {
    if (!districtId || discoveringId) return;
    setDiscoveringId(category.id);
    setDiscoverMessage(null);
    setError(null);
    try {
      const res = await triggerDiscoverCategory(districtId, category.id);
      setDiscoverMessage(
        `Discovered ${res.uniqueCompaniesFound} companies for ${category.name} in ${res.districtName} (${res.newCompaniesAdded} new, ${res.pendingAuditCount} queued for audit).`
      );
      await loadCounts(districtId);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not start category discovery. Make sure the worker server is running."
      );
    } finally {
      setDiscoveringId(null);
    }
  };

  const openCategoryCompanies = (categoryId: string) => {
    const sp = new URLSearchParams();
    if (districtId) sp.set("districtId", districtId);
    sp.set("categoryId", categoryId);
    navigate(`/companies?${sp.toString()}`);
  };

  return (
    <section className="space-y-xl">
      <header className="space-y-xs">
        <h1 className="text-2xl font-bold leading-8 text-text-primary">
          District Categories ({categories.length})
        </h1>
        <p className="text-sm leading-5 text-text-secondary">
          Select a district to view all {categories.length} business categories. Click any card to
          view its companies, or click the sparkle icon to discover all companies across sub-areas.
        </p>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-md rounded-card border border-border-default bg-surface p-lg">
        <div className="flex flex-wrap items-center gap-md">
          <label className="flex items-center gap-2 text-sm font-medium text-text-primary">
            <span>District:</span>
            <select
              aria-label="Select District"
              value={districtId}
              onChange={(e) => setDistrictId(e.target.value)}
              className="h-9 rounded-control border border-border-default bg-surface px-3 text-sm text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary"
            >
              <option value="">All Districts</option>
              {districts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>

          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
            />
            <input
              type="search"
              aria-label="Filter categories"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter categories..."
              className="h-9 w-60 rounded-control border border-border-default bg-surface pl-9 pr-3 text-sm text-text-primary placeholder:text-text-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary"
            />
          </div>
        </div>

        <div className="text-xs font-medium text-text-secondary">
          Showing {filtered.length} of {categories.length} categories
        </div>
      </div>

      {discoverMessage && (
        <div className="rounded-card border border-emerald-200 bg-emerald-50 px-lg py-md text-sm text-emerald-800">
          {discoverMessage}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-card border border-status-critical-text/30 bg-status-critical-bg px-lg py-md text-sm text-status-critical-text"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-md sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 9 }).map((_, idx) => (
            <div
              key={idx}
              className="h-36 animate-pulse rounded-card border border-border-default bg-surface"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-xl">
          {grouped.map(([groupName, groupItems]) => (
            <div key={groupName} className="space-y-md">
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-bold text-text-primary">{groupName}</h2>
                <span className="text-xs font-medium text-text-muted tabular-nums">
                  {groupItems.length}
                </span>
                <div className="h-px flex-1 bg-border-default" />
              </div>

              <div className="grid grid-cols-1 gap-md sm:grid-cols-2 lg:grid-cols-3">
                {groupItems.map((cat) => {
                  const isDiscovering = discoveringId === cat.id;
                  const hasData = cat.totalCompanies > 0;
                  const issuesCount = cat.hasIssues + cat.critical;
                  const sitePct = hasData ? (cat.withWebsite / cat.totalCompanies) * 100 : 0;
                  const noSitePct = hasData ? (cat.noWebsite / cat.totalCompanies) * 100 : 0;

                  return (
                    <div
                      key={cat.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => openCategoryCompanies(cat.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          openCategoryCompanies(cat.id);
                        }
                      }}
                      className="group flex min-h-[138px] cursor-pointer flex-col justify-between rounded-xl border border-border-default bg-surface p-lg transition-all hover:border-teal-300 hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-primary"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-[15px] font-semibold text-text-primary group-hover:text-teal-700">
                          {cat.name}
                        </h3>
                        <button
                          type="button"
                          title="Discover all companies"
                          aria-label={`Discover all companies for ${cat.name}`}
                          disabled={!districtId || Boolean(discoveringId)}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDiscoverCategory(cat);
                          }}
                          className="rounded-md p-1 text-text-muted transition-colors hover:bg-teal-50 hover:text-teal-600 disabled:opacity-50"
                        >
                          {isDiscovering ? (
                            <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
                          ) : (
                            <Sparkles className="h-4 w-4" />
                          )}
                        </button>
                      </div>

                      {hasData ? (
                        <div className="mt-4 space-y-3">
                          <div className="flex items-baseline justify-between">
                            <span className="text-3xl font-bold tracking-tight text-text-primary tabular-nums">
                              {cat.totalCompanies}
                            </span>
                            <span className="text-xs text-text-muted">companies</span>
                          </div>

                          <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                            <div
                              style={{ width: `${sitePct}%` }}
                              className="h-full bg-teal-500 transition-all"
                            />
                            <div
                              style={{ width: `${noSitePct}%` }}
                              className="h-full bg-amber-200 transition-all"
                            />
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs font-semibold tabular-nums">
                            <span className="rounded-md bg-teal-50 px-2 py-0.5 text-teal-700">
                              {cat.withWebsite} sites
                            </span>
                            <span className="rounded-md bg-amber-50 px-2 py-0.5 text-amber-700">
                              {cat.noWebsite} no site
                            </span>
                            <span className="rounded-md bg-rose-50 px-2 py-0.5 text-rose-600">
                              {issuesCount} issues
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-8 text-xs text-text-muted">
                          {isDiscovering ? "Discovering companies..." : "No data yet"}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
