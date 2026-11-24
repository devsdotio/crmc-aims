import { describe, expect, it } from "vitest";

import { planAssetCodePrefixRepairs } from "@/lib/asset-code-prefix-repair";

describe("planAssetCodePrefixRepairs", () => {
  it("leaves correctly prefixed assets untouched", () => {
    const categories = ["Photocopier", "Poly Headset"];
    const plans = planAssetCodePrefixRepairs(
      [
        {
          id: "a1",
          category: "Photocopier",
          assetCode: "PH-001",
          createdAt: "2026-01-01",
        },
      ],
      categories
    );
    expect(plans).toHaveLength(0);
  });

  it("moves Poly Headset off shared PH prefix to POH", () => {
    const categories = ["Photocopier", "Poly Headset"];
    const plans = planAssetCodePrefixRepairs(
      [
        {
          id: "a1",
          category: "Photocopier",
          assetCode: "PH-001",
          createdAt: "2026-01-01",
        },
        {
          id: "a2",
          category: "Poly Headset",
          assetCode: "PH-002",
          createdAt: "2026-01-02",
        },
      ],
      categories
    );
    expect(plans).toHaveLength(1);
    expect(plans[0]).toMatchObject({
      assetId: "a2",
      oldCode: "PH-002",
      newCode: "POH-002",
      expectedPrefix: "POH",
    });
  });

  it("skips non-sequential legacy codes", () => {
    const plans = planAssetCodePrefixRepairs(
      [
        {
          id: "x",
          category: "Poly Headset",
          assetCode: "10012026",
        },
      ],
      ["Poly Headset"]
    );
    expect(plans).toHaveLength(0);
  });

  it("collisions-only skips wrong prefix on a single category", () => {
    const plans = planAssetCodePrefixRepairs(
      [
        {
          id: "x",
          category: "System Unit/CPU",
          assetCode: "CP-001",
        },
      ],
      ["System Unit/CPU", "Computing"],
      { collisionsOnly: true }
    );
    expect(plans).toHaveLength(0);
  });

  it("collisions-only repairs secondary categories on shared PH", () => {
    const plans = planAssetCodePrefixRepairs(
      [
        { id: "a1", category: "Photocopier", assetCode: "PH-001" },
        { id: "a2", category: "Poly Headset", assetCode: "PH-002" },
      ],
      ["Photocopier", "Poly Headset"],
      { collisionsOnly: true }
    );
    expect(plans).toHaveLength(1);
    expect(plans[0].newCode).toBe("POH-002");
  });
});