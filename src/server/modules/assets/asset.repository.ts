import { and, asc, count, desc, eq, ilike, inArray, isNull, ne, or, sql } from "drizzle-orm";

import { getDb } from "@/server/db";
import type { DbSession } from "@/server/db/transaction";
import { getTenantContext } from "@/server/shared/tenant-context";
import {
  assets,
  borrowTransactions,
  projectAssetAssignments,
  type AssetRow,
  type NewAssetRow,
} from "@/server/db/schema";

import type { IAssetRepository, ListAssetsFilters } from "./asset.types";

/**
 * List projection: skips bulky `maintenance_history` JSONB (detail/mutations only).
 */
const assetListColumns = {
  id: assets.id,
  tenantId: assets.tenantId,
  assetCode: assets.assetCode,
  name: assets.name,
  category: assets.category,
  classification: assets.classification,
  unit: assets.unit,
  status: assets.status,
  assignmentType: assets.assignmentType,
  modelId: assets.modelId,
  serialNumber: assets.serialNumber,
  location: assets.location,
  currentHolder: assets.currentHolder,
  reservedForRequestId: assets.reservedForRequestId,
  department: assets.department,
  purchaseDate: assets.purchaseDate,
  value: assets.value,
  supplierId: assets.supplierId,
  imageUrl: assets.imageUrl,
    notes: assets.notes,
    isSandbox: assets.isSandbox,
    lastUpdated: assets.lastUpdated,
    createdAt: assets.createdAt,
    updatedAt: assets.updatedAt,
  } as const;

function withEmptyMaintenanceHistory(
  row: Omit<AssetRow, "maintenanceHistory">
): AssetRow {
  return { ...row, maintenanceHistory: [] };
}

/**
 * Data-access only. No validation, no DTO mapping, no domain rules.
 * Methods accept optional `db` so multi-step ops can share a transaction.
 */
export class AssetRepository implements IAssetRepository {
  private db(session?: DbSession) {
    return session ?? getDb();
  }

  async getCategoryDistribution(
    session?: DbSession,
    tenantId?: string
  ): Promise<{ category: string; count: number }[]> {
    const db = this.db(session);
    const resolvedTenantId = tenantId ?? getTenantContext()?.tenantId;
    const conditions = resolvedTenantId ? [eq(assets.tenantId, resolvedTenantId)] : [];

    const base = db
      .select({
        category: assets.category,
        value: count(),
      })
      .from(assets);

    const rows = conditions.length > 0 
      ? await base.where(and(...conditions)).groupBy(assets.category)
      : await base.groupBy(assets.category);

    return rows.map((r) => ({
      category: r.category,
      count: Number(r.value),
    }));
  }

  async countAssigned(session?: DbSession, tenantId?: string): Promise<number> {
    const db = this.db(session);
    const resolvedTenantId = tenantId ?? getTenantContext()?.tenantId;
    
    const conditions = [
      eq(assets.assignmentType, "assignable"),
      or(
        sql`${assets.currentHolder} IS NOT NULL`,
        sql`exists (
          select 1 from ${projectAssetAssignments}
          where ${projectAssetAssignments.assetId} = ${assets.id}
            and ${projectAssetAssignments.status} = 'assigned'
        )`
      ),
    ];
    if (resolvedTenantId) {
      conditions.push(eq(assets.tenantId, resolvedTenantId));
    }

    const [row] = await db
      .select({ val: count() })
      .from(assets)
      .where(and(...conditions));
    return Number(row?.val ?? 0);
  }

  async countByType(
    type: "borrowable" | "assignable" | "fixed",
    session?: DbSession,
    tenantId?: string
  ): Promise<number> {
    const db = this.db(session);
    const resolvedTenantId = tenantId ?? getTenantContext()?.tenantId;
    
    const conditions = [eq(assets.assignmentType, type)];
    if (resolvedTenantId) {
      conditions.push(eq(assets.tenantId, resolvedTenantId));
    }

    const [row] = await db
      .select({ val: count() })
      .from(assets)
      .where(and(...conditions));
    return Number(row?.val ?? 0);
  }

