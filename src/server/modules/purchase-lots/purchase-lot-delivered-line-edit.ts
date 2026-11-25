import { and, eq, sql } from "drizzle-orm";

import { computeDeliveredLotRemaining } from "@/lib/purchase-lot-delivered-qty";
import { formatQty, toQty } from "@/lib/qty";
import { getDb } from "@/server/db";
import type { DbSession } from "@/server/db/transaction";
import {
  assets,
  consumables,
  projectExpenseLines,
  stockMovements,
  type PurchaseLotRow,
  type ProjectExpenseMetadata,
} from "@/server/db/schema";
import type { ActorContext } from "@/server/shared/auth";
import { BadRequestError, NotFoundError } from "@/server/shared/errors";
import { resolvePoMintedAssets } from "./purchase-lot-delete-impact";

function formatMoney(value: string | number): string {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return "0.00";
  return n.toFixed(2);
}

function byTenantId<T>(
  column: T,
  tenantId?: string | null
): ReturnType<typeof eq> | undefined {
  return tenantId ? eq(column as typeof consumables.tenantId, tenantId) : undefined;
}

export type DeliveredLineStructuralEditResult = {
  quantityRemaining: number;
  receivedQuantity: number;
  orderedQuantity: number;
  assetId: string | null;
  itemCode: string | null;
};

type MintAssetUnitFn = (
  category: string,
  session: DbSession,
  tenantId?: string
) => Promise<string>;

type ResolveAssetClassificationFn = (
  category: string,
  explicit: string | null | undefined,
  tenantId?: string | null
) => Promise<string>;

