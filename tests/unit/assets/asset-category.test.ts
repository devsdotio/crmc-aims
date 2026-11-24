import { describe, expect, it } from "vitest";

import {
  assetCategoryCodePrefix,
  resolveUniqueAssetCategoryCodePrefix,
} from "@/lib/asset-category";

describe("assetCategoryCodePrefix", () => {
  it("uses preset prefixes for known categories", () => {
    expect(assetCategoryCodePrefix("Computing")).toBe("CP");
    expect(assetCategoryCodePrefix("Transport")).toBe("TR");
    expect(assetCategoryCodePrefix("AV Equipment")).toBe("AV");
    expect(assetCategoryCodePrefix("Furniture")).toBe("FN");
  });

  it("derives initials from multi-word labels", () => {
    expect(assetCategoryCodePrefix("Lab Equipment")).toBe("LE");
  });

  it("falls back to first two letters for single-word labels", () => {
    expect(assetCategoryCodePrefix("Printers")).toBe("PR");
  });

  it("defaults when empty", () => {
    expect(assetCategoryCodePrefix("   ")).toBe("AS");
  });
});

describe("resolveUniqueAssetCategoryCodePrefix", () => {
  it("avoids PH collision between Photocopier and Poly Headset", () => {
    const peers = ["Photocopier", "Poly Headset"];
    const photocopier = resolveUniqueAssetCategoryCodePrefix(
      "Photocopier",
      peers
    );
    const poly = resolveUniqueAssetCategoryCodePrefix("Poly Headset", peers);
    expect(photocopier).not.toBe(poly);
    expect(photocopier).toBe("PH");
    expect(poly).toBe("POH");
  });

  it("is stable regardless of which category is requested", () => {
    const peers = ["Photocopier", "Poly Headset", "Printers"];
    const fromFirst = resolveUniqueAssetCategoryCodePrefix("Photocopier", peers);
    const fromLast = resolveUniqueAssetCategoryCodePrefix("Printers", peers);
    expect(fromFirst).toBe("PH");
    expect(fromLast).toBe("PR");
    expect(
      resolveUniqueAssetCategoryCodePrefix("Poly Headset", peers)
    ).toBe("POH");
  });

  it("keeps computing preset when alone", () => {
    expect(
      resolveUniqueAssetCategoryCodePrefix("Computing", ["Transport"])
    ).toBe("CP");
  });
});