import { describe, expect, it } from "vitest";

import { listConsumablesQuerySchema } from "@/server/modules/consumables/consumable.validation";

describe("listConsumablesQuerySchema", () => {
  it("accepts pagination, sort, and multi class filters", () => {
    const parsed = listConsumablesQuerySchema.parse({
      page: "2",
      limit: "50",
      sortBy: "name",
      stockLevel: "low",
      search: "bond",
      categoryClasses: ["Office", "Janitorial"],
    });
    expect(parsed.page).toBe(2);
    expect(parsed.limit).toBe(50);
    expect(parsed.sortBy).toBe("name");
    expect(parsed.categoryClasses).toEqual(["Office", "Janitorial"]);
  });
});