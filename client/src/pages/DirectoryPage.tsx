import { AuditDrawer } from "../components/AuditDrawer";
import { DataTable } from "../components/DataTable";
import { FilterBar } from "../components/FilterBar";
import { KpiCard } from "../components/KpiCard";
import { useDirectoryData } from "../hooks/useDirectoryData";

interface DirectoryPageProps {
  title: string;
  subtitle?: string;
  fixedStatus?: string;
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
  showKpis = false,
  showContactColumns = false,
  hideStatusFilter = false,
  hideIssueFilter = false,
  showExportButton = false,
  emptyMessage,
  statusOptionsOverride,
}: DirectoryPageProps) {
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
  } = useDirectoryData(fixedStatus);

  return (
    <section className="space-y-xl">
      <header className="space-y-xs">
        <h1 className="text-2xl font-bold leading-8 text-text-primary">{title}</h1>
        {subtitle && <p className="text-sm leading-5 text-text-secondary">{subtitle}</p>}
      </header>

      <FilterBar
        filtersData={filtersData}
        values={values}
        onChange={updateFilters}
        onReset={resetFilters}
        hideStatus={hideStatusFilter}
        hideIssueType={hideIssueFilter}
        statusOptionsOverride={statusOptionsOverride}
        onExportCsv={showExportButton ? triggerExportCsv : undefined}
        exporting={exporting}
      />

      {showKpis && (
        <div className="grid grid-cols-2 gap-lg lg:grid-cols-4">
          <KpiCard
            label="Companies found"
            value={summary?.companiesFound ?? null}
            loading={loading && !summary}
            onClick={() => updateFilters({ ...values, status: "" })}
          />
          <KpiCard
            label="No website"
            value={summary?.noWebsite ?? null}
            loading={loading && !summary}
            tone="noweb"
            onClick={() => updateFilters({ ...values, status: "no_website" })}
          />
          <KpiCard
            label="Has issues"
            value={summary?.hasIssues ?? null}
            loading={loading && !summary}
            tone="issues"
            onClick={() => updateFilters({ ...values, status: "has_issues" })}
          />
          <KpiCard
            label="Critical"
            value={summary?.critical ?? null}
            loading={loading && !summary}
            tone="critical"
            onClick={() => updateFilters({ ...values, status: "critical" })}
          />
        </div>
      )}

      <DataTable
        items={items}
        meta={meta}
        loading={loading}
        error={error}
        hasActiveFilters={hasActiveFilters}
        emptyMessage={emptyMessage}
        showContactColumns={showContactColumns}
        onRetry={() => void reload()}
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