  private listConditions(filters: ListAssetsFilters | undefined, tenantId?: string) {
    const resolvedTenantId = tenantId ?? getTenantContext()?.tenantId;
    const conditions = [];

    if (resolvedTenantId) {
      conditions.push(eq(assets.tenantId, resolvedTenantId));
    }

    if (filters?.statuses && filters.statuses.length > 0) {
      conditions.push(inArray(assets.status, filters.statuses as AssetRow["status"][]));
    } else if (filters?.status) {
      conditions.push(eq(assets.status, filters.status));
    }
    if (filters?.modelId) {
      conditions.push(eq(assets.modelId, filters.modelId));
    }
    if (filters?.categories && filters.categories.length > 0) {
      conditions.push(inArray(assets.category, filters.categories));
    } else if (filters?.category?.trim()) {
      conditions.push(eq(assets.category, filters.category.trim()));
    }
    if (filters?.classifications && filters.classifications.length > 0) {
      const classMatches = filters.classifications.map(
        (className) =>
          sql`lower(trim(${assets.classification})) = ${className.trim().toLowerCase()}`
      );
      conditions.push(or(...classMatches)!);
    } else if (filters?.classification?.trim()) {
      conditions.push(
        sql`lower(${assets.classification}) = ${filters.classification.trim().toLowerCase()}`
      );
    }
    if (filters?.assignmentType) {
      conditions.push(eq(assets.assignmentType, filters.assignmentType));
    }
    if (filters?.availableOnly) {
      conditions.push(eq(assets.status, "active"));
      conditions.push(ne(assets.assignmentType, "fixed"));
      conditions.push(isNull(assets.currentHolder));
      conditions.push(
        sql`not exists (
          select 1 from ${projectAssetAssignments}
          where ${projectAssetAssignments.assetId} = ${assets.id}
            and ${projectAssetAssignments.status} = 'assigned'
        )`
      );
      conditions.push(
        sql`not exists (
          select 1 from ${borrowTransactions}
          where ${borrowTransactions.assetId} = ${assets.id}
            and ${borrowTransactions.status} = 'active'
        )`
      );
    }
    if (filters?.departmentHeldId) {
      conditions.push(
        sql`exists (
          select 1 from ${borrowTransactions}
          where ${borrowTransactions.assetId} = ${assets.id}
            and ${borrowTransactions.status} = 'active'
            and ${borrowTransactions.departmentId} = ${filters.departmentHeldId}
            and ${borrowTransactions.projectId} is null
        )`
      );
    }
    if (filters?.search?.trim()) {
      const q = `%${filters.search.trim()}%`;
      conditions.push(
        filters.borrowerSafeSearch
          ? or(
              ilike(assets.assetCode, q),
              ilike(assets.name, q),
              ilike(assets.location, q),
              ilike(assets.category, q),
              ilike(assets.classification, q)
            )!
          : or(
              ilike(assets.assetCode, q),
              ilike(assets.name, q),
              ilike(assets.serialNumber, q),
              ilike(assets.location, q),
              ilike(assets.currentHolder, q),
              ilike(assets.category, q),
              ilike(assets.classification, q)
            )!
      );
    }

    return conditions.length > 0 ? and(...conditions) : undefined;
  }

  async countGroupedByAssignmentType(
    filters: ListAssetsFilters | undefined,
    session?: DbSession,
    tenantId?: string
  ): Promise<Record<"borrowable" | "assignable" | "fixed", number>> {
    const db = this.db(session);
    const withoutAssignment: ListAssetsFilters = { ...(filters ?? {}) };
    delete withoutAssignment.assignmentType;
    const whereClause = this.listConditions(withoutAssignment, tenantId);

    const rows = await db
      .select({
        assignmentType: assets.assignmentType,
        value: count(),
      })
      .from(assets)
      .where(whereClause)
      .groupBy(assets.assignmentType);

    const tallies = { borrowable: 0, assignable: 0, fixed: 0 };
    for (const row of rows) {
      if (
        row.assignmentType === "borrowable" ||
        row.assignmentType === "assignable" ||
        row.assignmentType === "fixed"
      ) {
        tallies[row.assignmentType] = Number(row.value ?? 0);
      }
    }
    return tallies;
  }

  async findMany(
    filters?: ListAssetsFilters,
    session?: DbSession,
    tenantId?: string
  ): Promise<AssetRow[]> {
    const result = await this.findManyWithMeta(filters, session, tenantId);
    return result.rows;
  }

  async findManyWithMeta(
    filters?: ListAssetsFilters,
    session?: DbSession,
    tenantId?: string
  ): Promise<{ rows: AssetRow[]; total: number }> {
    const db = this.db(session);
    const whereClause = this.listConditions(filters, tenantId);

    const [{ value: totalCount }] = await db
      .select({ value: count() })
      .from(assets)
      .where(whereClause);

    const total = Number(totalCount ?? 0);
    const sortBy = filters?.sortBy ?? "name";
    const sortOrder = filters?.sortOrder ?? "asc";
    const sortDir = sortOrder === "desc" ? desc : asc;
    const orderColumn =
      sortBy === "code"
        ? assets.assetCode
        : sortBy === "date"
          ? assets.lastUpdated
          : assets.name;

    const page = filters?.page ?? 1;
    const limit = filters?.limit;
    const base = db
      .select(assetListColumns)
      .from(assets)
      .where(whereClause)
      .orderBy(sortDir(orderColumn), asc(assets.assetCode));

    const rawRows =
      limit !== undefined
        ? await base.limit(limit).offset((page - 1) * limit)
        : await base;

    return {
      rows: rawRows.map(withEmptyMaintenanceHistory),
      total,
    };
  }

