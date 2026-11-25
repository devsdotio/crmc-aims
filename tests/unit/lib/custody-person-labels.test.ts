import { describe, expect, it } from "vitest";

import {
  custodyAssigneeFieldLabel,
  inferCustodyKind,
} from "@/lib/custody-person-labels";

describe("custody person labels", () => {
  it("prefers explicit custody kind", () => {
    expect(custodyAssigneeFieldLabel({ custodyKind: "assignment" })).toBe(
      "Assign to"
    );
    expect(custodyAssigneeFieldLabel({ custodyKind: "borrow" })).toBe(
      "Received by"
    );
  });

  it("falls back to asset assignment type", () => {
    expect(
      custodyAssigneeFieldLabel({ assignmentType: "assignable" })
    ).toBe("Assign to");
    expect(
      custodyAssigneeFieldLabel({ assignmentType: "borrowable" })
    ).toBe("Received by");
  });

  it("uses due date as borrow signal when kind is unknown", () => {
    expect(
      inferCustodyKind({ dueDate: "2026-01-01", assignmentType: "borrowable" })
    ).toBe("borrow");
    expect(inferCustodyKind({ dueDate: null, assignmentType: "assignable" })).toBe(
      "assignment"
    );
  });
});