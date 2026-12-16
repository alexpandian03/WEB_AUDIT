import { useNavigate } from "react-router-dom";
import { AuditDrawer } from "../components/AuditDrawer";
import { DataTable } from "../components/DataTable";
import { FilterBar } from "../components/FilterBar";
import { HeroSearchBar } from "../components/HeroSearchBar";
import { KpiCard } from "../components/KpiCard";
import { PillFilterPanel } from "../components/PillFilterPanel";
import { useDirectoryData } from "../hooks/useDirectoryData";

interface DirectoryPageProps {
  title: string;
  subtitle?: string;
  fixedStatus?: string;
  showHeroSearch?: boolean;
  useWebsiteAuditView?: boolean;
  tableVariant?: "default" | "website_audit" | "no_website";
  showKpis?: boolean;
  showContactColumns?: boolean;
  hideStatusFilter?: boolean;
  hideIssueFilter?: boolean;
  showExportButton?: boolean;
  emptyMessage?: string;
  statusOptionsOverride?: Array<{ key: string; label: string }>;
}

export function DirectoryPage({
  title,
  subtitle,
  fixedStatus,
  showHeroSearch = false,
  useWebsiteAuditView = false,
  tableVariant,
  showKpis = false,
  showContactColumns = false,
  hideStatusFilter = false,
  hideIssueFilter = false,
  showExportButton = false,
  emptyMessage,
  statusOptionsOverride,
}: DirectoryPageProps) {
  const navigate = useNavigate();
  const {
    filtersData,
    summary,
    items,
    meta,
    loading,
    error,
    values,
    hasActiveFilters,
    exporting,
    searching,
    starting,
    stopping,
    workerRunning,
    workerError,
    drawerOpen,
    drawerLoading,
    drawerError,
    drawerData,
    updateFilters,
    resetFilters,
    setPage,
    reload,
    openReport,
    closeReport,
    triggerExportCsv,
    triggerExportXlsx,
    runSearchAudit,
    runStartAudits,
    runStopAudits,
  } = useDirectoryData(fixedStatus, {
    hasWebsiteOnly: useWebsiteAuditView,
    defaultSortBy: useWebsiteAuditView ? "brokenLinksCount" : "name",
    defaultSortOrder: useWebsiteAuditView ? "desc" : "asc",
  });

  const totalWebsites = summary?.websiteStats?.totalWebsites ?? 0;
  const auditedWebsites = summary?.websiteStats?.auditedWebsites ?? 0;
  const pendingOrChecking = summary?.websiteStats?.pendingOrChecking ?? 0;

  return (
    <section className="space-y-xl">
      {showHeroSearch ? (
        <HeroSearchBar
          onSearchAudit={runSearchAudit}
          onStartAudits={runStartAudits}
          onStopAudits={runStopAudits}
          searching={searching}
          starting={starting}
          stopping={stopping}
          error={workerError}
          auditingTotal={totalWebsites}
          auditingCompleted={auditedWebsites}
          isAuditing={workerRunning && pendingOrChecking > 0}
          isPaused={!workerRunning && pendingOrChecking > 0}
        />
      ) : (
        <header className="space-y-xs">
          <h1 className="text-2xl font-bold leading-8 text-text-primary">{title}</h1>
          {subtitle && <p className="text-sm leading-5 text-text-secondary">{subtitle}</p>}
        </header>
      )}

      {showKpis && (
        <div className="grid grid-cols-2 gap-lg lg:grid-cols-4">
          <KpiCard
            label="Companies found"
            value={summary?.companiesFound ?? null}
            loading={loading && !summary}
            onClick={() => navigate("/companies")}
          />
          <KpiCard
            label="No website"
            value={summary?.noWebsite ?? null}
            loading={loading && !summary}
            tone="noweb"
            onClick={() => navigate("/no-website")}
          />
          <KpiCard
            label="Has issues"
            value={summary?.hasIssues ?? null}
            loading={loading && !summary}
            tone="issues"
            onClick={() =>
              updateFilters({
                ...values,
                status: values.status === "has_issues" ? "" : "has_issues",
              })
            }
          />
          <KpiCard
            label="Critical"
            value={summary?.critical ?? null}
            loading={loading && !summary}
            tone="critical"
            onClick={() =>
              updateFilters({
                ...values,
                status: values.status === "critical" ? "" : "critical",
              })
            }
          />
        </div>
      )}

      {useWebsiteAuditView ? (
        <PillFilterPanel
          filtersData={filtersData}
          values={values}
          totalMatching={meta?.total ?? items.length}
          websiteStats={summary?.websiteStats}
          onChange={updateFilters}
          onReset={resetFilters}
          onExportCsv={showExportButton ? triggerExportCsv : undefined}
          onExportXlsx={showExportButton ? triggerExportXlsx : undefined}
          exporting={exporting}
        />
      ) : (
        <FilterBar
          filtersData={filtersData}
          values={values}
          onChange={updateFilters}
          onReset={resetFilters}
          hideStatus={hideStatusFilter}
          hideIssueType={hideIssueFilter}
          statusOptionsOverride={statusOptionsOverride}
          onExportCsv={showExportButton ? triggerExportCsv : undefined}
          onExportXlsx={showExportButton ? triggerExportXlsx : undefined}
          exporting={exporting}
        />
      )}

      <DataTable
        items={items}
        meta={meta}
        loading={loading}
        error={error}
        hasActiveFilters={hasActiveFilters}
        emptyMessage={emptyMessage}
        showContactColumns={showContactColumns}
        variant={tableVariant ?? (useWebsiteAuditView ? "website_audit" : "default")}
        onRetry={() => void reload(false)}
        onResetFilters={resetFilters}
        onPageChange={setPage}
        onSelectCompany={(company) => void openReport(company)}
      />

      <AuditDrawer
        open={drawerOpen}
        loading={drawerLoading}
        error={drawerError}
        data={drawerData}
        onClose={closeReport}
      />
    </section>
  );
}
