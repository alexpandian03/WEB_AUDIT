import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { PlaceholderPage } from "./pages/PlaceholderPage";

export function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route
            path="/"
            element={
              <PlaceholderPage
                title="Dashboard"
                subtitle="Find the companies whose websites need help, and help them."
              />
            }
          />
          <Route
            path="/companies"
            element={
              <PlaceholderPage
                title="Companies"
                subtitle="Full searchable directory of discovered companies."
              />
            }
          />
          <Route
            path="/no-website"
            element={
              <PlaceholderPage
                title="No Website"
                subtitle="Companies with no website listed on Google Places."
              />
            }
          />
          <Route
            path="/reports"
            element={<PlaceholderPage title="Audit Reports" />}
          />
          <Route
            path="/export"
            element={<PlaceholderPage title="Export" />}
          />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}

export default App;
