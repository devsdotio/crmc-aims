import { describe, expect, it } from "vitest";

import type { AssetLifecycleEvent } from "@/features/assets/client/assets-api";
import { mapCustodyPrintEntries } from "@/components/reports/print/individual/map-custody-print-entries";

describe("mapCustodyPrintEntries", () => {
  it("merges borrow log rows and lifecycle release/return into holder names", () => {
    const custodyHistory = [
      {
        id: "br-1",
        borrowerName: "Jane Doe",
        borrowedAt: "2025-06-01",
        returnedAt: "2025-06-10",
      },
    ] as NonNullable<
      Parameters<typeof mapCustodyPrintEntries>[0]
    >;

    const lifecycle = [
      {
        id: "ev-1",
        eventType: "released",
        createdAt: "2025-07-01T08:00:00.000Z",
        toHolder: "John Smith",
        payload: { custodyKind: "assignment", assignedToName: "John Smith" },
      },
    ] as unknown as AssetLifecycleEvent[];

    const entries = mapCustodyPrintEntries(custodyHistory, lifecycle);
    expect(entries).toHaveLength(2);
    expect(entries.map((e) => e.holderName).sort()).toEqual([
      "Jane Doe",
      "John Smith",
    ]);
    expect(entries.find((e) => e.holderName === "Jane Doe")?.endedAt).toBe(
      "Jun 10, 2025"
    );
  });

  it("skips lifecycle rows without a resolvable holder name", () => {
    const lifecycle = [
      {
        id: "ev-2",
        eventType: "released",
        createdAt: "2025-07-01T08:00:00.000Z",
        payload: {},
      },
    ] as unknown as AssetLifecycleEvent[];

    expect(mapCustodyPrintEntries([], lifecycle)).toHaveLength(0);
  });
});