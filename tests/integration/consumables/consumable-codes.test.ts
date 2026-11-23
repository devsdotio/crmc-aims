import { beforeEach, describe, expect, it } from "vitest";

import { ConsumableService } from "@/server/modules/consumables/consumable.service";
import { hasTestDatabase } from "../../setup/env";
import { resetTestDatabase } from "../../setup/db";
import { seedCoreFixtures, type TestFixtures } from "../../setup/fixtures";

const describeIntegration = hasTestDatabase ? describe : describe.skip;

const CON_CODE = /^CON-\d{4}-\d{4}$/;

describeIntegration("consumables / codes (integration)", () => {
  const consumables = new ConsumableService();
  let fx: TestFixtures;

  beforeEach(async () => {
    await resetTestDatabase();
    fx = await seedCoreFixtures();
  });

  it("allocates sequential CON codes without collision", async () => {
    const peeked = await consumables.peekNextItemCode(fx.actor.tenantId);
    expect(peeked.itemCode).toMatch(CON_CODE);

    const first = await consumables.create(
      {
        name: "Bond Paper",
        category: fx.consumableCategory,
        classification: "supply",
        unit: "ream",
        currentQty: 0,
        minThreshold: 5,
        location: "Store",
      },
      fx.actor
    );
    expect(first.itemCode).toBe(peeked.itemCode);

    const second = await consumables.create(
      {
        name: "Ink Cartridge",
        category: fx.consumableCategory,
        classification: "supply",
        unit: "pc",
        currentQty: 0,
        minThreshold: 2,
        location: "Store",
      },
      fx.actor
    );
    expect(second.itemCode).not.toBe(first.itemCode);
    expect(second.itemCode).toMatch(CON_CODE);
  });
});