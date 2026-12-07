import { describe, expect, it } from "vitest";
import { MAX_PAGE_SIZE, MAX_SEARCH_LENGTH, validateCompanyQuery } from "../filters.js";

describe("validateCompanyQuery", () => {
  it("applies defaults when empty", () => {
    const res = validateCompanyQuery({});
    expect(res).toEqual({
      ok: true,
      value: { page: 1, limit: 25, sortBy: "name", sortOrder: "asc" },
    });
  });

  it("rejects invalid ObjectIds, statuses, issueTypes, and oversized limits", () => {
    expect(validateCompanyQuery({ districtId: "not-an-id" }).ok).toBe(false);
    expect(validateCompanyQuery({ status: "unknown_status" }).ok).toBe(false);
    expect(validateCompanyQuery({ issueType: "unknown_issue" }).ok).toBe(false);
    expect(validateCompanyQuery({ limit: String(MAX_PAGE_SIZE + 1) }).ok).toBe(false);
    expect(validateCompanyQuery({ q: "a".repeat(MAX_SEARCH_LENGTH + 1) }).ok).toBe(false);
  });

  it("accepts valid filters including pending_audit", () => {
    const id = "674f1a2b3c4d5e6f7a8b9c0d";
    const res = validateCompanyQuery({
      districtId: id,
      status: "pending_audit",
      issueType: "slow_loading",
      q: "  dental  ",
      page: "2",
      limit: "50",
      sortBy: "lastAuditedAt",
      sortOrder: "desc",
    });
    expect(res).toEqual({
      ok: true,
      value: {
        districtId: id,
        status: "pending_audit",
        issueType: "slow_loading",
        q: "dental",
        page: 2,
        limit: 50,
        sortBy: "lastAuditedAt",
        sortOrder: "desc",
      },
    });
  });
});
