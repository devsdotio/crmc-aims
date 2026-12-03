import type { TenantRow } from "@/server/db/schema";
import type { DbSession } from "@/server/db/transaction";
import type { z } from "zod";
import type {
  createTenantSchema,
  onboardTenantSchema,
  switchTenantSchema,
} from "./platform.validation";

export interface PlatformInstitution {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  userCount: number;
  admin: {
    fullName: string;
    email: string;
  } | null;
}

export interface PlatformMetricsData {
  totalInstitutions: number;
  totalUsers: number;
  roles: {
    superadmin: number;
    admin: number;
    staff: number;
    borrower: number;
  };
  statuses: {
    active: number;
    deactivated: number;
  };
  institutions: PlatformInstitution[];
}

export type CreateTenantInput = z.infer<typeof createTenantSchema>;
export type OnboardTenantInput = z.infer<typeof onboardTenantSchema>;
export type SwitchTenantInput = z.infer<typeof switchTenantSchema>;

export interface OnboardTenantResult {
  tenant: {
    id: string;
    name: string;
    slug: string;
  };
  admin: {
    id: string;
    name: string;
    email: string;
    role: "admin";
  };
  starterDataSeeded: boolean;
  onboardedAt: string;
}

export interface IPlatformRepository {
  findAllTenants(tx?: DbSession): Promise<TenantRow[]>;
  findTenantById(id: string, tx?: DbSession): Promise<TenantRow | null>;
  findTenantBySlug(slug: string, tx?: DbSession): Promise<TenantRow | null>;
  createTenant(
    data: {
      name: string;
      slug: string;
      branding?: Record<string, unknown> | null;
      settings?: Record<string, unknown> | null;
    },
    tx?: DbSession
  ): Promise<TenantRow>;
  getMetrics(tx?: DbSession): Promise<PlatformMetricsData>;
  seedStarterData(tenantId: string, tx: DbSession): Promise<void>;
}
