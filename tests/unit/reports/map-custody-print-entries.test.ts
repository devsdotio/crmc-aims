import { describe, expect, it } from "vitest";

import { mapCustodyPrintEntries } from "@/components/reports/print/individual/map-custody-print-entries";

describe("mapCustodyPrintEntries", () => {
  it("emits one chronological row per borrow log with labels and department", () => {
    const custodyHistory = [
      {
        id: "br-2",
        logCode: "BL-2",
        borrowerName: "Jane Doe",
        borrowerEmail: "",
        department: "CE (Civil Engineering)",
        custodyKind: "borrow" as const,
        purpose: "",
        status: "returned",
        borrowedAt: "2025-07-01T08:00:00.000Z",
        expectedReturnDate: "2025-07-10",
        returnedAt: "2025-07-09T08:00:00.000Z",
      },
      {
        id: "br-1",
        logCode: "BL-1",
        borrowerName: "John Smith",
        borrowerEmail: "",
        department: "IT Department",
        custodyKind: "assignment" as const,
        purpose: "",
        status: "returned",
        borrowedAt: "2025-06-01T08:00:00.000Z",
        expectedReturnDate: null,
        returnedAt: "2025-06-10T08:00:00.000Z",
      },
    ];

    const entries = mapCustodyPrintEntries(custodyHistory, {
      assignmentType: "assignable",
    });
    expect(entries).toHaveLength(2);
    expect(entries[0].holderName).toBe("Jane Doe");
    expect(entries[0].personLabel).toBe("Received by");
    expect(entries[1].holderName).toBe("John Smith");
    expect(entries[1].personLabel).toBe("Assign to");
    expect(entries[1].department).toBe("IT Department");
  });

  it("infers assignment label from asset type when custody kind is missing on legacy rows", () => {
    const entries = mapCustodyPrintEntries(
      [
        {
          id: "legacy",
          logCode: "BL-9",
          borrowerName: "Alex Tan",
          borrowerEmail: "",
          department: "Registrar",
          purpose: "",
          status: "active",
          borrowedAt: "2025-08-01T08:00:00.000Z",
          expectedReturnDate: null,
          returnedAt: null,
        },
      ],
      { assignmentType: "assignable" }
    );
    expect(entries[0]?.personLabel).toBe("Assign to");
  });
});