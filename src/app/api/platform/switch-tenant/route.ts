import type { NextRequest } from "next/server";
import { platformController } from "@/server/modules/platform";

/**
 * @swagger
 * /api/platform/switch-tenant:
 *   post:
 *     summary: Switch active institutional tenant workspace context (superadmin only)
 *     tags: [Platform]
 *     responses:
 *       200:
 *         description: Tenant context switched
 *       404:
 *         description: Institution not found
 */
export async function POST(request: NextRequest) {
  return platformController.switchTenant(request);
}
