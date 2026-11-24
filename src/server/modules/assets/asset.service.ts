import type { Asset, MaintenanceLogEntry } from "@/types/assets";
import type { AssetModelRow, AssetRow, MaintenanceLogRow } from "@/server/db/schema";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "@/server/shared/errors";
import type { ActorContext } from "@/server/shared/auth";
import { isAssetOperatorRole } from "@/server/shared/roles";
import { generateOperationalCode, todayDateString } from "@/server/shared/codes";
import { parseScanPayload } from "@/server/shared/qr";
import { resolveUniqueAssetCategoryCodePrefix } from "@/lib/asset-category";
import { resolvePurchaseUnit } from "@/lib/purchase-unit";
import { withTransaction, type DbSession } from "@/server/db/transaction";
import { BorrowLogService } from "@/server/modules/borrow-log/borrow-log.service";
import { BorrowLogRepository } from "@/server/modules/borrow-log/borrow-log.repository";
import { MaintenanceRepository } from "@/server/modules/maintenance/maintenance.repository";
import { maintenanceAssigneeSnapshot } from "@/server/modules/maintenance/maintenance-assignee";
import { PurchaseLotService } from "@/server/modules/purchase-lots/purchase-lot.service";
import { SupplierRepository } from "@/server/modules/suppliers/supplier.repository";
import { ProjectAssetAssignmentRepository } from "@/server/modules/projects/project-asset.repository";
import { CategoryRepository } from "@/server/modules/categories/category.repository";
import { AuditLogService } from "@/server/modules/audit-logs/audit-logs.service";
import { AUDIT_ACTION, AUDIT_ENTITY } from "@/server/modules/audit-logs/audit-events";
import { formatConditionNotes } from "@/lib/custom-condition";

import { AssetLifecycleService } from "./asset.lifecycle.service";
import { buildAssetFieldChanges } from "./asset.lifecycle.types";
import {
  AssetModelService,
  toAssetModelDTO,
  type AssetModelDTO,
  type BulkUnitsResult,
} from "./asset.model.service";
import {
  bulkCreateAssetsSchema,
  scanReleaseAssetSchema,
  scanReturnAssetSchema,
  type BulkCreateAssetsBody,
  type ScanReleaseAssetBody,
  type ScanReturnAssetBody,
} from "./asset.model.validation";
import { AssetRepository } from "./asset.repository";
import type { AssetDTOWithMeta, ListAssetsFilters } from "./asset.types";
import { withAssetMeta } from "./asset.types";
import {
  assetIdSchema,
  createAssetSchema,
  flagMaintenanceSchema,
  listAssetsQuerySchema,
  releaseAssetSchema,
  reportMissingSchema,
  returnAssetSchema,
  updateAssetSchema,
  type CreateAssetBody,
  type FlagMaintenanceBody,
  type ReleaseAssetBody,
  type ReportMissingBody,
  type ReturnAssetBody,
  type UpdateAssetBody,
} from "./asset.validation";

function redactAssetForActor(
  dto: AssetDTOWithMeta,
  actor?: ActorContext
): AssetDTOWithMeta {
  if (!actor) return dto;
  if (actor.role === "borrower") {
    return {
      ...dto,
      value: undefined,
      currentHolder: dto.currentHolder ? "In Custody" : undefined,
      department: undefined,
      notes: undefined,
      serialNumber: undefined,
      supplierId: undefined,
      purchaseDate: undefined,
      reservedForRequestId: dto.reservedForRequestId ? "reserved" : null,
      maintenanceHistory: [],
    };
  }
  if (!isAssetOperatorRole(actor.role)) {
    return {
      ...dto,
      value: undefined,
      maintenanceHistory: dto.maintenanceHistory.map(({ cost: _cost, ...entry }) => entry),
    };
  }
  return dto;
}

function isPgUniqueViolation(error: unknown): boolean {
  const candidates: unknown[] = [error];
  if (typeof error === "object" && error !== null && "cause" in error) {
    candidates.push((error as { cause: unknown }).cause);
  }
  return candidates.some(
    (e) =>
      typeof e === "object" &&
      e !== null &&
      "code" in e &&
      String((e as { code: unknown }).code) === "23505"
  );
}

function toDateString(value: Date | string | null | undefined): string {
  if (value === null || value === undefined) {
    return new Date().toISOString().slice(0, 10);
  }
  if (typeof value === "string") {
    return value.slice(0, 10);
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? new Date().toISOString().slice(0, 10)
      : value.toISOString().slice(0, 10);
  }
  return String(value).slice(0, 10);
}

