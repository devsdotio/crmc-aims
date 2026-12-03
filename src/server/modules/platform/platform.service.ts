import { eq } from "drizzle-orm";

import { createAdminClient } from "@/lib/supabase/admin";
import { profiles, type TenantRow } from "@/server/db/schema";
import { withTransaction } from "@/server/db/transaction";
import type { ActorContext, AppSession } from "@/server/shared/auth";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/server/shared/errors";
import {
  getCachedTenantById,
  getCachedTenantBySlug,
  invalidateTenantCache,
} from "@/server/shared/tenant-context";
import { AuditLogService } from "@/server/modules/audit-logs/audit-logs.service";
import { AUDIT_ACTION, AUDIT_ENTITY } from "@/server/modules/audit-logs/audit-events";

import { PlatformRepository } from "./platform.repository";
import type {
  CreateTenantInput,
  IPlatformRepository,
  OnboardTenantInput,
  OnboardTenantResult,
  PlatformMetricsData,
  SwitchTenantInput,
} from "./platform.types";
import {
  createTenantSchema,
  onboardTenantSchema,
  switchTenantSchema,
} from "./platform.validation";

export class PlatformService {
  private readonly auditLogs = new AuditLogService();

  constructor(
    private readonly platformRepository: IPlatformRepository = new PlatformRepository()
  ) {}

  private assertSuperadmin(actor: ActorContext) {
    if (actor.role !== "superadmin") {
      throw new ForbiddenError("Platform superadministrator privileges required.");
    }
  }

  async getMetrics(actor: ActorContext): Promise<PlatformMetricsData> {
    this.assertSuperadmin(actor);
    return this.platformRepository.getMetrics();
  }

  async listTenants(actor: ActorContext): Promise<TenantRow[]> {
    this.assertSuperadmin(actor);
    return this.platformRepository.findAllTenants();
  }

  async createTenant(
    rawInput: unknown,
    actor: ActorContext
  ): Promise<TenantRow> {
    this.assertSuperadmin(actor);
    const input: CreateTenantInput = createTenantSchema.parse(rawInput);
    const normalizedSlug = input.slug.toLowerCase().trim();

    const existing = await this.platformRepository.findTenantBySlug(normalizedSlug);
    if (existing) {
      throw new ConflictError(
        `Institution slug "${normalizedSlug}" is already registered.`
      );
    }

    const created = await this.platformRepository.createTenant({
      name: input.name.trim(),
      slug: normalizedSlug,
      branding: (input.branding as Record<string, unknown>) ?? null,
      settings: (input.settings as Record<string, unknown>) ?? null,
    });

    invalidateTenantCache(created.id, created.slug);

    await this.auditLogs.log({
      action: AUDIT_ACTION.created,
      entityType: AUDIT_ENTITY.user,
      entityId: created.id,
      actorName: actor.displayName,
      actorUserId: actor.userId,
      tenantId: created.id,
      notes: `Registered new institution workspace: ${created.name} (${created.slug}).`,
      metadata: {
        type: "institution_tenant",
        name: created.name,
        slug: created.slug,
      },
    });

    return created;
  }

