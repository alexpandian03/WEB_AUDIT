import { describe, expect, it } from "vitest";
import {
  COMPANY_STATUSES,
  ISSUE_TYPES,
  ISSUE_TYPE_LABELS,
  STATUS_LABELS,
} from "../../index.js";

describe("shared constants", () => {
  it("maps pending_audit to 'Not audited yet'", () => {
    expect(STATUS_LABELS.pending_audit).toBe("Not audited yet");
  });

  it("provides a label for every company status", () => {
    for (const status of COMPANY_STATUSES) {
      expect(STATUS_LABELS[status]).toBeTruthy();
    }
  });

  it("provides a label for every issue type", () => {
    for (const issueType of ISSUE_TYPES) {
      expect(ISSUE_TYPE_LABELS[issueType]).toBeTruthy();
    }
  });
});
