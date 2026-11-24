import { resolveUniqueAssetCategoryCodePrefix } from "@/lib/asset-category";

export type ParsedAssetCode = { prefix: string; seq: number };

/** `PREFIX-NNN` asset codes (2–6 char prefix). */
export function parseSequentialAssetCode(code: string): ParsedAssetCode | null {
  const trimmed = code.trim().toUpperCase();
  const m = trimmed.match(/^([A-Z0-9]{2,6})-(\d+)$/);
  if (!m) return null;
  const seq = Number(m[2]);
  if (!Number.isFinite(seq) || seq <= 0) return null;
  return { prefix: m[1], seq };
}

export function padAssetCodeSeq(n: number, width = 3): string {
  return String(n).padStart(width, "0");
}

export function formatAssetCode(prefix: string, seq: number): string {
  return `${prefix.toUpperCase()}-${padAssetCodeSeq(seq)}`;
}

export function buildCategoryPrefixMap(
  categoryNames: readonly string[]
): Map<string, string> {
  const unique = [
    ...new Set(categoryNames.map((n) => n.trim()).filter(Boolean)),
  ];
  const map = new Map<string, string>();
  for (const name of unique) {
    const prefix = resolveUniqueAssetCategoryCodePrefix(name, unique);
    map.set(name.trim().toLowerCase(), prefix);
  }
  return map;
}

export type AssetCodeRepairPlanInput = {
  id: string;
  category: string;
  assetCode: string;
  createdAt?: Date | string | null;
};

export type AssetCodeRepairPlanRow = {
  assetId: string;
  category: string;
  oldCode: string;
  newCode: string;
  expectedPrefix: string;
  oldPrefix: string;
};

/**
 * Assets whose code prefix does not match the tenant-unique prefix for their category.
 * New codes use the next free slot under the correct prefix (oldest assets first).
 */
/** Prefixes used by assets in more than one category (case-insensitive). */
export function findCollidingAssetCodePrefixes(
  assets: readonly AssetCodeRepairPlanInput[]
): Set<string> {
  const byPrefix = new Map<string, Set<string>>();
  for (const asset of assets) {
    const parsed = parseSequentialAssetCode(asset.assetCode);
    if (!parsed) continue;
    const cat = asset.category.trim().toLowerCase();
    const set = byPrefix.get(parsed.prefix) ?? new Set<string>();
    set.add(cat);
    byPrefix.set(parsed.prefix, set);
  }
  const colliding = new Set<string>();
  for (const [prefix, categories] of byPrefix) {
    if (categories.size > 1) colliding.add(prefix);
  }
  return colliding;
}

export type PlanAssetCodePrefixRepairsOptions = {
  /** When true, only repair codes under prefixes shared by multiple categories. */
  collisionsOnly?: boolean;
};

export function planAssetCodePrefixRepairs(
  assets: readonly AssetCodeRepairPlanInput[],
  categoryNames: readonly string[],
  options?: PlanAssetCodePrefixRepairsOptions
): AssetCodeRepairPlanRow[] {
  const prefixByCategory = buildCategoryPrefixMap(categoryNames);
  const allCategoryKeys = [
    ...new Set(
      [
        ...categoryNames.map((n) => n.trim()).filter(Boolean),
        ...assets.map((a) => a.category.trim()).filter(Boolean),
      ].map((n) => n.toLowerCase())
    ),
  ].map((key) => {
    const fromAsset = assets.find((a) => a.category.trim().toLowerCase() === key);
    return fromAsset?.category.trim() ?? key;
  });

  for (const name of allCategoryKeys) {
    const key = name.trim().toLowerCase();
    if (!prefixByCategory.has(key)) {
      prefixByCategory.set(
        key,
        resolveUniqueAssetCategoryCodePrefix(name, allCategoryKeys)
      );
    }
  }

  const collidingPrefixes = options?.collisionsOnly
    ? findCollidingAssetCodePrefixes(assets)
    : null;

  const mismatched: AssetCodeRepairPlanInput[] = [];
  for (const asset of assets) {
    const catKey = asset.category.trim().toLowerCase();
    const expected = prefixByCategory.get(catKey);
    if (!expected) continue;
    const parsed = parseSequentialAssetCode(asset.assetCode);
    if (!parsed) continue;
    if (parsed.prefix === expected) continue;
    if (collidingPrefixes && !collidingPrefixes.has(parsed.prefix)) continue;
    mismatched.push(asset);
  }

  const occupiedByPrefix = new Map<string, Set<number>>();
  for (const asset of assets) {
    const catKey = asset.category.trim().toLowerCase();
    const expected = prefixByCategory.get(catKey);
    if (!expected) continue;
    const parsed = parseSequentialAssetCode(asset.assetCode);
    if (!parsed || parsed.prefix !== expected) continue;
    const set = occupiedByPrefix.get(expected) ?? new Set<number>();
    set.add(parsed.seq);
    occupiedByPrefix.set(expected, set);
  }

  const byCategory = new Map<string, AssetCodeRepairPlanInput[]>();
  for (const asset of mismatched) {
    const key = asset.category.trim().toLowerCase();
    const list = byCategory.get(key) ?? [];
    list.push(asset);
    byCategory.set(key, list);
  }

  const repairs: AssetCodeRepairPlanRow[] = [];

  for (const [, group] of byCategory) {
    group.sort((a, b) => {
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (ta !== tb) return ta - tb;
      return a.assetCode.localeCompare(b.assetCode);
    });

    const catKey = group[0].category.trim().toLowerCase();
    const expectedPrefix = prefixByCategory.get(catKey)!;
    const occupied = occupiedByPrefix.get(expectedPrefix) ?? new Set<number>();

    for (const asset of group) {
      const parsed = parseSequentialAssetCode(asset.assetCode);
      if (!parsed) continue;
      let seq = parsed.seq;
      if (occupied.has(seq)) {
        seq = 1;
        while (occupied.has(seq)) seq += 1;
      }
      occupied.add(seq);
      repairs.push({
        assetId: asset.id,
        category: asset.category,
        oldCode: asset.assetCode,
        newCode: formatAssetCode(expectedPrefix, seq),
        expectedPrefix,
        oldPrefix: parsed.prefix,
      });
    }

    occupiedByPrefix.set(expectedPrefix, occupied);
  }

  return repairs.sort((a, b) =>
    a.oldCode.localeCompare(b.oldCode, undefined, { sensitivity: "base" })
  );
}