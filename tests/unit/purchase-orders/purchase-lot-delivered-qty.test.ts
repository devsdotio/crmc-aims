import { describe, expect, it } from "vitest";

import { computeDeliveredLotRemaining } from "@/lib/purchase-lot-delivered-qty";

describe("computeDeliveredLotRemaining", () => {
  it("keeps issued qty fixed when increasing received quantity", () => {
    const { nextRemaining, issuedQty } = computeDeliveredLotRemaining(10, 7, 12);
    expect(issuedQty).toBe(3);
    expect(nextRemaining).toBe(9);
  });

  it("blocks reducing below issued amount via minQuantity", () => {
    const { minQuantity } = computeDeliveredLotRemaining(10, 4, 8);
    expect(minQuantity).toBe(6);
  });

  it("allows full remaining when nothing issued", () => {
    const { nextRemaining } = computeDeliveredLotRemaining(5, 5, 8);
    expect(nextRemaining).toBe(8);
  });
});