export async function applyDeliveredPurchaseLotLineEdit(
  args: {
    lot: PurchaseLotRow;
    poNumber: string;
    actor: ActorContext;
    session: DbSession;
    previousQty: number;
    nextQty: number;
    previousName: string;
    nextName: string;
    unitCost: string;
    draftCategory?: string;
    draftLocation?: string;
    draftAssignment?: "borrowable" | "assignable" | "fixed";
    draftClassification?: string;
    draftUnit?: string;
  },
  deps: {
    mintAssetCode: MintAssetUnitFn;
    resolveAssetClassification: ResolveAssetClassificationFn;
  }
): Promise<DeliveredLineStructuralEditResult> {
  const {
    lot,
    poNumber,
    actor,
    session,
    previousQty,
    nextQty,
    previousName,
    nextName,
    unitCost,
  } = args;
  const db = session ?? getDb();
  const tenantId = lot.tenantId ?? actor.tenantId;
  const qtyChanged = nextQty !== previousQty;
  const nameChanged = nextName.trim() !== previousName.trim();

  let quantityRemaining = toQty(lot.quantityRemaining);
  let receivedQuantity =
    args.lot.quantity != null ? toQty(args.lot.quantity) : previousQty;

  if (qtyChanged) {
    if (lot.projectId) {
      quantityRemaining = 0;
      receivedQuantity = nextQty;
    } else {
      const { nextRemaining, minQuantity } = computeDeliveredLotRemaining(
        previousQty,
        quantityRemaining,
        nextQty
      );
      if (nextQty < minQuantity) {
        throw new BadRequestError(
          `Quantity cannot be reduced below ${minQuantity} — that amount has already been issued from this lot.`
        );
      }
      quantityRemaining = nextRemaining;
      receivedQuantity = nextQty;
    }
  }

  let assetId: string | null = lot.assetId;
  let itemCode: string | null = lot.itemCode;

  if (lot.itemType === "consumable" && lot.consumableId) {
    const consumableId = lot.consumableId;
    const [consumable] = await db
      .select()
      .from(consumables)
      .where(
        and(
          eq(consumables.id, consumableId),
          byTenantId(consumables.tenantId, tenantId)
        )
      )
      .for("update")
      .limit(1);
    if (!consumable) {
      throw new NotFoundError("Consumable", consumableId);
    }

    if (nameChanged) {
      await db
        .update(consumables)
        .set({ name: nextName, updatedAt: new Date() })
        .where(eq(consumables.id, consumableId));
    }

    if (qtyChanged) {
      const delta = nextQty - previousQty;
      if (!lot.projectId && delta !== 0) {
        await db
          .update(consumables)
          .set({
            currentQty: sql`${consumables.currentQty} + ${delta}`,
            updatedAt: new Date(),
          })
          .where(eq(consumables.id, consumableId));
      }

      const lineTotal = formatMoney(Number(unitCost) * nextQty);
      const movements = await db
        .select()
        .from(stockMovements)
        .where(
          and(
            eq(stockMovements.purchaseLotId, lot.id),
            byTenantId(stockMovements.tenantId, tenantId)
          )
        );

      for (const move of movements) {
        if (move.reason === "restock" || move.reason === "issue") {
          await db
            .update(stockMovements)
            .set({
              qty: formatQty(nextQty),
              unitCost,
              lineTotal,
            })
            .where(eq(stockMovements.id, move.id));
        }
      }

      const expenseConditions = [
        sql`(
          ${projectExpenseLines.metadata}->>'purchaseLotId' = ${lot.id}
          OR EXISTS (
            SELECT 1
            FROM jsonb_array_elements(
              coalesce(${projectExpenseLines.metadata}->'lotAllocations', '[]'::jsonb)
            ) AS elem
            WHERE elem->>'lotId' = ${lot.id}
          )
        )`,
      ];
      if (tenantId) {
        expenseConditions.push(eq(projectExpenseLines.tenantId, tenantId));
      }

      const expenses = await db
        .select()
        .from(projectExpenseLines)
        .where(and(...expenseConditions));

      for (const expense of expenses) {
        const meta = (expense.metadata ?? {}) as ProjectExpenseMetadata;
        const allocations = Array.isArray(meta.lotAllocations)
          ? meta.lotAllocations.map((a) =>
              a.lotId === lot.id
                ? {
                    ...a,
                    quantity: nextQty,
                    unitCost,
                    total: lineTotal,
                  }
                : a
            )
          : meta.lotAllocations;

        await db
          .update(projectExpenseLines)
          .set({
            quantity: String(nextQty),
            amount: lineTotal,
            unitCost,
            description: `${nextName} (${nextQty} × ₱${Number(unitCost).toFixed(2)}) [PO: ${poNumber}]`,
            metadata: {
              ...meta,
              ...(allocations ? { lotAllocations: allocations } : {}),
              consumableName: nameChanged ? nextName : meta.consumableName,
            },
            updatedAt: new Date(),
          })
          .where(eq(projectExpenseLines.id, expense.id));
      }
    }
  } else if (lot.itemType === "asset") {
    const units = await resolvePoMintedAssets(lot, poNumber, session);
    const sorted = units.sort((a, b) => a.assetCode.localeCompare(b.assetCode));

    if (nameChanged) {
      for (const unit of sorted) {
        await db
          .update(assets)
          .set({ name: nextName, updatedAt: new Date() })
          .where(eq(assets.id, unit.id));
      }
    }

    if (qtyChanged) {
      const delta = nextQty - previousQty;
      if (delta > 0) {
        const category =
          args.draftCategory ||
          (sorted[0] ? undefined : undefined) ||
          "Equipment";
        let templateName = nextName;
        let templateCategory = category;
        let templateClassification =
          args.draftClassification ||
          (await deps.resolveAssetClassification(category, null, tenantId));
        let templateUnit = args.draftUnit || "unit";
        let templateAssignment: "borrowable" | "assignable" | "fixed" =
          args.draftAssignment || "borrowable";
        let templateLocation = args.draftLocation || "Property Custodian Depot";
        let modelId: string | null = null;

        if (sorted.length > 0) {
          const [sample] = await db
            .select()
            .from(assets)
            .where(eq(assets.id, sorted[0].id))
            .limit(1);
          if (sample) {
            templateName = nextName;
            templateCategory = sample.category || templateCategory;
            templateClassification =
              sample.classification || templateClassification;
            templateUnit = sample.unit || templateUnit;
            templateAssignment = sample.assignmentType;
            templateLocation = sample.location || templateLocation;
            modelId = sample.modelId;
          }
        }

        let firstNewId: string | null = null;
        let firstNewCode: string | null = null;
        const totalAfter = nextQty;

        for (let i = 0; i < delta; i++) {
          const unitIndex = previousQty + i + 1;
          const assetCode = await deps.mintAssetCode(
            templateCategory,
            session,
            tenantId
          );
          const [created] = await db
            .insert(assets)
            .values({
              tenantId,
              assetCode,
              name: templateName,
              category: templateCategory,
              classification: templateClassification,
              unit: templateUnit,
              status: "active",
              assignmentType: templateAssignment,
              modelId,
              location: templateLocation,
              purchaseDate: lot.purchasedOn,
              value: unitCost,
              supplierId: lot.supplierId,
              notes: `Acquired via PO ${poNumber}${
                totalAfter > 1 ? ` (unit ${unitIndex}/${totalAfter})` : ""
              }`,
            })
            .returning();
          if (!firstNewId) {
            firstNewId = created.id;
            firstNewCode = created.assetCode;
          }
        }

        if (!assetId && firstNewId) {
          assetId = firstNewId;
          itemCode = firstNewCode;
        }
      } else if (delta < 0) {
        const removeCount = -delta;
        const candidates = sorted
          .slice()
          .reverse()
          .filter(
            (u) =>
              !u.currentHolder &&
              !u.reservedForRequestId &&
              u.status === "active"
          );
        if (candidates.length < removeCount) {
          throw new BadRequestError(
            `Cannot reduce quantity by ${removeCount}: only ${candidates.length} minted unit(s) are unused and available to remove. Return or reassign custody first.`
          );
        }
        const toRemove = candidates.slice(0, removeCount);
        for (const unit of toRemove) {
          await db.delete(assets).where(eq(assets.id, unit.id));
        }
        if (assetId && toRemove.some((u) => u.id === assetId)) {
          const survivor = sorted.find(
            (u) => !toRemove.some((r) => r.id === u.id)
          );
          assetId = survivor?.id ?? null;
          itemCode = survivor?.assetCode ?? null;
        }
      }

      quantityRemaining = nextQty;
      receivedQuantity = nextQty;
    }
  }

  const orderedQuantity = Math.max(
    receivedQuantity,
    previousQty
  );

  return {
    quantityRemaining,
    receivedQuantity,
    orderedQuantity,
    assetId,
    itemCode,
  };
}