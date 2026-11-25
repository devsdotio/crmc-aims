export type CustodyInteractionKind = "borrow" | "assignment";

export function inferCustodyKind(input: {
  custodyKind?: string | null;
  assignmentType?: string | null;
  dueDate?: string | null;
}): CustodyInteractionKind {
  if (input.custodyKind === "assignment" || input.custodyKind === "borrow") {
    return input.custodyKind;
  }
  if (input.assignmentType === "assignable") return "assignment";
  if (input.assignmentType === "borrowable") return "borrow";
  if (!input.dueDate) return "assignment";
  return "borrow";
}

/** Person name field on issue, return, detail, and print surfaces. */
export function custodyAssigneeFieldLabel(input: {
  custodyKind?: string | null;
  assignmentType?: string | null;
  dueDate?: string | null;
}): "Assign to" | "Received by" {
  return inferCustodyKind(input) === "assignment" ? "Assign to" : "Received by";
}

/**
 * Asset issue sheet + detail panel — matches Issue Asset dialog ("Assign to" field).
 */
export function custodyIssueHolderFieldLabel(): "Assign to" {
  return "Assign to";
}

/** Borrow log UI when listing borrow (not assignment) custody rows. */
export function custodyBorrowLogPersonLabel(
  custodyKind: "borrow" | "assignment" | string | null | undefined
): "Assign to" | "Received by" {
  return custodyKind === "assignment" ? "Assign to" : "Received by";
}

export function custodyAssigneeNameFromPayload(
  payload: Record<string, unknown> | null | undefined
): string | null {
  if (!payload) return null;
  const assigned =
    typeof payload.assignedToName === "string"
      ? payload.assignedToName.trim()
      : "";
  if (assigned) return assigned;
  const borrower =
    typeof payload.borrowerName === "string" ? payload.borrowerName.trim() : "";
  return borrower || null;
}