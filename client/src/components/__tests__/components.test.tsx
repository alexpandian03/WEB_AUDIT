// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CompanyItem, FiltersData } from "../../api/client";
import { DataTable } from "../DataTable";
import { FilterBar, type FilterValues } from "../FilterBar";
import { StatusBadge } from "../StatusBadge";

afterEach(() => {
  cleanup();
});

describe("StatusBadge", () => {
  it("renders all 5 status labels including 'Not audited yet' for pending_audit", () => {
    const { rerender } = render(<StatusBadge status="pending_audit" />);
    expect(screen.getByText("Not audited yet")).toBeInTheDocument();

    rerender(<StatusBadge status="no_website" />);
    expect(screen.getByText("No website")).toBeInTheDocument();

    rerender(<StatusBadge status="healthy" />);
    expect(screen.getByText("Healthy")).toBeInTheDocument();

    rerender(<StatusBadge status="has_issues" />);
    expect(screen.getByText("Has issues")).toBeInTheDocument();

    rerender(<StatusBadge status="critical" />);
    expect(screen.getByText("Critical")).toBeInTheDocument();

    rerender(<StatusBadge status="checking" />);
    expect(screen.getByText("Checking...")).toBeInTheDocument();
    expect(screen.getByTestId("checking-spinner")).toBeInTheDocument();

    rerender(<StatusBadge status="audit_failed" />);
    expect(screen.getByText("Couldn't check")).toBeInTheDocument();
  });
});

describe("FilterBar", () => {
  const filtersData: FiltersData = {
    districts: [{ id: "d1", name: "Tiruchirappalli", state: "Tamil Nadu" }],
    categories: [{ id: "c1", name: "Dental clinics", group: "Health" }],
    statuses: [
      { key: "no_website", label: "No website" },
      { key: "pending_audit", label: "Not audited yet" },
      { key: "healthy", label: "Healthy" },
      { key: "has_issues", label: "Has issues" },
      { key: "critical", label: "Critical" },
    ],
    issueTypes: [
      { key: "slow_loading", label: "Slow Loading" },
      { key: "link_ssl", label: "Link SSL issues" },
    ],
    developers: ["Acme Web Studio"],
  };

  const emptyValues: FilterValues = {
    districtId: "",
    categoryId: "",
    status: "",
    issueType: "",
    q: "",
  };

  it("renders options and triggers onChange and Reset Filters", () => {
    const onChange = vi.fn();
    const onReset = vi.fn();

    const { rerender } = render(
      <FilterBar
        filtersData={filtersData}
        values={emptyValues}
        onChange={onChange}
        onReset={onReset}
      />
    );

    expect(screen.queryByRole("button", { name: /reset filters/i })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "pending_audit" } });
    expect(onChange).toHaveBeenCalledWith({ ...emptyValues, status: "pending_audit" });

    rerender(
      <FilterBar
        filtersData={filtersData}
        values={{ ...emptyValues, status: "pending_audit" }}
        onChange={onChange}
        onReset={onReset}
      />
    );

    const resetBtn = screen.getByRole("button", { name: /reset filters/i });
    fireEvent.click(resetBtn);
    expect(onReset).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByLabelText("Hide generic platforms"));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ hideGenericPlatforms: true })
    );
    expect(screen.getByPlaceholderText("Filter by agency or developer name")).toBeInTheDocument();
  });
});

describe("DataTable states", () => {
  it("renders empty state with Reset Filters when filters are active", () => {
    const onReset = vi.fn();
    render(
      <DataTable
        items={[]}
        meta={null}
        loading={false}
        error={null}
        hasActiveFilters={true}
        onRetry={vi.fn()}
        onResetFilters={onReset}
        onPageChange={vi.fn()}
      />
    );

    expect(screen.getByText(/No companies match your selected filters/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /reset filters/i }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it("renders error state with Retry button", () => {
    const onRetry = vi.fn();
    render(
      <DataTable
        items={[]}
        meta={null}
        loading={false}
        error="Could not load companies. Please try again."
        hasActiveFilters={false}
        onRetry={onRetry}
        onPageChange={vi.fn()}
      />
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Could not load companies");
    fireEvent.click(screen.getByRole("button", { name: /retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("displays 'Last audited: <date>' on audited company rows", () => {
    const items: CompanyItem[] = [
      {
        id: "1",
        name: "Green Dental",
        phone: null,
        address: null,
        websiteUrl: "https://greendental.example",
        hasWebsite: true,
        districtName: "Tiruchirappalli",
        categoryName: "Dental clinics",
        status: "has_issues",
        statusLabel: "Has issues",
        mainIssue: "Loads in 9 sec",
        issueTypes: ["slow_loading"],
        lastAuditedAt: "2026-12-03T09:15:00.000Z",
      },
    ];

    render(
      <DataTable
        items={items}
        meta={{ page: 1, limit: 25, total: 1, totalPages: 1 }}
        loading={false}
        error={null}
        hasActiveFilters={false}
        onRetry={vi.fn()}
        onPageChange={vi.fn()}
      />
    );

    expect(screen.getAllByText(/Last audited: 03 Dec 2026/i).length).toBeGreaterThanOrEqual(1);
  });
});
