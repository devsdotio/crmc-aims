import { z } from "zod";
import { hasPoJustification } from "@/lib/po-purpose";
import { nonNegativeQtySchema, positiveQtySchema } from "@/lib/qty";

export const purchaseLotItemTypeSchema = z.enum(["consumable", "asset"]);

const poPurposeRequiredSchema = z
  .string()
  .trim()
  .min(1, "Procurement purpose is required.")
  .max(1000)
  .refine(hasPoJustification, {
    message: "Procurement purpose is required.",
  });

export const purchaseOrderStatusSchema = z.enum([
  "pending_approval",
  "approved",
  "ordered",
  "delivered",
  "cancelled",
]);

export const listPurchaseLotsQuerySchema = z.object({
  consumableId: z.string().uuid().optional(),
  consumableIds: z
    .union([z.array(z.string().uuid()), z.string().uuid()])
    .optional()
    .transform((v) => {
      if (v === undefined) return undefined;
      return Array.isArray(v) ? v : [v];
    }),
  assetId: z.string().uuid().optional(),
  supplierId: z.string().uuid().optional(),
  itemType: purchaseLotItemTypeSchema.optional(),
  status: purchaseOrderStatusSchema.optional(),
  /** Comma-separated or array — preferred over single `status` for widgets. */
  statuses: z
    .union([
      z.array(purchaseOrderStatusSchema).max(5),
      z.string().transform((value) =>
        value
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      ),
    ])
    .optional()
    .transform((value) => {
      if (value === undefined) return undefined;
      const parsed = z.array(purchaseOrderStatusSchema).max(5).safeParse(value);
      return parsed.success ? parsed.data : undefined;
    }),
  /** Max distinct PO numbers after status filter (keeps multi-line POs intact). */
  limit: z.coerce.number().int().positive().max(200).optional(),
  search: z.string().trim().max(200).optional(),
  includeSandbox: z
    .union([z.boolean(), z.enum(["true", "false", "1", "0"])])
    .optional()
    .transform((v) => {
      if (v === undefined) return undefined;
      if (typeof v === "boolean") return v;
      return v === "true" || v === "1";
    }),
});

export const purchaseLotIdSchema = z.string().uuid("Invalid purchase lot id.");

export const createPurchaseOrderItemSchema = z.object({
  itemType: purchaseLotItemTypeSchema,
  consumableId: z.string().uuid().optional(),
  assetId: z.string().uuid().optional(),
  isNewItem: z.boolean().optional(),
  name: z.string().trim().min(1, "Item name is required."),
  category: z.string().trim().min(1, "Category is required."),
  /**
   * Consumables: `supply` | `material`.
   * Assets: general classification name (Settings asset_class).
   */
  classification: z.string().trim().min(1).max(120).optional(),
  /** Consumables: general category class (Settings consumable_class). */
  categoryClass: z.string().trim().max(120).optional(),
  unit: z.string().trim().optional(),
  minThreshold: nonNegativeQtySchema.optional(),
  location: z.string().trim().optional(),
  assignmentType: z.enum(["borrowable", "assignable"]).optional(),
  model: z.string().trim().optional(),
  quantity: positiveQtySchema,
  unitCost: z.union([z.string(), z.number()]),
  purpose: poPurposeRequiredSchema,
  suggestedDealer: z.string().trim().optional(),
  supplierId: z.string().uuid().optional(),
  projectId: z.string().uuid().optional(),
  projectName: z.string().trim().max(255).optional(),
});

export const createPurchaseOrderSchema = z
  .object({
    poNumber: z.string().trim().max(100).optional(),
    poDate: z.string().min(1, "Order date is required."),
    requestedBy: z.string().trim().min(1, "Requested by is required."),
    supplierId: z.string().uuid().optional(),
    supplierName: z.string().trim().optional(),
    departmentId: z.string().uuid().optional(),
    departmentName: z.string().trim().max(255).optional(),
    /** Sponsoring / requesting departments (first = primary). */
    departmentIds: z.array(z.string().uuid()).optional(),
    projectId: z.string().uuid().optional(),
    projectName: z.string().trim().max(255).optional(),
    purpose: poPurposeRequiredSchema,
    notes: z.string().trim().optional(),
    receiptUrl: z.string().trim().nullable().optional(),
    status: purchaseOrderStatusSchema.default("pending_approval"),
    items: z
      .array(createPurchaseOrderItemSchema)
      .min(1, "Please provide at least one line item."),
  })
  .superRefine((data, ctx) => {
    data.items.forEach((item, index) => {
      if (item.itemType === "consumable") {
        const cls = item.classification;
        if (cls && cls !== "supply" && cls !== "material") {
          ctx.addIssue({
            code: "custom",
            message: 'Consumable classification must be "supply" or "material".',
            path: ["items", index, "classification"],
          });
        }
      }
      if (item.itemType === "asset" && !Number.isInteger(item.quantity)) {
        ctx.addIssue({
          code: "custom",
          message: "Asset quantity must be a whole number.",
          path: ["items", index, "quantity"],
        });
      }
    });

    if (data.projectId) {
      const ids =
        data.departmentIds && data.departmentIds.length > 0
          ? data.departmentIds
          : data.departmentId
            ? [data.departmentId]
            : [];
      if (ids.length < 1) {
        ctx.addIssue({
          code: "custom",
          message:
            "At least one target department is required for project purchase orders.",
          path: ["departmentIds"],
        });
      }
      data.items.forEach((item, index) => {
        if (item.itemType !== "consumable") {
          ctx.addIssue({
            code: "custom",
            message:
              "Direct project procurement supports consumable materials only.",
            path: ["items", index, "itemType"],
          });
        }
      });
      return;
    }
  });

