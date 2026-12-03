import type { NextRequest } from "next/server";
import { platformController } from "@/server/modules/platform";

/**
 * @swagger
 * /api/platform/tenants:
 *   get:
 *     summary: List all registered institutions and tenants (superadmin only)
 *     tags: [Platform]
 *     responses:
 *       200:
 *         description: List of tenants
 *   post:
 *     summary: Register a new institution workspace (superadmin only)
 *     tags: [Platform]
 *     responses:
 *       201:
 *         description: Institution created
 */
export async function GET() {
  return platformController.listTenants();
}

export async function POST(request: NextRequest) {
  return platformController.createTenant(request);
}
