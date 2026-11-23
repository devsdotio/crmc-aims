import type { ProjectRow } from "@/server/db/schema";
import { ConflictError } from "@/server/shared/errors";

import type { UpdateProjectBody } from "./project.validation";

export function isReopeningFromCompleted(
  existing: ProjectRow,
  input: UpdateProjectBody
): boolean {
  return (
    existing.status === "completed" &&
    input.status !== undefined &&
    input.status !== "completed"
  );
}

export function assertProjectUpdateAllowed(
  existing: ProjectRow,
  input: UpdateProjectBody
): void {
  if (existing.status !== "completed") return;
  if (isReopeningFromCompleted(existing, input)) return;
  throw new ConflictError(
    "Completed projects are read-only. Change status to Active, On hold, Draft, or Cancelled to reopen."
  );
}