function parseValue(value: string | null): number | undefined {
  if (value === null || value === undefined) {
    return undefined;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function padSeq(n: number, width = 3): string {
  return String(n).padStart(width, "0");
}

function assetCodeMatchesPrefix(code: string, prefix: string): boolean {
  const re = new RegExp(
    `^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}-\\d+$`,
    "i"
  );
  return re.test(code);
}

const ASSET_CODE_ALLOC_ATTEMPTS = 12;

/**
 * Maps a DB row → the frontend `Asset` contract (+ QR payload / model link).
 * Maintenance truth lives in `maintenance_logs` + lifecycle events — JSONB is unused.
 * Pass `maintenanceHistory` when loading a single asset for detail/print.
 */
export function toAssetDTO(
  row: AssetRow,
  maintenanceHistory: MaintenanceLogEntry[] = []
): AssetDTOWithMeta {
  const base: Asset & { modelId?: string } = {
    id: row.id,
    assetCode: row.assetCode,
    name: row.name,
    category: row.category,
    classification: row.classification || undefined,
    unit: row.unit || undefined,
    status: row.status,
    assignmentType: row.assignmentType,
    modelId: row.modelId ?? undefined,
    serialNumber: row.serialNumber ?? undefined,
    location: row.location,
    currentHolder: row.currentHolder ?? undefined,
    reservedForRequestId: row.reservedForRequestId ?? null,
    department: row.department ?? undefined,
    purchaseDate: row.purchaseDate ?? undefined,
    value: parseValue(row.value),
    supplierId: row.supplierId ?? undefined,
    imageUrl: row.imageUrl ?? undefined,
    notes: row.notes ?? undefined,
    isSandbox: row.isSandbox,
    lastUpdated: toDateString(row.lastUpdated),
    maintenanceHistory,
  };
  return withAssetMeta(base);
}

function maintenanceRowToHistoryEntry(row: MaintenanceLogRow): MaintenanceLogEntry {
  const costRaw = row.repairCost != null ? Number(row.repairCost) : undefined;
  return {
    id: row.id,
    date: row.dateLogged,
    type: row.isResolved
      ? "repair"
      : row.source === "manual_flag"
        ? "flagged"
        : "maintenance",
    description: row.notes?.trim() || row.logCode,
    technician: row.resolvedByName ?? row.loggedByName,
    cost: Number.isFinite(costRaw) ? costRaw : undefined,
  };
}

export type AssetScanResolveDTO = {
  kind: "asset";
  code: string;
  qrPayload: string;
  asset: AssetDTOWithMeta;
  suggestedAction: "release" | "return" | "project" | "blocked";
  reason?: string;
};

const TRACKED_UPDATE_FIELDS: (keyof AssetRow)[] = [
  "assetCode",
  "name",
  "category",
  "classification",
  "unit",
  "status",
  "assignmentType",
  "modelId",
  "serialNumber",
  "location",
  "currentHolder",
  "department",
  "purchaseDate",
  "value",
  "supplierId",
  "imageUrl",
  "notes",
];

export class AssetService {
  private readonly auditLogs = new AuditLogService();

  constructor(
    private readonly assetRepository: AssetRepository = new AssetRepository(),
    private readonly lifecycleService: AssetLifecycleService = new AssetLifecycleService(),
    private readonly borrowLogs: BorrowLogService = new BorrowLogService(),
    private readonly borrowLogRepo: BorrowLogRepository = new BorrowLogRepository(),
    private readonly maintenanceRepo: MaintenanceRepository = new MaintenanceRepository(),
    private readonly purchaseLots: PurchaseLotService = new PurchaseLotService(),
    private readonly suppliers: SupplierRepository = new SupplierRepository(),
    private readonly projectAssignments: ProjectAssetAssignmentRepository = new ProjectAssetAssignmentRepository(),
    private readonly taxonomy: CategoryRepository = new CategoryRepository(),
    private readonly models: AssetModelService = new AssetModelService()
  ) {}

  private async resolveAssetCategoryName(
    rawName: string,
    tenantId?: string
  ): Promise<string> {
    const found = await this.taxonomy.findByTypeAndName(
      "asset",
      rawName,
      undefined,
      tenantId
    );
    if (!found) {
      throw new BadRequestError(
        `Unknown asset category “${rawName}”. Add it under Settings → Categories first.`
      );
    }
    return found.name;
  }

  /** Resolve specific category + denormalized general classification label. */
  private async resolveAssetCategoryAndClassification(
    rawName: string,
    tenantId?: string,
    explicitClassification?: string | null
  ): Promise<{ categoryName: string; classification: string }> {
    const found = await this.taxonomy.findByTypeAndName(
      "asset",
      rawName,
      undefined,
      tenantId
    );
    if (!found) {
      throw new BadRequestError(
        `Unknown asset category “${rawName}”. Add it under Settings → Categories first.`
      );
    }

    const explicit = (explicitClassification ?? "").trim();
    if (explicit) {
      const classRow = await this.taxonomy.findByTypeAndName(
        "asset_class",
        explicit,
        undefined,
        tenantId
      );
      if (!classRow) {
        throw new BadRequestError(
          `Unknown asset classification “${explicit}”. Add it under Settings → Categories first.`
        );
      }
      return { categoryName: found.name, classification: classRow.name };
    }

    const fromParent =
      await this.taxonomy.resolveAssetClassificationForCategoryName(
        found.name,
        undefined,
        tenantId
      );
    return { categoryName: found.name, classification: fromParent };
  }

  private async resolveTenantAssetCategoryCodePrefix(
    categoryName: string,
    tenantId?: string,
    session?: DbSession
  ): Promise<string> {
    const rows = await this.taxonomy.listByType("asset", session, tenantId);
    const peerNames = rows.map((row) => row.name);
    return resolveUniqueAssetCategoryCodePrefix(categoryName, peerNames);
  }

  /** Next `{PREFIX}-{NNN}` — first free slot from 001 upward. */
  async peekNextAssetCode(categoryLabel: string, tenantId?: string): Promise<{
    assetCode: string;
    prefix: string;
  }> {
    const categoryName = await this.resolveAssetCategoryName(
      categoryLabel,
      tenantId
    );
    const prefix = await this.resolveTenantAssetCategoryCodePrefix(
      categoryName,
      tenantId
    );
    const assetCode = await this.nextAssetCodeForPrefix(prefix, undefined, tenantId);
    return { assetCode, prefix };
  }

  private async nextAssetCodeForPrefix(
    prefix: string,
    session?: DbSession,
    tenantId?: string
  ): Promise<string> {
    const seq = await this.models.repository.firstAvailableSequenceForPrefix(
      prefix,
      session,
      tenantId
    );
    return `${prefix}-${padSeq(seq)}`;
  }

  private resolveListAssetFilters(
    rawQuery: unknown,
    actor?: ActorContext
  ): ListAssetsFilters {
    const parsed = listAssetsQuerySchema.parse(rawQuery ?? {});
    const filters: ListAssetsFilters = {
      ...parsed,
      statuses:
        parsed.statuses && parsed.statuses.length > 0
          ? (parsed.statuses as ListAssetsFilters["statuses"])
          : parsed.status
            ? [parsed.status]
            : undefined,
      categories:
        parsed.categories && parsed.categories.length > 0
          ? parsed.categories
          : parsed.category
            ? [parsed.category]
            : undefined,
      classifications:
        parsed.classifications && parsed.classifications.length > 0
          ? parsed.classifications
          : parsed.classification
            ? [parsed.classification]
            : undefined,
      status: undefined,
      category: undefined,
      classification: undefined,
    };

    if (actor?.role === "borrower") {
      // Never trust client department filters — session only.
      delete (filters as { departmentHeldId?: string }).departmentHeldId;
      filters.borrowerSafeSearch = true;
      if (!filters.catalog) {
        if (!actor.departmentId) {
          throw new BadRequestError(
            "Your account is not linked to a department. Ask Property Custodian to assign one."
          );
        }
        filters.departmentHeldId = actor.departmentId;
      }
    }

    return filters;
  }

  async listAssets(
    rawQuery: unknown,
    tenantId?: string,
    actor?: ActorContext
  ): Promise<AssetDTOWithMeta[]> {
    const filters = this.resolveListAssetFilters(rawQuery, actor);
    const rows = await this.assetRepository.findMany(
      filters,
      undefined,
      tenantId
    );
    const dtos = await this.withOpenProjectCustodyHolders(
      rows.map((row) => toAssetDTO(row)),
      tenantId
    );
    return dtos.map((d) => redactAssetForActor(d, actor));
  }

  async listAssetsPaginated(
    rawQuery: unknown,
    tenantId?: string,
    actor?: ActorContext
  ): Promise<
    import("@/types/filters").PaginatedResponse<AssetDTOWithMeta> & {
      assignmentTypeCounts: Record<
        "all" | "borrowable" | "assignable" | "fixed",
        number
      >;
    }
  > {
    const filters = this.resolveListAssetFilters(rawQuery, actor);
    if (!filters.limit) {
      throw new BadRequestError("limit is required for paginated asset lists.");
    }

    const { rows, total } = await this.assetRepository.findManyWithMeta(
      filters,
      undefined,
      tenantId
    );
    const dtos = await this.withOpenProjectCustodyHolders(
      rows.map((row) => toAssetDTO(row)),
      tenantId
    );

    const redacted = dtos.map((d) => redactAssetForActor(d, actor));

    const page = filters.page ?? 1;
    const limit = filters.limit;
    const grouped = await this.assetRepository.countGroupedByAssignmentType(
      filters,
      undefined,
      tenantId
    );

    return {
      data: redacted,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      assignmentTypeCounts: {
        all: grouped.borrowable + grouped.assignable + grouped.fixed,
        borrowable: grouped.borrowable,
        assignable: grouped.assignable,
        fixed: grouped.fixed,
      },
    };
  }

  async getAssetById(
    rawId: string,
    tenantId?: string,
    actor?: ActorContext
  ): Promise<AssetDTOWithMeta> {
    const id = assetIdSchema.parse(rawId);
    const row = await this.assetRepository.findById(id, undefined, tenantId);

    if (!row) {
      throw new NotFoundError("Asset", id);
    }

    const maintRows = await this.maintenanceRepo.listByAssetId(id, undefined, tenantId);
    const [dto] = await this.withOpenProjectCustodyHolders(
      [toAssetDTO(row, maintRows.map(maintenanceRowToHistoryEntry))],
      tenantId
    );
    return redactAssetForActor(dto!, actor);
  }

  async getAssetByCode(
    rawCode: string,
    tenantId?: string,
    actor?: ActorContext
  ): Promise<AssetDTOWithMeta> {
    const parsed = parseScanPayload(rawCode);
    if (!parsed.code) {
      throw new BadRequestError("Asset code is required.");
    }
    const row = await this.assetRepository.findByAssetCode(parsed.code, undefined, tenantId);
    if (!row) {
      throw new NotFoundError("Asset", parsed.code);
    }
    const maintRows = await this.maintenanceRepo.listByAssetId(
      row.id,
      undefined,
      tenantId
    );
    const [dto] = await this.withOpenProjectCustodyHolders(
      [toAssetDTO(row, maintRows.map(maintenanceRowToHistoryEntry))],
      tenantId
    );
    return redactAssetForActor(dto!, actor);
  }

  async listUnitsForModel(
    rawModelId: string,
    tenantId?: string,
    actor?: ActorContext
  ): Promise<AssetDTOWithMeta[]> {
    const model = await this.models.requireModel(rawModelId, tenantId);
    const rows = await this.assetRepository.findByModelId(model.id, undefined, tenantId);
    const dtos = await this.withOpenProjectCustodyHolders(
      rows.map((row) => toAssetDTO(row)),
      tenantId
    );
    return dtos.map((d) => redactAssetForActor(d, actor));
  }

  /**
   * If an open project assignment or active borrow log exists but
   * assets.current_holder was cleared, surface the holder so the UI does not
   * show "Available" / allow Issue.
   */
  private async withOpenProjectCustodyHolders(
    dtos: AssetDTOWithMeta[],
    tenantId?: string
  ): Promise<AssetDTOWithMeta[]> {
    const missingHolderIds = dtos
      .filter((d) => !d.currentHolder)
      .map((d) => d.id);
    if (missingHolderIds.length === 0) return dtos;

    const projectLabels =
      await this.projectAssignments.findOpenHolderLabelsByAssetIds(
        missingHolderIds,
        undefined,
        tenantId
      );
    const stillMissing = missingHolderIds.filter((id) => !projectLabels.has(id));
    const borrowLabels =
      stillMissing.length === 0
        ? new Map<string, string>()
        : await this.borrowLogRepo.findActiveHolderLabelsByAssetIds(
            stillMissing,
            undefined,
            tenantId
          );

    if (projectLabels.size === 0 && borrowLabels.size === 0) return dtos;

    return dtos.map((d) => {
      if (d.currentHolder) return d;
      const label = projectLabels.get(d.id) ?? borrowLabels.get(d.id);
      return label ? { ...d, currentHolder: label } : d;
    });
  }

  async resolveScan(rawCode: string, tenantId?: string): Promise<AssetScanResolveDTO> {
    const asset = await this.getAssetByCode(rawCode, tenantId);
    const openBorrow = await this.borrowLogRepo.findActiveByAssetId(
      asset.id,
      undefined,
      tenantId
    );
    const openProject = await this.projectAssignments.findOpenByAssetId(
      asset.id,
      undefined,
      tenantId
    );

    if (openProject) {
      return {
        kind: "asset",
        code: asset.assetCode,
        qrPayload: asset.qrPayload,
        asset,
        suggestedAction: "project",
        reason:
          "Asset is assigned to a project. Use the project panel for return / damage.",
      };
    }

    if (openBorrow || asset.currentHolder) {
      return {
        kind: "asset",
        code: asset.assetCode,
        qrPayload: asset.qrPayload,
        asset,
        suggestedAction: "return",
        reason: asset.currentHolder
          ? `Currently held by ${asset.currentHolder}.`
          : "Open borrow log found.",
      };
    }

    if (asset.assignmentType === "fixed" && !openBorrow && !openProject && !asset.currentHolder) {
      return {
        kind: "asset",
        code: asset.assetCode,
        qrPayload: asset.qrPayload,
        asset,
        suggestedAction: "blocked",
        reason: "Fixed assets cannot be borrowed or assigned.",
      };
    }

    if (asset.assignmentType === "assignable") {
      return {
        kind: "asset",
        code: asset.assetCode,
        qrPayload: asset.qrPayload,
        asset,
        suggestedAction: "project",
        reason:
          "Assignable asset — assign via a project, not the borrow release flow.",
      };
    }

    if (asset.status !== "active") {
      return {
        kind: "asset",
        code: asset.assetCode,
        qrPayload: asset.qrPayload,
        asset,
        suggestedAction: "blocked",
        reason: `Asset status is “${asset.status}” and cannot be released.`,
      };
    }

    return {
      kind: "asset",
      code: asset.assetCode,
      qrPayload: asset.qrPayload,
      asset,
      suggestedAction: "release",
      reason: "Available for release to a borrower.",
    };
  }

  async createAsset(
    rawInput: unknown,
    actor: ActorContext
  ): Promise<AssetDTOWithMeta> {
    const input: CreateAssetBody = createAssetSchema.parse(rawInput);
    const { categoryName, classification } =
      await this.resolveAssetCategoryAndClassification(
        input.category,
        actor.tenantId,
        input.classification
      );
    const codePrefix = await this.resolveTenantAssetCategoryCodePrefix(
      categoryName,
      actor.tenantId
    );
    const preferredRaw = input.assetCode?.trim().toUpperCase() || null;
    const preferredCode =
      preferredRaw && assetCodeMatchesPrefix(preferredRaw, codePrefix)
        ? preferredRaw
        : null;

    if (input.supplierId) {
      const supplier = await this.suppliers.findById(
        input.supplierId,
        undefined,
        actor.tenantId
      );
      if (!supplier || supplier.status !== "active") {
        throw new NotFoundError("Supplier", input.supplierId);
      }
    }

    if (input.modelId) {
      await this.models.requireModel(input.modelId, actor.tenantId);
    }

    let lastError: unknown;
    for (let attempt = 0; attempt < ASSET_CODE_ALLOC_ATTEMPTS; attempt++) {
      try {
        return await withTransaction(async (tx) => {
          const assetCode =
            attempt === 0 && preferredCode
              ? preferredCode
              : await this.nextAssetCodeForPrefix(codePrefix, tx, actor.tenantId);

          const now = new Date();
          const row = await this.assetRepository.create(
            {
              tenantId: actor.tenantId,
              assetCode,
              name: input.name,
              category: categoryName,
              classification,
              unit: resolvePurchaseUnit("asset", input.unit),
              status: input.status ?? "active",
              assignmentType: input.assignmentType ?? "borrowable",
              modelId: input.modelId ?? null,
              location: input.location,
              serialNumber: input.serialNumber ?? null,
              // Custody only via release / project assign — never invent a holder on create.
              currentHolder: null,
              department: input.department ?? null,
              purchaseDate: input.purchaseDate ?? null,
              value: input.value !== undefined ? input.value.toFixed(2) : null,
              supplierId: input.supplierId ?? null,
              imageUrl: input.imageUrl ?? null,
              notes: input.notes ?? null,
              isSandbox: input.isSandbox ?? false,
              maintenanceHistory: [],
              lastUpdated: now,
            },
            tx
          );

          await this.lifecycleService.record(
            {
              assetId: row.id,
              assetCode: row.assetCode,
              eventType: "created",
              actor,
              toStatus: row.status,
              toHolder: row.currentHolder,
              payload: {
                snapshot: {
                  name: row.name,
                  category: row.category,
                  location: row.location,
                  modelId: row.modelId,
                },
              },
            },
            tx
          );

          if (row.status === "needs_repair") {
            await this.ensureOpenMaintenanceLogForAsset(row, actor, {
              via: "asset_create",
              fromStatus: row.status,
              notes:
                input.notes?.trim() ||
                "Registered with needs_repair status.",
            }, tx);
          }

          // Record acquisition cost history when unit value is known.
          if (input.value !== undefined) {
            await this.purchaseLots.recordLot(
              {
                tenantId: actor.tenantId,
                itemType: "asset",
                assetId: row.id,
                itemCode: row.assetCode,
                itemName: row.name,
                supplierId: input.supplierId ?? null,
                quantity: 1,
                unitCost: input.value.toFixed(2),
                purchasedOn: input.purchaseDate ?? todayDateString(),
                notes: input.notes ?? null,
                recordedByUserId: actor.userId,
                recordedByName: actor.displayName,
              },
              tx
            );
          }

          await this.auditLogs.log(
            {
              entityType: AUDIT_ENTITY.asset,
              entityId: row.id,
              action: AUDIT_ACTION.created,
              actorName: actor.displayName,
              actorUserId: actor.userId,
              notes: `Created asset ${row.assetCode} (${row.name}).`,
              metadata: {
                assetCode: row.assetCode,
                category: row.category,
                status: row.status,
                assignmentType: row.assignmentType,
                supplierId: row.supplierId,
              },
            },
            tx
          );

          return toAssetDTO(row);
        });
      } catch (error) {
        lastError = error;
        if (isPgUniqueViolation(error)) {
          // Prefetch can go stale while the form is open — allocate the next free code.
          continue;
        }
        throw error;
      }
    }

    if (isPgUniqueViolation(lastError)) {
      throw new ConflictError(
        "Could not allocate a unique asset code. Please try again."
      );
    }
    throw lastError instanceof Error
      ? lastError
      : new ConflictError("Asset code already exists.");
  }

  /**
   * One-shot: catalog model + N individually coded/QR units.
   * Scenario: "Epson 310 Printer" × 30 pieces.
   */
  async bulkCreate(
    rawInput: unknown,
    actor: ActorContext
  ): Promise<BulkUnitsResult> {
    const input: BulkCreateAssetsBody = bulkCreateAssetsSchema.parse(rawInput);
    const { categoryName, classification } =
      await this.resolveAssetCategoryAndClassification(
        input.category,
        actor.tenantId,
        input.classification
      );

    if (input.supplierId) {
      const supplier = await this.suppliers.findById(
        input.supplierId,
        undefined,
        actor.tenantId
      );
      if (!supplier || supplier.status !== "active") {
        throw new NotFoundError("Supplier", input.supplierId);
      }
    }

    return withTransaction(async (tx) => {
      const modelRow = await this.models.repository.create({
        tenantId: actor.tenantId,
        modelCode: input.modelCode,
        name: input.name,
        category: categoryName,
        classification,
        description: input.description ?? null,
        manufacturer: input.manufacturer ?? null,
        defaultAssignmentType: input.assignmentType ?? "borrowable",
        defaultLocation: input.location,
        defaultUnitValue:
          input.unitValue !== undefined
            ? input.unitValue.toFixed(2)
            : input.defaultUnitValue !== undefined
              ? input.defaultUnitValue.toFixed(2)
              : null,
        imageUrl: input.imageUrl ?? null,
        notes: input.notes ?? null,
        createdByUserId: actor.userId,
        createdByName: actor.displayName,
      });

      const units = await this.mintUnits(
        {
          model: modelRow,
          quantity: input.quantity,
          codePrefix: input.codePrefix ?? input.modelCode,
          location: input.location,
          assignmentType: input.assignmentType ?? "borrowable",
          department: input.department,
          purchaseDate: input.purchaseDate,
          unitValue: input.unitValue,
          supplierId: input.supplierId,
          notes: input.notes,
          serialNumbers: input.serialNumbers,
        },
        actor,
        tx
      );

      return {
        model: toAssetModelDTO(modelRow, units.length, units.length),
        units,
        createdCount: units.length,
      };
    });
  }

  /** Add more physical units under an existing model. */
  async registerUnits(
    rawModelId: string,
    rawInput: unknown,
    actor: ActorContext
  ): Promise<BulkUnitsResult> {
    const model = await this.models.requireModel(rawModelId, actor.tenantId);
    const input = this.models.parseBulkUnits(rawInput);
    this.models.assertSerials(input.quantity, input.serialNumbers);

    if (input.supplierId) {
      const supplier = await this.suppliers.findById(
        input.supplierId,
        undefined,
        actor.tenantId
      );
      if (!supplier || supplier.status !== "active") {
        throw new NotFoundError("Supplier", input.supplierId);
      }
    }

    const location =
      input.location ?? model.defaultLocation ?? null;
    if (!location?.trim()) {
      throw new BadRequestError(
        "location is required when registering units (set model defaultLocation or pass location)."
      );
    }

    return withTransaction(async (tx) => {
      const units = await this.mintUnits(
        {
          model,
          quantity: input.quantity,
          codePrefix: input.codePrefix ?? model.modelCode,
          location,
          assignmentType:
            input.assignmentType ?? model.defaultAssignmentType ?? "borrowable",
          department: input.department,
          purchaseDate: input.purchaseDate,
          unitValue:
            input.unitValue ??
            (model.defaultUnitValue != null
              ? Number(model.defaultUnitValue)
              : undefined),
          supplierId: input.supplierId,
          notes: input.notes,
          serialNumbers: input.serialNumbers,
        },
        actor,
        tx
      );

      const unitCount = await this.models.repository.countUnits(model.id, tx);
      const availableCount = await this.models.repository.countAvailableUnits(
        model.id,
        tx
      );

      return {
        model: toAssetModelDTO(model, unitCount, availableCount),
        units,
        createdCount: units.length,
      };
    });
  }

  private async mintUnits(
    args: {
      model: AssetModelRow;
      quantity: number;
      codePrefix: string;
      location: string;
      assignmentType: "borrowable" | "assignable" | "fixed";
      department?: string;
      purchaseDate?: string;
      unitValue?: number;
      supplierId?: string | null;
      notes?: string;
      serialNumbers?: string[];
    },
    actor: ActorContext,
    tx: DbSession
  ): Promise<AssetDTOWithMeta[]> {
    const startSeq =
      (await this.models.repository.maxUnitSequenceForPrefix(
        args.codePrefix,
        tx,
        actor.tenantId
      )) + 1;

    const created: AssetDTOWithMeta[] = [];
    const now = new Date();

    for (let i = 0; i < args.quantity; i++) {
      const seq = startSeq + i;
      const assetCode = `${args.codePrefix}-${padSeq(seq)}`;
      const serial = args.serialNumbers?.[i]?.trim() || null;

      try {
        const row = await this.assetRepository.create(
          {
            tenantId: actor.tenantId,
            assetCode,
            name: args.model.name,
            category: args.model.category,
            classification: args.model.classification || "",
            unit: resolvePurchaseUnit("asset", null),
            status: "active",
            assignmentType: args.assignmentType,
            modelId: args.model.id,
            location: args.location,
            serialNumber: serial,
            currentHolder: null,
            department: args.department ?? null,
            purchaseDate: args.purchaseDate ?? null,
            value:
              args.unitValue !== undefined
                ? args.unitValue.toFixed(2)
                : args.model.defaultUnitValue,
            supplierId: args.supplierId ?? null,
            imageUrl: args.model.imageUrl,
            notes: args.notes ?? args.model.notes,
            maintenanceHistory: [],
            lastUpdated: now,
          },
          tx
        );

        await this.lifecycleService.record(
          {
            assetId: row.id,
            assetCode: row.assetCode,
            eventType: "created",
            actor,
            toStatus: row.status,
            toHolder: null,
            payload: {
              snapshot: {
                name: row.name,
                category: row.category,
                location: row.location,
                modelId: row.modelId,
                bulk: true,
                sequence: seq,
              },
            },
          },
          tx
        );

        if (args.unitValue !== undefined) {
          await this.purchaseLots.recordLot(
            {
              tenantId: actor.tenantId,
              itemType: "asset",
              assetId: row.id,
              itemCode: row.assetCode,
              itemName: row.name,
              supplierId: args.supplierId ?? null,
              quantity: 1,
              unitCost: args.unitValue.toFixed(2),
              purchasedOn: args.purchaseDate ?? todayDateString(),
              notes: args.notes ?? null,
              recordedByUserId: actor.userId,
              recordedByName: actor.displayName,
            },
            tx
          );
        }

        created.push(toAssetDTO(row));
      } catch (error) {
        if (isPgUniqueViolation(error)) {
          throw new ConflictError(
            `Asset code ${assetCode} already exists. Choose another codePrefix.`
          );
        }
        throw error;
      }
    }

    return created;
  }

  async updateAsset(
    rawId: string,
    rawInput: unknown,
    actor: ActorContext
  ): Promise<AssetDTOWithMeta> {
    const id = assetIdSchema.parse(rawId);
    const input: UpdateAssetBody = updateAssetSchema.parse(rawInput);

    const existing = await this.assetRepository.findById(id, undefined, actor.tenantId);
    if (!existing) {
      throw new NotFoundError("Asset", id);
    }

    if (input.supplierId) {
      const supplier = await this.suppliers.findById(
        input.supplierId,
        undefined,
        actor.tenantId
      );
      if (!supplier || supplier.status !== "active") {
        throw new NotFoundError("Supplier", input.supplierId);
      }
    }

    if (input.modelId) {
      await this.models.requireModel(input.modelId, actor.tenantId);
    }

    let categoryName: string | undefined;
    let classification: string | undefined;
    if (input.category !== undefined || input.classification !== undefined) {
      const resolved = await this.resolveAssetCategoryAndClassification(
        input.category ?? existing.category,
        actor.tenantId,
        input.classification !== undefined
          ? input.classification
          : input.category !== undefined
            ? undefined
            : existing.classification
      );
      categoryName = resolved.categoryName;
      classification = resolved.classification;
    }

    if (input.status !== undefined && input.status !== existing.status) {
      if (input.status === "retired" || input.status === "out_of_service") {
        const open = await this.borrowLogRepo.findActiveByAssetId(
          id,
          undefined,
          actor.tenantId
        );
        const openProject = await this.projectAssignments.findOpenByAssetId(
          id,
          undefined,
          actor.tenantId
        );
        if (open || openProject || existing.currentHolder) {
          throw new ConflictError(
            "Return the asset from custody (borrow log or project) before retiring or marking out of service."
          );
        }
      }
      if (input.status === "active" && existing.status === "needs_repair") {
        const openMaint = await this.maintenanceRepo.countOpenByAssetId(id);
        if (openMaint > 0) {
          throw new ConflictError(
            "Resolve open maintenance logs before marking this asset active."
          );
        }
      }
    }

    try {
      const updated = await this.assetRepository.update(id, {
        ...(input.assetCode !== undefined ? { assetCode: input.assetCode } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(categoryName !== undefined ? { category: categoryName } : {}),
        ...(classification !== undefined ? { classification } : {}),
        ...(input.unit !== undefined
          ? { unit: resolvePurchaseUnit("asset", input.unit) }
          : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.assignmentType !== undefined ? { assignmentType: input.assignmentType } : {}),
        ...(input.modelId !== undefined ? { modelId: input.modelId } : {}),
        ...(input.location !== undefined ? { location: input.location } : {}),
        ...(input.serialNumber !== undefined
          ? { serialNumber: input.serialNumber }
          : {}),
        ...(input.department !== undefined ? { department: input.department } : {}),
        ...(input.purchaseDate !== undefined
          ? { purchaseDate: input.purchaseDate }
          : {}),
        ...(input.value !== undefined ? { value: input.value.toFixed(2) } : {}),
        ...(input.supplierId !== undefined
          ? { supplierId: input.supplierId }
          : {}),
        ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.isSandbox !== undefined ? { isSandbox: input.isSandbox } : {}),
        lastUpdated: new Date(),
      });

      if (!updated) {
        throw new NotFoundError("Asset", id);
      }

      const changes = buildAssetFieldChanges(
        existing,
        updated,
        TRACKED_UPDATE_FIELDS
      );

      if (Object.keys(changes).length > 0) {
        await this.lifecycleService.record({
          assetId: updated.id,
          assetCode: updated.assetCode,
          eventType: "updated",
          actor,
          fromStatus: existing.status,
          toStatus: updated.status,
          fromHolder: existing.currentHolder,
          toHolder: updated.currentHolder,
          payload: { changes },
        });

        if (existing.status !== updated.status) {
          await this.lifecycleService.record({
            assetId: updated.id,
            assetCode: updated.assetCode,
            eventType: "status_changed",
            actor,
            fromStatus: existing.status,
            toStatus: updated.status,
            payload: {
              via:
                updated.status === "needs_repair"
                  ? "flagged_maintenance"
                  : "update",
            },
          });
        }
      }

      if (existing.status !== updated.status) {
        await this.auditLogs.log({
          entityType: AUDIT_ENTITY.asset,
          entityId: updated.id,
          action:
            updated.status === "retired"
              ? AUDIT_ACTION.retired
              : AUDIT_ACTION.statusChanged,
          actorName: actor.displayName,
          actorUserId: actor.userId,
          notes: `Asset ${updated.assetCode} status changed from ${existing.status} to ${updated.status}.`,
          metadata: {
            assetCode: updated.assetCode,
            fromStatus: existing.status,
            toStatus: updated.status,
          },
        });
      }

      // Editing Condition → Needs Repair (or saving while already needs_repair
      // with a missing open log) must open a Maintenance Logs entry.
      if (updated.status === "needs_repair") {
        await this.ensureOpenMaintenanceLogForAsset(updated, actor, {
          via:
            existing.status !== "needs_repair" ? "asset_edit" : "asset_edit_heal",
          fromStatus: existing.status,
          notes:
            input.notes?.trim() ||
            existing.notes?.trim() ||
            "Marked needs repair via asset edit.",
        });
      }

      return toAssetDTO(updated);
    } catch (error) {
      if (error instanceof NotFoundError) {
        throw error;
      }
      if (error instanceof ConflictError) {
        throw error;
      }
      if (isPgUniqueViolation(error)) {
        throw new ConflictError("Asset code already exists.");
      }
      throw error;
    }
  }

  async deleteAsset(rawId: string, actor: ActorContext): Promise<void> {
    const id = assetIdSchema.parse(rawId);
    const existing = await this.assetRepository.findById(id, undefined, actor.tenantId);

    if (!existing) {
      throw new NotFoundError("Asset", id);
    }

    // Record first — history survives FK set-null after delete.
    await this.lifecycleService.record({
      assetId: existing.id,
      assetCode: existing.assetCode,
      eventType: "deleted",
      actor,
      fromStatus: existing.status,
      fromHolder: existing.currentHolder,
      payload: {
        snapshot: {
          name: existing.name,
          category: existing.category,
          location: existing.location,
          modelId: existing.modelId,
          assignmentType: existing.assignmentType,
          currentHolder: existing.currentHolder,
        },
      },
    });

    await this.auditLogs.log({
      entityType: AUDIT_ENTITY.asset,
      entityId: existing.id,
      action: AUDIT_ACTION.deleted,
      actorName: actor.displayName,
      actorUserId: actor.userId,
      notes: `Deleted asset ${existing.assetCode} (${existing.name}).`,
      metadata: {
        assetCode: existing.assetCode,
        category: existing.category,
        previousStatus: existing.status,
      },
    });

    await this.projectAssignments.deleteByAssetId(id, undefined, actor.tenantId);

    const deleted = await this.assetRepository.delete(id, undefined, actor.tenantId);
    if (!deleted) {
      throw new NotFoundError("Asset", id);
    }
  }

  /**
   * Accountability path: delegates to BorrowLogService (log + holder + lifecycle in one TX).
   * Prefer this or POST /api/borrow-log — they share the same custody ledger.
   */
  async releaseAsset(
    rawId: string,
    rawInput: unknown,
    actor: ActorContext
  ): Promise<AssetDTOWithMeta> {
    const id = assetIdSchema.parse(rawId);
    const input: ReleaseAssetBody = releaseAssetSchema.parse(rawInput ?? {});
    const existing = await this.assetRepository.findById(id, undefined, actor.tenantId);

    if (!existing) {
      throw new NotFoundError("Asset", id);
    }

    if (existing.assignmentType === "fixed") {
      throw new BadRequestError(
        "Fixed assets such as buildings cannot be borrowed or assigned."
      );
    }

    const custodyKind =
      input.custodyKind ??
      (existing.assignmentType === "assignable" ? "assignment" : "borrow");

    if (custodyKind === "borrow" && existing.assignmentType !== "borrowable") {
      throw new BadRequestError(
        "This asset is assignable. Use assignment custody with a department or project destination."
      );
    }
    if (custodyKind === "assignment" && existing.assignmentType !== "assignable") {
      throw new BadRequestError(
        "This asset is borrowable. Use a due-dated borrow release instead."
      );
    }

    await this.borrowLogs.release(
      {
        assetId: id,
        custodyKind,
        source: "admin_manual",
        departmentId: input.departmentId,
        projectId: input.projectId,
        borrowerName:
          input.assignedToName?.trim() ||
          input.borrowerName?.trim() ||
          undefined,
        borrowerEmail: input.borrowerEmail || undefined,
        borrowerPhone: input.borrowerPhone || undefined,
        dueDate:
          custodyKind === "borrow"
            ? (input.expectedReturnDate ?? this.borrowLogs.defaultDueDate())
            : null,
        requestedByName: input.requestedByName,
        notes: input.notes,
        requestId: input.requestId,
      },
      actor
    );

    return this.getAssetById(id);
  }

  /** Operator scan → release (QR payload or bare asset code). */
  async scanRelease(
    rawInput: unknown,
    actor: ActorContext
  ): Promise<AssetDTOWithMeta> {
    const input: ScanReleaseAssetBody = scanReleaseAssetSchema.parse(rawInput);
    const asset = await this.getAssetByCode(input.code);
    const { code: _code, ...releaseBody } = input;
    return this.releaseAsset(asset.id, releaseBody, actor);
  }

  /**
   * Returns via active borrow log (required). No holder-only side updates.
   */
  async returnAsset(
    rawId: string,
    rawInput: unknown,
    actor: ActorContext
  ): Promise<AssetDTOWithMeta> {
    const id = assetIdSchema.parse(rawId);
    const input: ReturnAssetBody = returnAssetSchema.parse(rawInput);

    const existing = await this.assetRepository.findById(id, undefined, actor.tenantId);
    if (!existing) {
      throw new NotFoundError("Asset", id);
    }

    const open = await this.borrowLogRepo.findActiveByAssetId(id);
    if (!open) {
      const projectOpen = await this.projectAssignments.findOpenByAssetId(id);
      if (projectOpen) {
        throw new ConflictError(
          "This asset is assigned to a project. Return it from the project detail panel (Assigned assets), not the borrow return API."
        );
      }
      if (existing.currentHolder) {
        throw new ConflictError(
          `Asset shows holder “${existing.currentHolder}” but has no active borrow log. Return via the project assignment or fix the custody record.`
        );
      }
      throw new ConflictError(
        "No active borrow log for this asset. Use the borrow return path to keep the custody ledger consistent."
      );
    }

    const conditionKey = input.condition.trim().toLowerCase().replace(/\s+/g, "_");
    const condition =
      conditionKey === "good" ||
      conditionKey === "damaged" ||
      conditionKey === "needs_repair"
        ? (conditionKey as "good" | "damaged" | "needs_repair")
        : "good";

    const flagMaintenance =
      input.flagMaintenance ||
      input.status === "needs_repair" ||
      conditionKey === "needs_repair" ||
      conditionKey === "damaged";

    await this.borrowLogs.returnLog(
      open.id,
      {
        condition,
        conditionNotes:
          condition === conditionKey ? undefined : input.condition,
        flagMaintenance,
      },
      actor
    );

    // Optional explicit status override after return (rare)
    if (input.status && input.status !== "needs_repair") {
      const after = await this.assetRepository.findById(id, undefined, actor.tenantId);
      if (after && after.status !== input.status) {
        await this.assetRepository.update(id, {
          status: input.status,
          lastUpdated: new Date(),
        });
        await this.lifecycleService.record({
          assetId: id,
          assetCode: existing.assetCode,
          eventType: "status_changed",
          actor,
          fromStatus: after.status,
          toStatus: input.status,
          payload: { via: "return_status_override" },
        });
      }
    }

    return this.getAssetById(id);
  }

  /** Operator scan → receive/return (QR payload or bare asset code). */
  async scanReturn(
    rawInput: unknown,
    actor: ActorContext
  ): Promise<AssetDTOWithMeta> {
    const input: ScanReturnAssetBody = scanReturnAssetSchema.parse(rawInput);
    const asset = await this.getAssetByCode(input.code);
    const { code: _code, ...returnBody } = input;
    return this.returnAsset(asset.id, returnBody, actor);
  }

  /**
   * Ensure a needs_repair asset has an open maintenance log + lifecycle flag.
   * Used by edit/create status paths so Maintenance Logs stays the repair hub.
   */
  private async ensureOpenMaintenanceLogForAsset(
    asset: AssetRow,
    actor: ActorContext,
    opts: { via: string; fromStatus: string; notes: string },
    session?: DbSession
  ): Promise<void> {
    const run = async (tx: DbSession) => {
      const openCount = await this.maintenanceRepo.countOpenByAssetId(
        asset.id,
        tx
      );
      if (openCount > 0) return;

      const openBorrow = await this.borrowLogRepo.findActiveByAssetId(
        asset.id,
        tx,
        actor.tenantId
      );
      const assignedToName = maintenanceAssigneeSnapshot({
        borrowerName: openBorrow?.borrowerName,
        currentHolder: asset.currentHolder,
      });

      const mntCode = generateOperationalCode("MNT");
      await this.maintenanceRepo.create(
        {
          tenantId: asset.tenantId ?? actor.tenantId,
          logCode: mntCode,
          assetId: asset.id,
          assetCode: asset.assetCode,
          assetName: asset.name,
          category: asset.category,
          condition: "needs_maintenance",
          source: "manual_flag",
          dateLogged: todayDateString(),
          loggedByUserId: actor.userId,
          loggedByName: actor.displayName,
          notes: opts.notes,
          isResolved: false,
          resolutionDate: null,
          resolutionNotes: null,
          resolvedByUserId: null,
          resolvedByName: null,
          repairCost: null,
          repairParts: [],
          relatedBorrowLogCode: openBorrow?.logCode ?? null,
          assignedToName,
          scheduledDate: null,
        },
        tx
      );

      await this.lifecycleService.record(
        {
          assetId: asset.id,
          assetCode: asset.assetCode,
          eventType: "flagged_maintenance",
          actor,
          fromStatus: opts.fromStatus,
          toStatus: "needs_repair",
          fromHolder: asset.currentHolder,
          toHolder: asset.currentHolder,
          payload: {
            via: opts.via,
            maintenanceLogCode: mntCode,
            notes: opts.notes,
            assignedToName,
          },
        },
        tx
      );
    };

    if (session) return run(session);
    return withTransaction(run);
  }

  /**
   * Flag maintenance: asset status + first-class maintenance log + ledger (atomic).
   */
  async flagForMaintenance(
    rawId: string,
    rawInput: unknown,
    actor: ActorContext
  ): Promise<AssetDTOWithMeta> {
    const id = assetIdSchema.parse(rawId);
    const input: FlagMaintenanceBody = flagMaintenanceSchema.parse(rawInput ?? {});

    const updated = await withTransaction(async (tx) => {
      const existing = await this.assetRepository.findByIdForUpdate(
        id,
        tx,
        actor.tenantId
      );
      if (!existing) {
        throw new NotFoundError("Asset", id);
      }

      if (existing.status === "retired") {
        throw new ConflictError("Retired assets cannot be flagged for maintenance.");
      }

      if (existing.status === "missing") {
        throw new ConflictError("Missing assets cannot be flagged for maintenance.");
      }

      const openBorrow = await this.borrowLogRepo.findActiveByAssetId(
        id,
        tx,
        actor.tenantId
      );
      const assignedToName = maintenanceAssigneeSnapshot({
        borrowerName: openBorrow?.borrowerName,
        currentHolder: existing.currentHolder,
      });

      const notes =
        input.notes?.trim() ||
        input.description?.trim() ||
        "";
      if (!notes) {
        throw new ConflictError("Issue description is required to flag for maintenance.");
      }

      const next = await this.assetRepository.update(
        id,
        {
          status: "needs_repair",
          lastUpdated: new Date(),
        },
        tx
      );
      if (!next) throw new NotFoundError("Asset", id);

      const customCondition = input.customCondition?.trim() || null;
      const maintenanceNotes = formatConditionNotes(notes, customCondition);

      const mntCode = generateOperationalCode("MNT");
      await this.maintenanceRepo.create(
        {
          tenantId: next.tenantId ?? actor.tenantId,
          logCode: mntCode,
          assetId: next.id,
          assetCode: next.assetCode,
          assetName: next.name,
          category: next.category,
          condition: input.condition ?? "needs_maintenance",
          source: "manual_flag",
          dateLogged: todayDateString(),
          loggedByUserId: actor.userId,
          loggedByName: actor.displayName,
          notes: maintenanceNotes,
          isResolved: false,
          resolutionDate: null,
          resolutionNotes: null,
          resolvedByUserId: null,
          resolvedByName: null,
          repairCost: null,
          repairParts: [],
          relatedBorrowLogCode: openBorrow?.logCode ?? null,
          assignedToName,
          scheduledDate: input.scheduledDate ?? null,
        },
        tx
      );

      await this.lifecycleService.record(
        {
          assetId: next.id,
          assetCode: next.assetCode,
          eventType: "flagged_maintenance",
          actor,
          fromStatus: existing.status,
          toStatus: next.status,
          fromHolder: existing.currentHolder,
          toHolder: next.currentHolder,
          payload: {
            via: "manual_flag",
            notes,
            customCondition,
            maintenanceLogCode: mntCode,
            assignedToName,
          },
        },
        tx
      );

      if (existing.status !== next.status) {
        await this.lifecycleService.record(
          {
            assetId: next.id,
            assetCode: next.assetCode,
            eventType: "status_changed",
            actor,
            fromStatus: existing.status,
            toStatus: next.status,
            payload: { via: "flagged_maintenance", maintenanceLogCode: mntCode },
          },
          tx
        );
      }

      await this.auditLogs.log(
        {
          entityType: AUDIT_ENTITY.asset,
          entityId: next.id,
          action: AUDIT_ACTION.statusChanged,
          actorName: actor.displayName,
          actorUserId: actor.userId,
          notes: `Flagged ${next.assetCode} for maintenance.`,
          metadata: {
            assetCode: next.assetCode,
            fromStatus: existing.status,
            toStatus: next.status,
          },
        },
        tx
      );

      return next;
    });

    return toAssetDTO(updated);
  }

  /**
   * Mark a coded unit missing (lost / stolen / unaccounted).
   * Closes any open custody log first, then sets status to `missing`.
   */
  async reportMissing(
    rawId: string,
    rawInput: unknown,
    actor: ActorContext
  ): Promise<AssetDTOWithMeta> {
    const id = assetIdSchema.parse(rawId);
    const input: ReportMissingBody = reportMissingSchema.parse(rawInput ?? {});

    const updated = await withTransaction(async (tx) => {
      const existing = await this.assetRepository.findByIdForUpdate(
        id,
        tx,
        actor.tenantId
      );
      if (!existing) throw new NotFoundError("Asset", id);

      if (existing.status === "retired") {
        throw new ConflictError("Retired assets cannot be marked missing.");
      }
      if (existing.status === "missing") {
        throw new ConflictError("Asset is already marked missing.");
      }

      const note = `[${input.reason}] ${input.notes.trim()}`;
      const returnCondition =
        input.reason === "stolen"
          ? ("stolen" as const)
          : input.reason === "lost"
            ? ("lost" as const)
            : ("lost" as const);

      const open = await this.borrowLogRepo.findActiveByAssetId(id);
      if (open) {
        await this.borrowLogs.returnLog(
          open.id,
          {
            condition: returnCondition,
            conditionNotes: note,
            flagMaintenance: false,
          },
          actor,
          tx
        );
      } else {
        const openProject = await this.projectAssignments.findOpenByAssetId(id);
        if (openProject) {
          await this.projectAssignments.update(
            openProject.id,
            {
              status: "written_off",
              returnedAt: new Date(),
              returnedByUserId: actor.userId,
              returnedByName: actor.displayName,
              returnNotes: note,
            },
            tx
          );
        }
      }

      const next = await this.assetRepository.update(
        id,
        {
          status: "missing",
          currentHolder: null,
          reservedForRequestId: null,
          lastUpdated: new Date(),
        },
        tx
      );
      if (!next) throw new NotFoundError("Asset", id);

      await this.lifecycleService.record(
        {
          assetId: next.id,
          assetCode: next.assetCode,
          eventType: "status_changed",
          actor,
          fromStatus: existing.status,
          toStatus: "missing",
          fromHolder: existing.currentHolder,
          toHolder: null,
          payload: {
            via: "report_missing",
            reason: input.reason,
            notes: input.notes.trim(),
          },
        },
        tx
      );

      await this.auditLogs.log(
        {
          entityType: AUDIT_ENTITY.asset,
          entityId: next.id,
          action: AUDIT_ACTION.statusChanged,
          actorName: actor.displayName,
          actorUserId: actor.userId,
          notes: `Marked ${next.assetCode} as missing (${input.reason}).`,
          metadata: {
            assetCode: next.assetCode,
            fromStatus: existing.status,
            toStatus: "missing",
            reason: input.reason,
          },
        },
        tx
      );

      return next;
    });

    return toAssetDTO(updated);
  }

  async listLifecycle(assetId: string, limit?: number, tenantId?: string) {
    const id = assetIdSchema.parse(assetId);
    const existing = await this.assetRepository.findById(id, undefined, tenantId);
    if (!existing) {
      throw new NotFoundError("Asset", id);
    }
    return this.lifecycleService.listForAsset(id, limit, tenantId);
  }
}

export type { AssetModelDTO, BulkUnitsResult };
