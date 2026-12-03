import { NextResponse, type NextRequest } from "next/server";

import { requireActor, requireSession } from "@/server/shared/auth";
import { created, handleError, ok } from "@/server/shared/http";
import { TENANT_COOKIE_NAME } from "@/lib/tenant/resolve-request-tenant";

import { PlatformService } from "./platform.service";

export class PlatformController {
  constructor(
    private readonly platformService: PlatformService = new PlatformService()
  ) {}

  async getMetrics() {
    try {
      const actor = await requireActor();
      const data = await this.platformService.getMetrics(actor);
      return ok(data);
    } catch (error) {
      return handleError(error);
    }
  }

  async listTenants() {
    try {
      const actor = await requireActor();
      const data = await this.platformService.listTenants(actor);
      return ok(data);
    } catch (error) {
      return handleError(error);
    }
  }

  async createTenant(request: NextRequest | Request) {
    try {
      const actor = await requireActor();
      const body = await request.json();
      const data = await this.platformService.createTenant(body, actor);
      return created(data);
    } catch (error) {
      return handleError(error);
    }
  }

  async onboardTenant(request: NextRequest | Request) {
    try {
      const session = await requireSession();
      const body = await request.json();
      const data = await this.platformService.onboardTenant(body, session);
      return created(data);
    } catch (error) {
      return handleError(error);
    }
  }

  async switchTenant(request: NextRequest | Request) {
    try {
      const actor = await requireActor();
      const body = await request.json();
      const result = await this.platformService.switchTenant(body, actor);

      const response = NextResponse.json({
        success: true,
        tenant: result.tenant,
      });

      response.cookies.set(TENANT_COOKIE_NAME, result.tenant.id, {
        path: "/",
        sameSite: "lax",
        httpOnly: false, // client UI can inspect active workspace
        maxAge: 60 * 60 * 24 * 30, // 30 days
      });

      return response;
    } catch (error) {
      return handleError(error);
    }
  }
}

export const platformController = new PlatformController();
