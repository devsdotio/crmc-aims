import { platformController } from "@/server/modules/platform";

/**
 * @swagger
 * /api/platform/metrics:
 *   get:
 *     summary: Get high-level platform multi-tenant metrics (superadmin only)
 *     tags: [Platform]
 *     responses:
 *       200:
 *         description: Platform metrics and tenant distribution
 *       403:
 *         description: Forbidden - requires superadmin
 */
export async function GET() {
  return platformController.getMetrics();
}
