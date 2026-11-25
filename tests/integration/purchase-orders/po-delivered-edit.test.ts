import { beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";

import { getDb } from "@/server/db";
import { assets, consumables, purchaseLots, stockMovements } from "@/server/db/schema";
import { ConsumableService } from "@/server/modules/consumables/consumable.service";
import {
  derivePONumber,
  PurchaseLotService,
} from "@/server/modules/purchase-lots/purchase-lot.service";
import { resolvePoMintedAssets } from "@/server/modules/purchase-lots/purchase-lot-delete-impact";
import { hasTestDatabase, resetTestDatabase } from "../../setup/db";
import {
  seedCoreFixtures,
  testPoPurpose,
  type TestFixtures,
} from "../../setup/fixtures";

const describeIntegration = hasTestDatabase ? describe : describe.skip;

describeIntegration("purchase orders / delivered line edit", () => {
  const pos = new PurchaseLotService();
  const consumableSvc = new ConsumableService();
  let fx: TestFixtures;

  beforeEach(async () => {
    await resetTestDatabase();
    fx = await seedCoreFixtures();
  });

  it("updates delivered supply qty, stock, and consumable on-hand", async () => {
    const purpose = testPoPurpose(fx.departmentName);
    const [lot] = await pos.createPurchaseOrder(
      {
        poDate: "2026-10-01",
        requestedBy: fx.actor.displayName,
        departmentId: fx.departmentId,
        supplierId: fx.supplierId,
        purpose,
        items: [
          {
            itemType: "consumable",
            name: "Delivered Edit Paper",
            category: fx.consumableCategory,
            classification: "supply",
            unit: "ream",
            location: "Store",
            quantity: 5,
            unitCost: 200,
            purpose,
          },
        ],
      },
      fx.actor
    );

    const delivered = await pos.updatePOStatus(
      lot.id,
      { status: "delivered" },
      fx.actor
    );
    expect(delivered.quantityRemaining).toBe(5);

    const edited = await pos.updatePurchaseOrder(
      lot.id,
      { quantity: 8, itemName: "Delivered Edit Paper (corrected)" },
      fx.actor
    );
    expect(edited.quantity).toBe(8);
    expect(edited.quantityRemaining).toBe(8);
    expect(edited.itemName).toBe("Delivered Edit Paper (corrected)");

    const db = getDb();
    const [item] = await db
      .select()
      .from(consumables)
      .where(eq(consumables.id, delivered.consumableId!));
    expect(Number(item.currentQty)).toBe(8);
    expect(item.name).toBe("Delivered Edit Paper (corrected)");

    const moves = await db
      .select()
      .from(stockMovements)
      .where(eq(stockMovements.purchaseLotId, lot.id));
    const restock = moves.find(
      (m) => m.direction === "in" && m.reason === "restock"
    );
    expect(Number(restock!.qty)).toBe(8);
  });

  it("updates delivered asset qty by minting additional units", async () => {
    const purpose = testPoPurpose(fx.departmentName);
    const [lot] = await pos.createPurchaseOrder(
      {
        poDate: "2026-10-02",
        requestedBy: fx.actor.displayName,
        departmentId: fx.departmentId,
        supplierId: fx.supplierId,
        purpose,
        items: [
          {
            itemType: "asset",
            name: "Delivered Edit Chair",
            category: fx.assetCategory,
            assignmentType: "borrowable",
            location: "Depot",
            quantity: 1,
            unitCost: 1200,
            purpose,
          },
        ],
      },
      fx.actor
    );

    await pos.updatePOStatus(lot.id, { status: "delivered" }, fx.actor);

    const updated = await pos.updatePurchaseOrder(
      lot.id,
      { quantity: 3 },
      fx.actor
    );
    expect(updated.quantity).toBe(3);

    const db = getDb();
    const [row] = await db
      .select()
      .from(purchaseLots)
      .where(
        and(eq(purchaseLots.id, lot.id), eq(purchaseLots.tenantId, fx.actor.tenantId))
      );
    const poNumber = derivePONumber(row.lotCode, row.reference);
    const units = await resolvePoMintedAssets(row, poNumber);
    expect(units.length).toBe(3);
  });

  it("rejects reducing delivered lot below issued quantity", async () => {
    const purpose = testPoPurpose(fx.departmentName);
    const [lot] = await pos.createPurchaseOrder(
      {
        poDate: "2026-10-03",
        requestedBy: fx.actor.displayName,
        departmentId: fx.departmentId,
        supplierId: fx.supplierId,
        purpose,
        items: [
          {
            itemType: "consumable",
            name: "Partial Issue Lot",
            category: fx.consumableCategory,
            classification: "supply",
            unit: "pcs",
            location: "Store",
            quantity: 10,
            unitCost: 50,
            purpose,
          },
        ],
      },
      fx.actor
    );

    const delivered = await pos.updatePOStatus(
      lot.id,
      { status: "delivered" },
      fx.actor
    );
    expect(delivered.quantityRemaining).toBe(10);

    await consumableSvc.releaseFromLot(
      {
        lotId: lot.id,
        code: delivered.lotCode,
        quantity: 4,
        departmentId: fx.departmentId,
        recipientName: "Test Desk",
      },
      fx.actor
    );

    await expect(
      pos.updatePurchaseOrder(lot.id, { quantity: 5 }, fx.actor)
    ).rejects.toThrow(/cannot be reduced/i);
  });

  it("propagates unit cost to every minted asset on a delivered asset line", async () => {
    const purpose = testPoPurpose(fx.departmentName);
    const [lot] = await pos.createPurchaseOrder(
      {
        poDate: "2026-10-04",
        requestedBy: fx.actor.displayName,
        departmentId: fx.departmentId,
        supplierId: fx.supplierId,
        purpose,
        items: [
          {
            itemType: "asset",
            name: "Cost Edit Printer",
            category: fx.assetCategory,
            assignmentType: "borrowable",
            location: "Depot",
            quantity: 2,
            unitCost: 1000,
            purpose,
          },
        ],
      },
      fx.actor
    );

    await pos.updatePOStatus(lot.id, { status: "delivered" }, fx.actor);
    await pos.updatePurchaseOrder(lot.id, { unitCost: 1500 }, fx.actor);

    const db = getDb();
    const [row] = await db
      .select()
      .from(purchaseLots)
      .where(eq(purchaseLots.id, lot.id));
    const poNumber = derivePONumber(row.lotCode, row.reference);
    const units = await resolvePoMintedAssets(row, poNumber);
    expect(units.length).toBe(2);

    const values = await db
      .select({ value: assets.value })
      .from(assets)
      .where(eq(assets.tenantId, fx.actor.tenantId));
    const mintedValues = values.filter((v) => Number(v.value) === 1500);
    expect(mintedValues.length).toBe(2);
  });
});