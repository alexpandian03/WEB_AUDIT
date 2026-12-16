import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { CategoriesPage } from "./pages/CategoriesPage";
import { DirectoryPage } from "./pages/DirectoryPage";
import { ExportPage } from "./pages/ExportPage";

const REPORT_STATUS_OPTIONS = [
  { key: "healthy", label: "Healthy" },
  { key: "has_issues", label: "Has issues" },
  { key: "critical", label: "Critical" },
];

export function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route
            path="/"
            element={
              <DirectoryPage
                title="Dashboard"
                subtitle="Find the companies whose websites need help, and help them."
                showHeroSearch
                useWebsiteAuditView
                showKpis
                showExportButton
              />
            }
          />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route
            path="/companies"
            element={
              <DirectoryPage
                title="Companies"
                subtitle="Full searchable directory of discovered companies."
                tableVariant="website_audit"
                showContactColumns
                showExportButton
              />
            }
          />
          <Route
            path="/no-website"
            element={
              <DirectoryPage
                title="No Website"
                subtitle="Companies with no website listed on Google Places."
                fixedStatus="no_website"
                tableVariant="no_website"
                hideStatusFilter
                hideIssueFilter
                showContactColumns
                showExportButton
                emptyMessage="All discovered companies in this selection have a website."
              />
            }
          />
          <Route
            path="/reports"
            element={
              <DirectoryPage
                title="Audit Reports"
                subtitle="Click any audited website row to inspect all 7 plain-English checks."
                useWebsiteAuditView
                showExportButton
                statusOptionsOverride={REPORT_STATUS_OPTIONS}
              />
            }
          />
          <Route path="/export" element={<ExportPage />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}

export default App;
