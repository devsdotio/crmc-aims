import { count, desc, eq, sql } from "drizzle-orm";

import { getDb } from "@/server/db";
import {
  categories,
  departments,
  profiles,
  tenants,
  type TenantRow,
} from "@/server/db/schema";
import type { DbSession } from "@/server/db/transaction";
import type { IPlatformRepository, PlatformMetricsData } from "./platform.types";

export class PlatformRepository implements IPlatformRepository {
  private client(tx?: DbSession) {
    return tx ?? getDb();
  }

  async findAllTenants(tx?: DbSession): Promise<TenantRow[]> {
    return this.client(tx)
      .select()
      .from(tenants)
      .orderBy(desc(tenants.createdAt));
  }

  async findTenantById(id: string, tx?: DbSession): Promise<TenantRow | null> {
    const [row] = await this.client(tx)
      .select()
      .from(tenants)
      .where(eq(tenants.id, id))
      .limit(1);
    return row ?? null;
  }

  async findTenantBySlug(slug: string, tx?: DbSession): Promise<TenantRow | null> {
    const [row] = await this.client(tx)
      .select()
      .from(tenants)
      .where(eq(tenants.slug, slug.toLowerCase().trim()))
      .limit(1);
    return row ?? null;
  }

  async createTenant(
    data: {
      name: string;
      slug: string;
      branding?: Record<string, unknown> | null;
      settings?: Record<string, unknown> | null;
    },
    tx?: DbSession
  ): Promise<TenantRow> {
    const [created] = await this.client(tx)
      .insert(tenants)
      .values({
        name: data.name,
        slug: data.slug.toLowerCase().trim(),
        branding: data.branding ?? null,
        settings: data.settings ?? null,
      })
      .returning();
    return created;
  }

  async getMetrics(tx?: DbSession): Promise<PlatformMetricsData> {
    const db = this.client(tx);

    const [
      userCountResult,
      roleCounts,
      statusCounts,
      allTenants,
      tenantUserCounts,
      adminProfiles,
    ] = await Promise.all([
      db.select({ count: count(profiles.userId) }).from(profiles).then((rows) => rows[0]),
      db
        .select({
          role: profiles.role,
          count: count(profiles.userId),
        })
        .from(profiles)
        .groupBy(profiles.role),
      db
        .select({
          status: profiles.status,
          count: count(profiles.userId),
        })
        .from(profiles)
        .groupBy(profiles.status),
      db.select().from(tenants).orderBy(sql`${tenants.createdAt} DESC`),
      db
        .select({
          tenantId: profiles.tenantId,
          count: count(profiles.userId),
        })
        .from(profiles)
        .groupBy(profiles.tenantId),
      db
        .select({
          tenantId: profiles.tenantId,
          fullName: profiles.fullName,
          email: profiles.email,
        })
        .from(profiles)
        .where(eq(profiles.role, "admin")),
    ]);

    const totalInstitutions = allTenants.length;
    const totalUsers = Number(userCountResult?.count ?? 0);

    const roles = {
      superadmin: 0,
      admin: 0,
      staff: 0,
      borrower: 0,
    };
    for (const row of roleCounts) {
      if (row.role in roles) {
        roles[row.role as keyof typeof roles] = Number(row.count);
      }
    }

    const statuses = {
      active: 0,
      deactivated: 0,
    };
    for (const row of statusCounts) {
      if (row.status in statuses) {
        statuses[row.status as keyof typeof statuses] = Number(row.count);
      }
    }

    const userCountByTenant = new Map<string, number>();
    for (const row of tenantUserCounts) {
      if (row.tenantId) {
        userCountByTenant.set(row.tenantId, Number(row.count));
      }
    }

    const adminByTenant = new Map<string, { fullName: string; email: string }>();
    for (const adm of adminProfiles) {
      if (adm.tenantId && !adminByTenant.has(adm.tenantId)) {
        adminByTenant.set(adm.tenantId, {
          fullName: adm.fullName,
          email: adm.email,
        });
      }
    }

    const institutions = allTenants.map((t) => ({
      id: t.id,
      name: t.name,
      slug: t.slug,
      createdAt: t.createdAt.toISOString(),
      userCount: userCountByTenant.get(t.id) ?? 0,
      admin: adminByTenant.get(t.id) ?? null,
    }));

    return {
      totalInstitutions,
      totalUsers,
      roles,
      statuses,
      institutions,
    };
  }

  async seedStarterData(tenantId: string, tx: DbSession): Promise<void> {
    const db = this.client(tx);

    // Default Administration department
    await db.insert(departments).values({
      tenantId,
      code: "ADMIN",
      name: "General Administration",
      isSandbox: false,
    });

    // Baseline categories
    await db.insert(categories).values([
      {
        tenantId,
        name: "IT & Electronics",
        type: "asset",
        description: "Computers, projectors, networking gear, and lab electronics",
        colorToken: "blue",
        iconToken: "laptop",
      },
      {
        tenantId,
        name: "Equipment & Machinery",
        type: "asset",
        description: "Heavy machinery, lab tools, and instructional apparatus",
        colorToken: "emerald",
        iconToken: "wrench",
      },
      {
        tenantId,
        name: "Furniture & Fixtures",
        type: "asset",
        description: "Desks, executive chairs, conference tables, and cabinets",
        colorToken: "amber",
        iconToken: "armchair",
      },
      {
        tenantId,
        name: "Office & Classroom Supplies",
        type: "consumable",
        description: "Paper, ink cartridges, markers, and stationery",
        colorToken: "purple",
        iconToken: "package",
      },
    ]);
  }
}
