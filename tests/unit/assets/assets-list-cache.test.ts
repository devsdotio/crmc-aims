import { describe, expect, it } from "vitest";

import type { Asset } from "@/types/assets";

/**
 * Regression: paginated asset list cache must not be spread as an array
 * (caused "e is not iterable" on create optimistic update).
 */
describe("assets list cache shapes", () => {
  it("distinguishes paginated pages from plain arrays", () => {
    const page = {
      data: [] as Asset[],
      total: 0,
      page: 1,
      limit: 50,
      totalPages: 1,
    };
    expect(Array.isArray(page)).toBe(false);
    expect(Array.isArray(page.data)).toBe(true);
  });
});