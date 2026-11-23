import { describe, expect, it } from "vitest";

import type { ProjectRow } from "@/server/db/schema";
import {
  isReopeningFromCompleted,
  assertProjectUpdateAllowed,
} from "@/server/modules/projects/project-reopen";
import type { UpdateProjectBody } from "@/server/modules/projects/project.validation";

function row(status: ProjectRow["status"]): ProjectRow {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    tenantId: "00000000-0000-4000-8000-000000000099",
    projectCode: "PRJ-2026-TEST0001",
    name: "Test",
    description: null,
    status,
    location: null,
    department: null,
    startDate: null,
    endDate: null,
    budget: null,
    notes: null,
    createdByUserId: "00000000-0000-4000-8000-000000000002",
    createdByName: "Tester",
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

describe("project reopen from completed", () => {
  it("detects status change away from completed", () => {
    const reopenActive = { status: "active" } as UpdateProjectBody;
    const stayCompleted = { status: "completed" } as UpdateProjectBody;
  const activePatch = { status: "active" } as UpdateProjectBody;

    expect(isReopeningFromCompleted(row("completed"), reopenActive)).toBe(true);
    expect(isReopeningFromCompleted(row("completed"), stayCompleted)).toBe(
      false
    );
    expect(isReopeningFromCompleted(row("active"), activePatch)).toBe(false);
  });

  it("blocks other edits while completed", () => {
    expect(() =>
      assertProjectUpdateAllowed(
        row("completed"),
        { name: "Renamed only" } as UpdateProjectBody
      )
    ).toThrow(/read-only/i);
    expect(() =>
      assertProjectUpdateAllowed(row("completed"), {
        status: "active",
        notes: "Reopened",
      } as UpdateProjectBody)
    ).not.toThrow();
  });
});