  async onboardTenant(
    rawInput: unknown,
    session: AppSession
  ): Promise<OnboardTenantResult> {
    this.assertSuperadmin(session.actor);
    const input: OnboardTenantInput = onboardTenantSchema.parse(rawInput);

    const normalizedSlug = input.slug.toLowerCase().trim();
    const normalizedEmail = input.adminEmail.toLowerCase().trim();

    // 1. Check slug uniqueness
    const existingTenant = await this.platformRepository.findTenantBySlug(normalizedSlug);
    if (existingTenant) {
      throw new ConflictError(
        `Institution slug "${normalizedSlug}" is already registered. Please choose another.`
      );
    }

    const supabaseAdmin = createAdminClient();
    let authUserId: string | null = null;

    try {
      // 2. Wrap database inserts in an atomic transaction
      const result = await withTransaction(async (tx) => {
        // Double-check email in profiles inside transaction
        const [existingProfile] = await tx
          .select({ userId: profiles.userId })
          .from(profiles)
          .where(eq(profiles.email, normalizedEmail))
          .limit(1);

        if (existingProfile) {
          throw new ConflictError(
            `Email "${normalizedEmail}" is already associated with an account.`
          );
        }

        // Insert Tenant
        const createdTenant = await this.platformRepository.createTenant(
          {
            name: input.name.trim(),
            slug: normalizedSlug,
            branding: {
              institutionName: input.name.trim(),
              primaryColor: "#2A3260",
            },
            settings: {
              allowSandbox: false,
              enableRealtime: true,
            },
          },
          tx
        );

        // Provision Initial Administrator in Supabase Auth
        const { data: authUser, error: authError } =
          await supabaseAdmin.auth.admin.createUser({
            email: normalizedEmail,
            password: input.adminPassword,
            email_confirm: true,
            user_metadata: {
              full_name: input.adminName.trim(),
              tenant_id: createdTenant.id,
              tenant_slug: createdTenant.slug,
            },
          });

        if (authError || !authUser?.user) {
          throw new BadRequestError(
            authError?.message || "Failed to provision administrator auth account."
          );
        }
        authUserId = authUser.user.id;

        // Create Profile record
        await tx.insert(profiles).values({
          userId: authUser.user.id,
          tenantId: createdTenant.id,
          email: normalizedEmail,
          fullName: input.adminName.trim(),
          role: "admin",
          status: "active",
          createdByUserId: session.actor.userId,
        });

        // Seed Starter Baseline Data (Departments & Categories)
        if (input.seedStarterData) {
          await this.platformRepository.seedStarterData(createdTenant.id, tx);
        }

        return {
          tenant: {
            id: createdTenant.id,
            name: createdTenant.name,
            slug: createdTenant.slug,
          },
          admin: {
            id: authUser.user.id,
            name: input.adminName.trim(),
            email: normalizedEmail,
            role: "admin" as const,
          },
          starterDataSeeded: input.seedStarterData,
          onboardedAt: new Date().toISOString(),
        };
      });

      // 3. Invalidate caches and log audit
      invalidateTenantCache(result.tenant.id, result.tenant.slug);

      await this.auditLogs.log({
        action: AUDIT_ACTION.created,
        entityType: AUDIT_ENTITY.user,
        entityId: result.tenant.id,
        actorName: session.actor.displayName,
        actorUserId: session.actor.userId,
        tenantId: result.tenant.id,
        notes: `Onboarded institution ${result.tenant.name} with administrator ${result.admin.email}.`,
        metadata: {
          event: "tenant_onboarded",
          tenantName: result.tenant.name,
          tenantSlug: result.tenant.slug,
          adminEmail: result.admin.email,
        },
      });

      return result;
    } catch (err) {
      // If Postgres transaction failed but Supabase user was created, roll back auth user
      if (authUserId) {
        try {
          await supabaseAdmin.auth.admin.deleteUser(authUserId);
        } catch (cleanupErr) {
          console.error("Failed to delete orphaned auth user on rollback:", cleanupErr);
        }
      }
      throw err;
    }
  }

  async switchTenant(
    rawInput: unknown,
    actor: ActorContext
  ): Promise<{ tenant: { id: string; slug: string; name: string } }> {
    this.assertSuperadmin(actor);
    const input: SwitchTenantInput = switchTenantSchema.parse(rawInput);
    const identifier = input.tenantIdOrSlug.trim();

    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        identifier
      );

    const tenant = isUuid
      ? await getCachedTenantById(identifier)
      : await getCachedTenantBySlug(identifier);

    if (!tenant) {
      throw new NotFoundError("Institution", identifier);
    }

    return {
      tenant: {
        id: tenant.id,
        slug: tenant.slug,
        name: tenant.name,
      },
    };
  }
}
