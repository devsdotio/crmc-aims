import { describe, expect, it, beforeEach, vi } from "vitest";
import {
  WHATS_NEW_REGISTRY,
  getFeatureById,
  LATEST_FEATURE,
} from "@/features/whats-new/registry";
import {
  PROJECT_SHEET_SPOTLIGHT_STEPS,
  SHEET_SPOTLIGHT_STEPS,
} from "@/features/whats-new/sheet-spotlight-tour";
import {
  isFeatureSeen,
  markFeatureSeen,
  markAllFeaturesSeen,
  resetSeenFeatures,
  getUnseenFeaturesCount,
  getUnseenNewFeaturesCount,
  hasUnseenNewFeatures,
  WHATS_NEW_SEEN_KEY,
} from "@/features/whats-new/storage";

describe("WhatsNew Feature Registry", () => {
  it("contains registered platform updates", () => {
    expect(WHATS_NEW_REGISTRY.length).toBeGreaterThanOrEqual(1);
  });

  it("includes the latest project accounting, print layout, and search release", () => {
    const feature = getFeatureById("projects-accounting-audit-v1-4");
    expect(feature).toBeDefined();
    expect(feature?.category).toBe("Projects");
    expect(feature?.isNew).toBe(true);
    expect(feature?.tourId).toBe("projects-sheet");
    expect(feature?.steps.length).toBe(4);
  });

  it("includes reports priority hub and disbursements pagination release", () => {
    const feature = getFeatureById("reports-visual-disbursements-v1-3-1");
    expect(feature).toBeDefined();
    expect(feature?.category).toBe("Reports");
    expect(feature?.isNew).toBe(false);
    expect(feature?.steps.length).toBe(2);
  });

  it("archives the previous supplies and materials UI release", () => {
    const feature = getFeatureById("supplies-materials-portal-v1-3");
    expect(feature).toBeDefined();
    expect(feature?.category).toBe("Requests");
    expect(feature?.isNew).toBe(false);
    expect(feature?.steps.length).toBe(4);
  });

  it("includes the asset sheet button layout feature", () => {
    const feature = getFeatureById("asset-sheet-button-layout");
    expect(feature).toBeDefined();
    expect(feature?.title).toContain("Sticky Action Bar");
    expect(feature?.steps.length).toBe(5);
    expect(feature?.isNew).toBe(false);
  });

  it("returns undefined for non-existent feature IDs", () => {
    expect(getFeatureById("non-existent-feature-id")).toBeUndefined();
  });

  it("has valid steps with highlights for all registered features", () => {
    for (const feature of WHATS_NEW_REGISTRY) {
      expect(feature.id).toBeTruthy();
      expect(feature.title).toBeTruthy();
      expect(feature.steps.length).toBeGreaterThan(0);
      for (const step of feature.steps) {
        expect(step.title).toBeTruthy();
        expect(step.description).toBeTruthy();
        expect(step.highlights.length).toBeGreaterThan(0);
      }
    }
  });

  it("defines the latest feature", () => {
    expect(LATEST_FEATURE).toBe(WHATS_NEW_REGISTRY[0]);
  });
});

describe("WhatsNew Storage & Seen State", () => {
  const store: Record<string, string> = {};

  beforeEach(() => {
    for (const k in store) delete store[k];
    const mockStorage = {
      getItem: (key: string) => store[key] ?? null,
      setItem: (key: string, value: string) => {
        store[key] = value;
      },
      removeItem: (key: string) => {
        delete store[key];
      },
    };
    vi.stubGlobal("window", { localStorage: mockStorage });
    vi.stubGlobal("localStorage", mockStorage);
  });

  it("identifies unseen feature by default", () => {
    expect(isFeatureSeen("asset-sheet-button-layout")).toBe(false);
  });

  it("marks a feature as seen", () => {
    markFeatureSeen("asset-sheet-button-layout");
    expect(isFeatureSeen("asset-sheet-button-layout")).toBe(true);
  });

  it("calculates unseen feature count correctly", () => {
    const total = WHATS_NEW_REGISTRY.length;
    expect(getUnseenFeaturesCount()).toBe(total);

    markFeatureSeen("asset-sheet-button-layout");
    expect(getUnseenFeaturesCount()).toBe(total - 1);
  });

  it("detects unseen new features and removes badge after viewing", () => {
    // Before viewing: unseen new features exist
    expect(hasUnseenNewFeatures()).toBe(true);
    expect(getUnseenNewFeaturesCount()).toBe(1);

    // Viewing an older archived feature does not clear the new-release badge
    markFeatureSeen("asset-sheet-button-layout");
    expect(hasUnseenNewFeatures()).toBe(true);
    expect(getUnseenNewFeaturesCount()).toBe(1);

    // After viewing the latest new feature (e.g. via tour or dialog)
    markFeatureSeen("projects-accounting-audit-v1-4");
    expect(hasUnseenNewFeatures()).toBe(false);
    expect(getUnseenNewFeaturesCount()).toBe(0);
  });

  it("marks all features as seen", () => {
    markAllFeaturesSeen();
    expect(getUnseenFeaturesCount()).toBe(0);
    expect(hasUnseenNewFeatures()).toBe(false);
    for (const feature of WHATS_NEW_REGISTRY) {
      expect(isFeatureSeen(feature.id)).toBe(true);
    }
  });

  it("resets seen features properly", () => {
    markAllFeaturesSeen();
    expect(getUnseenFeaturesCount()).toBe(0);
    expect(hasUnseenNewFeatures()).toBe(false);

    resetSeenFeatures();
    expect(getUnseenFeaturesCount()).toBe(WHATS_NEW_REGISTRY.length);
    expect(hasUnseenNewFeatures()).toBe(true);
  });
});

describe("Quick Tour Spotlight Steps", () => {
  it("provides valid steps for both Projects Sheet and Asset Sheet tours", () => {
    expect(PROJECT_SHEET_SPOTLIGHT_STEPS.length).toBeGreaterThanOrEqual(4);
    expect(SHEET_SPOTLIGHT_STEPS.length).toBeGreaterThanOrEqual(4);

    for (const step of [...PROJECT_SHEET_SPOTLIGHT_STEPS, ...SHEET_SPOTLIGHT_STEPS]) {
      expect(step.target).toBeTruthy();
      expect(step.title).toBeTruthy();
      expect(step.whyChanged).toBeTruthy();
      expect(step.benefits.length).toBeGreaterThan(0);
    }
  });
});
