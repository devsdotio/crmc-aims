/**
 * Asset code prefix helpers (`{PREFIX}-{NNN}`).
 * Presets cover legacy labels; other categories get candidates with
 * tenant-wide disambiguation so two categories never share one prefix.
 */

const PRESET_PREFIXES: Record<string, string> = {
  transport: "TR",
  computing: "CP",
  av: "AV",
  "av equipment": "AV",
  furniture: "FN",
};

function normalizeCategoryKey(category: string): string {
  return category.trim().toLowerCase();
}

function tokenize(category: string): string[] {
  return normalizeCategoryKey(category)
    .replace(/[^a-z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function compactAlnum(category: string): string {
  return normalizeCategoryKey(category).replace(/[^a-z0-9]/g, "");
}

function pushCandidate(seen: Set<string>, out: string[], raw: string): void {
  const p = raw.replace(/[^A-Z0-9]/gi, "").toUpperCase();
  if (p.length < 2 || p.length > 6 || seen.has(p)) return;
  seen.add(p);
  out.push(p);
}

/**
 * Prefix suggestions for one category, shortest first.
 * Used with {@link resolveUniqueAssetCategoryCodePrefix} for tenant uniqueness.
 */
export function assetCategoryCodePrefixCandidates(category: string): string[] {
  const key = normalizeCategoryKey(category);
  const seen = new Set<string>();
  const out: string[] = [];

  if (PRESET_PREFIXES[key]) {
    pushCandidate(seen, out, PRESET_PREFIXES[key]);
  }

  const words = tokenize(category);
  const compact = compactAlnum(category);

  if (words.length === 1 && words[0]) {
    const w = words[0];
    for (let len = 2; len <= Math.min(6, w.length); len++) {
      pushCandidate(seen, out, w.slice(0, len));
    }
  }

  if (words.length >= 2) {
    const initials = words.map((w) => w[0] ?? "").join("");
    for (let len = 2; len <= Math.min(6, initials.length); len++) {
      pushCandidate(seen, out, initials.slice(0, len));
    }

    const first = words[0];
    if (first.length >= 2) {
      pushCandidate(seen, out, first.slice(0, 2) + initials.slice(1));
    }

    for (let i = 1; i < words.length; i++) {
      const part = words[i];
      pushCandidate(
        seen,
        out,
        (first[0] ?? "") + (part[0] ?? "") + (part[1] ?? "")
      );
    }

    const last = words.at(-1)!;
    pushCandidate(seen, out, initials + (last[1] ?? ""));
    pushCandidate(seen, out, initials + (last[2] ?? ""));
  }

  for (let len = 2; len <= Math.min(6, compact.length); len++) {
    pushCandidate(seen, out, compact.slice(0, len));
  }

  if (out.length === 0) {
    pushCandidate(seen, out, "AS");
  }

  return out;
}

/** Default single-category prefix (first candidate — may collide across categories). */
export function assetCategoryCodePrefix(category: string): string {
  if (!category.trim()) return "AS";
  const key = normalizeCategoryKey(category);
  if (PRESET_PREFIXES[key]) return PRESET_PREFIXES[key];
  return assetCategoryCodePrefixCandidates(category)[0] ?? "AS";
}

function fallbackPrefix(category: string, occupied: Set<string>): string {
  const base = compactAlnum(category).slice(0, 4).toUpperCase() || "AS";
  for (let n = 2; n < 100; n++) {
    const suffix = String(n);
    const stem = base.slice(0, Math.max(2, 6 - suffix.length));
    const candidate = `${stem}${suffix}`;
    if (!occupied.has(candidate)) return candidate;
  }
  return `X${Date.now().toString(36).slice(-5).toUpperCase()}`;
}

/**
 * Assign unique prefixes across all asset categories in a tenant.
 * Stable: alphabetical category order, shortest available candidate wins.
 */
export function resolveUniqueAssetCategoryCodePrefix(
  categoryName: string,
  peerCategoryNames: readonly string[]
): string {
  const targetKey = normalizeCategoryKey(categoryName);
  const allNames = [
    ...new Set(
      [categoryName, ...peerCategoryNames]
        .map((n) => n.trim())
        .filter(Boolean)
    ),
  ].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));

  const assignedByKey = new Map<string, string>();
  const occupied = new Set<string>();

  for (const name of allNames) {
    const key = normalizeCategoryKey(name);
    let picked: string | null = null;
    for (const candidate of assetCategoryCodePrefixCandidates(name)) {
      if (!occupied.has(candidate)) {
        picked = candidate;
        break;
      }
    }
    if (!picked) {
      picked = fallbackPrefix(name, occupied);
    }
    assignedByKey.set(key, picked);
    occupied.add(picked);
  }

  return assignedByKey.get(targetKey) ?? assetCategoryCodePrefix(categoryName);
}