  async findById(id: string, session?: DbSession, tenantId?: string): Promise<AssetRow | null> {
    const db = this.db(session);
    const resolvedTenantId = tenantId ?? getTenantContext()?.tenantId;
    const conditions = [eq(assets.id, id)];
    if (resolvedTenantId) conditions.push(eq(assets.tenantId, resolvedTenantId));

    const [row] = await db
      .select()
      .from(assets)
      .where(and(...conditions))
      .limit(1);
    return row ?? null;
  }

  async findByIds(
    ids: string[],
    session?: DbSession,
    tenantId?: string
  ): Promise<AssetRow[]> {
    if (ids.length === 0) return [];
    const db = this.db(session);
    const resolvedTenantId = tenantId ?? getTenantContext()?.tenantId;
    const conditions = [inArray(assets.id, ids)];
    if (resolvedTenantId) conditions.push(eq(assets.tenantId, resolvedTenantId));

    return db
      .select()
      .from(assets)
      .where(and(...conditions));
  }

  /** Row lock for custody mutations (release/return). */
  async findByIdForUpdate(
    id: string,
    session: DbSession,
    tenantId?: string
  ): Promise<AssetRow | null> {
    const resolvedTenantId = tenantId ?? getTenantContext()?.tenantId;
    const conditions = [eq(assets.id, id)];
    if (resolvedTenantId) conditions.push(eq(assets.tenantId, resolvedTenantId));

    const [row] = await session
      .select()
      .from(assets)
      .where(and(...conditions))
      .for("update")
      .limit(1);
    return row ?? null;
  }

  async findByAssetCode(
    assetCode: string,
    session?: DbSession,
    tenantId?: string
  ): Promise<AssetRow | null> {
    const db = this.db(session);
    const resolvedTenantId = tenantId ?? getTenantContext()?.tenantId;
    const conditions = [eq(assets.assetCode, assetCode)];
    if (resolvedTenantId) conditions.push(eq(assets.tenantId, resolvedTenantId));

    const [row] = await db
      .select()
      .from(assets)
      .where(and(...conditions))
      .limit(1);
    return row ?? null;
  }

  async findByModelId(
    modelId: string,
    session?: DbSession,
    tenantId?: string
  ): Promise<AssetRow[]> {
    const db = this.db(session);
    const resolvedTenantId = tenantId ?? getTenantContext()?.tenantId;
    const conditions = [eq(assets.modelId, modelId)];
    if (resolvedTenantId) conditions.push(eq(assets.tenantId, resolvedTenantId));

    const rows = await db
      .select(assetListColumns)
      .from(assets)
      .where(and(...conditions))
      .orderBy(asc(assets.assetCode));
    return rows.map(withEmptyMaintenanceHistory);
  }

  async create(
    data: Omit<NewAssetRow, "id" | "createdAt" | "updatedAt" | "lastUpdated"> &
      Partial<Pick<NewAssetRow, "lastUpdated">>,
    session?: DbSession
  ): Promise<AssetRow> {
    const db = this.db(session);
    const resolvedTenantId =
      (data as { tenantId?: string }).tenantId ?? getTenantContext()?.tenantId;
    const [row] = await db
      .insert(assets)
      .values({
        ...data,
        ...(resolvedTenantId ? { tenantId: resolvedTenantId } : {}),
      })
      .returning();

    if (!row) {
      throw new Error("Failed to create asset: no row returned from insert.");
    }

    return row;
  }

  async update(
    id: string,
    data: Partial<Omit<AssetRow, "id" | "createdAt">>,
    session?: DbSession,
    tenantId?: string
  ): Promise<AssetRow | null> {
    const db = this.db(session);
    const resolvedTenantId = tenantId ?? getTenantContext()?.tenantId;
    const conditions = [eq(assets.id, id)];
    if (resolvedTenantId) conditions.push(eq(assets.tenantId, resolvedTenantId));

    const [row] = await db
      .update(assets)
      .set({ ...data, updatedAt: new Date() })
      .where(and(...conditions))
      .returning();

    return row ?? null;
  }

  async delete(id: string, session?: DbSession, tenantId?: string): Promise<boolean> {
    const db = this.db(session);
    const resolvedTenantId = tenantId ?? getTenantContext()?.tenantId;
    const conditions = [eq(assets.id, id)];
    if (resolvedTenantId) conditions.push(eq(assets.tenantId, resolvedTenantId));

    const result = await db
      .delete(assets)
      .where(and(...conditions))
      .returning({ id: assets.id });

    return result.length > 0;
  }
}
