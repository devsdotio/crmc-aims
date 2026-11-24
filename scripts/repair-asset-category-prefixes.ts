/**
 * One-off repair: asset codes on the wrong category prefix (e.g. PH-002 on Poly Headset).
 *
 * Dry-run (default, shared-prefix collisions only):
 *   npm run repair:asset-prefixes
 *
 * Apply changes:
 *   npm run repair:asset-prefixes -- --write
 *
 * Also re-align every code that no longer matches its category prefix:
 *   npm run repair:asset-prefixes -- --all-mismatched [--write]
 *
 * Optional tenant / categories (comma-separated, case-insensitive):
 *   npm run repair:asset-prefixes -- --tenant=<uuid> --categories="Poly Headset"
 */
import { loadEnvConfig } from "@next/env";
import postgres from "postgres";

import { planAssetCodePrefixRepairs } from "../src/lib/asset-code-prefix-repair";

loadEnvConfig(process.cwd());

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const args = process.argv.slice(2);
const write = args.includes("--write");
const collisionsOnly = !args.includes("--all-mismatched");
const tenantArg = args.find((a) => a.startsWith("--tenant="));
const tenantFilter = tenantArg?.split("=")[1]?.trim() || null;
const categoriesArg = args.find((a) => a.startsWith("--categories="));
const categoryFilter = categoriesArg
  ? categoriesArg
      .split("=")[1]
      ?.split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean) ?? []
  : null;

type AssetRow = {
  id: string;
  tenant_id: string;
  category: string;
  asset_code: string;
  created_at: Date;
};

type CategoryRow = { tenant_id: string; name: string };

const sql = postgres(databaseUrl, { max: 1 });

function tempCode(assetId: string): string {
  return `MIG-${assetId.replace(/-/g, "").slice(0, 20).toUpperCase()}`;
}

async function loadTenantIds(): Promise<string[]> {
  if (tenantFilter) return [tenantFilter];
  const rows = await sql<{ tenant_id: string }[]>`
    select distinct tenant_id from assets order by tenant_id
  `;
  return rows.map((r) => r.tenant_id);
}

async function repairTenant(tenantId: string): Promise<number> {
  const categoryRows = await sql<CategoryRow[]>`
    select tenant_id, name
    from categories
    where tenant_id = ${tenantId} and type = 'asset'
    order by name
  `;

  const assetRows = await sql<AssetRow[]>`
    select id, tenant_id, category, asset_code, created_at
    from assets
    where tenant_id = ${tenantId}
    order by created_at
  `;

  const categoryNames = [
    ...new Set([
      ...categoryRows.map((r) => r.name),
      ...assetRows.map((r) => r.category),
    ]),
  ];

  let plans = planAssetCodePrefixRepairs(
    assetRows.map((r) => ({
      id: r.id,
      category: r.category,
      assetCode: r.asset_code,
      createdAt: r.created_at,
    })),
    categoryNames,
    { collisionsOnly }
  );

  if (categoryFilter && categoryFilter.length > 0) {
    plans = plans.filter((p) =>
      categoryFilter.includes(p.category.trim().toLowerCase())
    );
  }

  if (plans.length === 0) {
    console.log(`  tenant ${tenantId}: nothing to repair`);
    return 0;
  }

  console.log(`  tenant ${tenantId}: ${plans.length} asset(s) to repair`);
  for (const row of plans) {
    console.log(
      `    ${row.oldCode} → ${row.newCode}  (${row.category}, id=${row.assetId})`
    );
  }

  if (!write) return plans.length;

  await sql.begin(async (tx) => {
    for (const row of plans) {
      const mig = tempCode(row.assetId);
      await tx`
        update assets
        set asset_code = ${mig}, updated_at = now()
        where id = ${row.assetId} and tenant_id = ${tenantId}
      `;
    }

    for (const row of plans) {
      await tx`
        update assets
        set asset_code = ${row.newCode}, updated_at = now()
        where id = ${row.assetId} and tenant_id = ${tenantId}
      `;
      await tx`
        update maintenance_logs
        set asset_code = ${row.newCode}
        where asset_id = ${row.assetId} and tenant_id = ${tenantId}
      `;
      await tx`
        update borrow_transactions
        set asset_code = ${row.newCode}
        where asset_id = ${row.assetId} and tenant_id = ${tenantId}
      `;
      await tx`
        update project_asset_assignments
        set asset_code = ${row.newCode}
        where asset_id = ${row.assetId} and tenant_id = ${tenantId}
      `;
    }
  });

  console.log(`  tenant ${tenantId}: applied ${plans.length} rename(s)`);
  return plans.length;
}

async function main() {
  console.log(
    write
      ? "Repair asset category prefixes (WRITE mode)"
      : "Repair asset category prefixes (dry-run — pass --write to apply)"
  );
  console.log(
    collisionsOnly
      ? "Scope: shared prefixes across categories only (use --all-mismatched for full realign)."
      : "Scope: all assets whose code prefix differs from the category prefix map."
  );

  const tenants = await loadTenantIds();
  if (tenants.length === 0) {
    console.log("No assets found.");
    return;
  }

  let total = 0;
  for (const tenantId of tenants) {
    total += await repairTenant(tenantId);
  }

  if (total === 0) {
    console.log("\nAll asset codes match their category prefixes.");
  } else if (!write) {
    console.log(
      `\n${total} rename(s) planned. Re-run with --write to apply. Reprint QR labels for changed codes.`
    );
  } else {
    console.log(
      `\nDone. ${total} code(s) updated. Reprint QR labels for any renamed assets.`
    );
  }
}

void main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await sql.end();
  });