export const updatePurchaseOrderStatusSchema = z
  .object({
    status: purchaseOrderStatusSchema,
    notes: z.string().trim().max(2000).optional(),
    receiptUrl: z.string().trim().nullable().optional(),
    approvedBy: z.string().trim().max(255).optional(),
    /** Actual qty received on deliver (assets + consumables). Defaults to ordered qty when omitted. */
    receivedQuantity: positiveQtySchema.optional(),
    /** Required when transitioning to cancelled. */
    cancellationReason: z.string().trim().max(500).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.status !== "cancelled") return;
    const reason = (data.cancellationReason ?? "").trim();
    if (reason.length < 3) {
      ctx.addIssue({
        code: "custom",
        message:
          "A cancellation reason is required (at least 3 characters) so the order can be reviewed later.",
        path: ["cancellationReason"],
      });
    }
  });

export const addPurchaseOrderLinesSchema = z.object({
  items: z
    .array(createPurchaseOrderItemSchema)
    .min(1, "Please provide at least one line item to add."),
});

export const updatePurchaseOrderSchema = z.object({
  poNumber: z.string().trim().max(100).nullable().optional(),
  supplierId: z.string().uuid().nullable().optional(),
  supplierName: z.string().trim().nullable().optional(),
  reference: z.string().trim().nullable().optional(),
  notes: z.string().trim().nullable().optional(),
  purpose: z.union([poPurposeRequiredSchema, z.null()]).optional(),
  /**
   * Batch-update purpose on sibling lots (multi-purpose PO edit).
   * Each entry updates that lot's notes JSON purpose only.
   */
  linePurposes: z
    .array(
      z.object({
        lotId: z.string().uuid(),
        purpose: poPurposeRequiredSchema,
      })
    )
    .max(200)
    .optional(),
  receiptUrl: z.string().trim().nullable().optional(),
  purchasedOn: z.string().optional(),
  recordedByName: z.string().trim().nullable().optional(),
  /** Name/qty: pending → ordered, or delivered (with stock/asset cascade). Unit cost: any status. */
  itemName: z.string().trim().min(1).max(255).optional(),
  quantity: positiveQtySchema.optional(),
  unitCost: z
    .union([z.string(), z.number()])
    .optional()
    .superRefine((value, ctx) => {
      if (value === undefined) return;
      const n = typeof value === "number" ? value : Number(value);
      if (!Number.isFinite(n) || n < 0) {
        ctx.addIssue({
          code: "custom",
          message: "Unit cost must be a non-negative amount.",
        });
      }
    }),
});

/** Staff scan / PO "Issue from this lot": release qty from a supplier lot. */
export const scanReleaseLotSchema = z
  .object({
    /** QR payload or lot code (required for scanner; optional when lotId is set). */
    code: z.string().trim().min(1).optional(),
    /** Preferred when releasing from a known PO line — avoids PO/LOT code ambiguity. */
    lotId: z.string().uuid().optional(),
    quantity: positiveQtySchema,
    reason: z.string().trim().max(500).optional(),
    notes: z.string().trim().max(2000).optional(),
    recipientName: z.string().trim().max(255).optional(),
    departmentId: z.string().uuid().optional(),
    projectId: z.string().uuid().optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.lotId && !data.code) {
      ctx.addIssue({
        code: "custom",
        message: "Provide lotId or a QR / lot code.",
        path: ["code"],
      });
    }
    const hasDept = Boolean(data.departmentId);
    const hasProject = Boolean(data.projectId);
    if (hasDept === hasProject) {
      ctx.addIssue({
        code: "custom",
        message: "Specify exactly one destination: department or project.",
        path: ["departmentId"],
      });
    }
  });

export type ListPurchaseLotsQuery = z.infer<typeof listPurchaseLotsQuerySchema>;
export type CreatePurchaseOrderBody = z.infer<typeof createPurchaseOrderSchema>;
export type UpdatePurchaseOrderStatusBody = z.infer<
  typeof updatePurchaseOrderStatusSchema
>;
export type UpdatePurchaseOrderBody = z.infer<typeof updatePurchaseOrderSchema>;
export type AddPurchaseOrderLinesBody = z.infer<
  typeof addPurchaseOrderLinesSchema
>;
export type ScanReleaseLotBody = z.infer<typeof scanReleaseLotSchema>;
