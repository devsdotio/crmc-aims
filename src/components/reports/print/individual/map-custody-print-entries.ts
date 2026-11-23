import type { AssetLifecycleEvent } from "@/features/assets/client/assets-api";
import type { AssetDrilldownReport } from "@/types/reports";

export type IndividualAssetCustodyEntry = {
  id: string;
  holderName: string;
  custodyKind: "borrow" | "assignment" | "project" | "other";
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

function lifecycleHolderName(ev: AssetLifecycleEvent): string | null {
  const payload = ev.payload ?? {};
  const assigned =
    typeof payload.assignedToName === "string"
      ? payload.assignedToName.trim()
      : "";
  if (assigned) return assigned;
  if (ev.toHolder?.trim()) return ev.toHolder.trim();
  if (typeof payload.borrowerName === "string" && payload.borrowerName.trim()) {
    return payload.borrowerName.trim();
  }
  return null;
}

export function mapCustodyPrintEntries(
  custodyHistory: AssetDrilldownReport["custodyHistory"] = [],
  lifecycleEvents: AssetLifecycleEvent[] = []
): IndividualAssetCustodyEntry[] {
  const entries: IndividualAssetCustodyEntry[] = [];
  const seen = new Set<string>();

  for (const row of custodyHistory) {
    const holder = row.borrowerName?.trim();
    if (!holder) continue;
    const key = `borrow:${row.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({
      id: key,
      holderName: holder,
      custodyKind: "borrow",
      startedAt: formatIsoDay(row.borrowedAt),
      endedAt: formatIsoDay(row.returnedAt),
    });
  }

  for (const ev of lifecycleEvents) {
    if (ev.eventType !== "released" && ev.eventType !== "returned") continue;
    const holder = lifecycleHolderName(ev);
    if (!holder) continue;
    const payload = ev.payload ?? {};
    const kind =
      payload.custodyKind === "assignment" || payload.projectId
        ? payload.projectId
          ? "project"
          : "assignment"
        : payload.custodyKind === "borrow"
          ? "borrow"
          : "other";
    const key = `lifecycle:${ev.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({
      id: key,
      holderName: holder,
      custodyKind: kind,
      startedAt: formatIsoDay(ev.createdAt),
      endedAt: ev.eventType === "returned" ? formatIsoDay(ev.createdAt) : null,
    });
  }

  return entries.sort((a, b) => {
    const ta = a.startedAt ?? "";
    const tb = b.startedAt ?? "";
    if (ta !== tb) return ta.localeCompare(tb);
    return a.holderName.localeCompare(b.holderName);
  });
}