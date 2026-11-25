import type { NextRequest } from "next/server";

import { ConsumableController } from "@/server/modules/consumables";

const consumableController = new ConsumableController();

export async function GET(request: NextRequest) {
  return consumableController.peekNextItemCode(request);
}