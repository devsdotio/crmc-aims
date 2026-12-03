import type { NextRequest } from "next/server";
import { platformController } from "@/server/modules/platform";

/**
 * @swagger
 * /api/platform/tenants/onboard:
 *   post:
 *     summary: Provision a new institution workspace with administrator account (superadmin only)
 *     tags: [Platform]
 *     responses:
 *       201:
 *         description: Institution and administrator provisioned
 *       400:
 *         description: Validation error or conflicting slug/email
 */
export async function POST(request: NextRequest) {
  return platformController.onboardTenant(request);
}
