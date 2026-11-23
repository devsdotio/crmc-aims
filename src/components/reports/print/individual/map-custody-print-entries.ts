import type { AssetDrilldownReport } from "@/types/reports";
import {
  custodyAssigneeFieldLabel,
  inferCustodyKind,
} from "@/lib/custody-person-labels";

export type IndividualAssetCustodyEntry = {
  id: string;
  personLabel: "Assign to" | "Received by";
  holderName: string;
  department: string | null;
  custodyKind: "borrow" | "assignment";
  startedAt: string | null;
  endedAt: string | null;
};

function formatIsoDay(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso.includes("T") ? iso : `${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

type CustodyRow = AssetDrilldownReport["custodyHistory"][number];

/**
 * One printable row per borrow-log transaction (no lifecycle duplicates).
 */
export function mapCustodyPrintEntries(
  custodyHistory: CustodyRow[] = [],
  options?: { assignmentType?: string | null }
): IndividualAssetCustodyEntry[] {
  const defaultAssignmentType = options?.assignmentType ?? null;

  const rows: Array<IndividualAssetCustodyEntry & { sortAt: string }> = [];

  for (const row of custodyHistory) {
    const holder = row.borrowerName?.trim();
    if (!holder) continue;

    const custodyKind = inferCustodyKind({
      custodyKind: row.custodyKind,
      assignmentType: defaultAssignmentType,
      dueDate: row.expectedReturnDate,
    });

    rows.push({
      id: row.id,
      personLabel: custodyAssigneeFieldLabel({
        custodyKind,
        assignmentType: defaultAssignmentType,
        dueDate: row.expectedReturnDate,
      }),
      holderName: holder,
      department: row.department?.trim() || null,
      custodyKind,
      startedAt: formatIsoDay(row.borrowedAt),
      endedAt: formatIsoDay(row.returnedAt),
      sortAt: row.borrowedAt,
    });
  }

  rows.sort((a, b) => b.sortAt.localeCompare(a.sortAt));
  return rows.map(({ sortAt: _sortAt, ...entry }) => entry);
}