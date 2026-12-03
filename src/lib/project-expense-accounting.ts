/**
 * Canonical chart-of-accounts classification, financial formatting, and local-date
 * helpers for CRMC-AIMS Project Accounting & Exportable Reports.
 *
 * Centralizes classification across:
 * - Project Expense & Accounting Ledger Print/CSV Dialog
 * - Individual Project Printable Dossier Report
 * - Portfolio Projects Print & CSV Exports (`/api/reports/export?reportType=projects`)
 * - Project Detail Panel & Report Detail Dialog
 */

import { normalizeConsumableClassification } from "@/lib/consumable-classification";
import { parseMoney } from "@/lib/numeric-input";
import {
  expenseCategoryDisplay,
  PROJECT_EXPENSE_CATEGORY_LABELS,
  type ProjectExpenseCategory,
} from "@/types/projects";

export type ProjectAccountingGroupKey =
  | "consumable_supplies"
  | "operational_materials"
  | "direct_materials"
  | "direct_labor"
  | "travel_transport"
  | "meals_provisions"
  | "permits_fees"
  | "asset_writeoff"
  | "unclassified_other"
  | "sundry_misc"
  | "adjustment_credit"
  | `custom_account:${string}`;

export interface AccountingExpenseInput {
  id?: string;
  lineType?: string | null;
  category?: string | null;
  categoryLabel?: string | null;
  source?: string | null;
  classification?: string | null;
  consumableClassification?: string | null;
  consumableCategory?: string | null;
  consumableCategoryClass?: string | null;
  consumableId?: string | null;
  assetId?: string | null;
  description?: string | null;
  itemName?: string | null;
  consumableName?: string | null;
  consumableCode?: string | null;
  consumableUnit?: string | null;
  unit?: string | null;
  amount?: number | string | null;
  totalCost?: number | string | null;
  quantity?: number | string | null;
  unitCost?: number | string | null;
  incurredOn?: string | null;
  date?: string | null;
  recordedByName?: string | null;
  notes?: string | null;
  poNumber?: string | null;
}

export type ProjectAccountingStandardKey =
  | "coa_supplies"
  | "coa_materials"
  | "coa_direct_labor"
  | "coa_operating_ga"
  | "coa_writeoffs"
  | "coa_adjustments";

export interface ProjectExpenseClassification {
  groupKey: ProjectAccountingGroupKey;
  accountCode: string;
  groupTitle: string;
  /** Formal accounting standard expense group (PAS 1 / COA major heading). */
  standardGroupKey: ProjectAccountingStandardKey;
  standardGroupCode: string;
  standardGroupTitle: string;
  standardGroupOrder: number;
  lineCategoryLabel: string;
  hasQtyCols: boolean;
  sortOrder: number;
  isInventory: boolean;
  isMaterial: boolean;
  isSupply: boolean;
  isCredit: boolean;
  numericAmount: number;
}

export interface ProjectAccountingCategorySubtotal {
  category: string;
  count: number;
  debits: number;
  credits: number;
  netTotal: number;
}

export interface ProjectAccountingStandardGroup<T extends AccountingExpenseInput> {
  standardGroupKey: ProjectAccountingStandardKey;
  standardGroupCode: string;
  standardGroupTitle: string;
  hasQtyCols: boolean;
  items: { line: T; meta: ProjectExpenseClassification }[];
  categorySubtotals: ProjectAccountingCategorySubtotal[];
  debits: number;
  credits: number;
  netTotal: number;
}

export interface ProjectAccountingSection<T extends AccountingExpenseInput> {
  groupKey: ProjectAccountingGroupKey;
  accountCode: string;
  title: string;
  hasQtyCols: boolean;
  items: { line: T; meta: ProjectExpenseClassification }[];
  debits: number;
  credits: number;
  netTotal: number;
}

export interface ProjectAccountingSummaryRow {
  groupKey: ProjectAccountingGroupKey;
  accountCode: string;
  title: string;
  lineCount: number;
  debits: number;
  credits: number;
  netAmount: number;
  shareOfGrossPct: number;
}

export interface ProjectAccountingSummary<T extends AccountingExpenseInput> {
  sections: ProjectAccountingSection<T>[];
  accountingGroups: ProjectAccountingStandardGroup<T>[];
  summaryRows: ProjectAccountingSummaryRow[];
  totals: {
    lineCount: number;
    grossCharges: number;
    totalCredits: number;
    netExpenditure: number;
    suppliesTotal: number;
    materialsTotal: number;
    directLaborTotal: number;
    travelTotal: number;
    mealsTotal: number;
    feesTotal: number;
    otherAccountsTotal: number;
    sundryTotal: number;
    writeOffsTotal: number;
    adjustmentsNet: number;
    approvedBudget: number | null;
    budgetVariance: number | null;
    budgetUtilizationPct: number | null;
  };
}

/**
 * Returns local calendar date formatted as `YYYY-MM-DD` (avoids UTC midnight shift).
 */
export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Returns local calendar month formatted as `YYYY-MM` (avoids UTC shift).
 */
export function getLocalMonthString(date: Date = new Date()): string {
  return getLocalDateString(date).slice(0, 7);
}

/**
 * Parses numeric amount in PHP, rounded strictly to 2 decimal places (centavos).
 */
export function roundCentavos(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function extractExpenseAmount(line: AccountingExpenseInput): number {
  const raw = line.amount ?? line.totalCost;
  if (typeof raw === "number") return roundCentavos(raw);
  if (typeof raw === "string") return roundCentavos(parseMoney(raw) ?? 0);
  return 0;
}

/**
 * Formats Philippine Peso values according to institutional accounting convention:
 * - Always 2 decimal places (`₱1,234.56`)
 * - Credits / negative numbers in accounting parentheses: `(₱1,234.56)` with optional `CR` tag
 */
export function formatAccountingPhp(
  value: number | string | null | undefined,
  options?: { blankZero?: boolean; showCreditTag?: boolean }
): string {
  if (value === null || value === undefined || value === "") return "—";
  const numeric =
    typeof value === "number" ? value : Number(String(value).replace(/,/g, "").trim());
  if (!Number.isFinite(numeric)) return "—";
  const rounded = roundCentavos(numeric);
  if (options?.blankZero && Math.abs(rounded) < 0.005) return "—";
  const formattedAbs = Math.abs(rounded).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (rounded < 0) {
    return options?.showCreditTag ? `(₱${formattedAbs}) CR` : `(₱${formattedAbs})`;
  }
  return `₱${formattedAbs}`;
}

function slugifyAccountLabel(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function resolveConsumableClass(line: AccountingExpenseInput): "supply" | "material" {
  const explicit =
    line.consumableClassification ?? line.classification ?? undefined;
  if (explicit) {
    return normalizeConsumableClassification(explicit);
  }
  const cat = (line.consumableCategory ?? line.category ?? "").trim().toLowerCase();
  if (
    cat === "materials" ||
    cat === "material" ||
    cat.includes("construction") ||
    cat.includes("hardware") ||
    cat.includes("lumber") ||
    cat.includes("electrical") ||
    cat.includes("plumbing")
  ) {
    return "material";
  }
  return "supply";
}

function resolveStaticCategoryLabel(cat: string, customLabel?: string | null): string {
  const known = PROJECT_EXPENSE_CATEGORY_LABELS[cat as ProjectExpenseCategory];
  if (known) {
    return expenseCategoryDisplay(cat as ProjectExpenseCategory, customLabel);
  }
  return customLabel?.trim() || cat.trim() || "Sundry / Miscellaneous";
}

/**
 * Maps any project expense row (`ProjectExpenseLine`, `ConsumedSupplyItem`,
 * `DirectExpenseItem`, or `IndividualProjectExpense`) into a deterministic
 * accounting classification.
 */
export function classifyProjectExpenseLine(
  line: AccountingExpenseInput
): ProjectExpenseClassification {
  const numericAmount = extractExpenseAmount(line);
  const isCredit = numericAmount < 0;
  const lineType = (line.lineType ?? "").trim().toLowerCase();
  const category = (line.category ?? "").trim().toLowerCase();
  const source = (line.source ?? "").trim().toLowerCase();
  const customLabel = line.categoryLabel?.trim() || "";

  // 1. Adjustments & cost reversals
  if (
    lineType === "adjustment" ||
    category === "adjustment" ||
    source === "adjustment"
  ) {
    return {
      groupKey: "adjustment_credit",
      accountCode: "50990-ADJ",
      groupTitle: "Cost Adjustments, Returns & Credits",
      standardGroupKey: "coa_adjustments",
      standardGroupCode: "50990-00",
      standardGroupTitle: "Cost Adjustments, Rebates & Credits",
      standardGroupOrder: 60,
      lineCategoryLabel: isCredit ? "Cost Credit / Reversal" : "Cost Adjustment (Debit)",
      hasQtyCols: false,
      sortOrder: 900,
      isInventory: false,
      isMaterial: false,
      isSupply: false,
      isCredit,
      numericAmount,
    };
  }

  // 2. Asset write-offs / broken asset charges
  if (
    lineType === "asset_writeoff" ||
    category === "broken_asset" ||
    source === "asset_writeoff"
  ) {
    return {
      groupKey: "asset_writeoff",
      accountCode: "50610-WOF",
      groupTitle: "Asset Write-Offs & Damaged Property",
      standardGroupKey: "coa_writeoffs",
      standardGroupCode: "50504-00",
      standardGroupTitle: "Asset Impairment & Write-Off Losses",
      standardGroupOrder: 50,
      lineCategoryLabel: "Asset Write-Off / Damage",
      hasQtyCols: true,
      sortOrder: 600,
      isInventory: false,
      isMaterial: false,
      isSupply: false,
      isCredit,
      numericAmount,
    };
  }

  // 3. Direct-purchased manual materials (non-stock)
  if (lineType === "material" || source === "project_manual") {
    const rawMatCat = line.consumableCategory?.trim();
    const meaningfulMatCat =
      rawMatCat &&
      !["miscellaneous", "uncategorized"].includes(rawMatCat.toLowerCase())
        ? rawMatCat
        : "";
    return {
      groupKey: "direct_materials",
      accountCode: "50203-DIR",
      groupTitle: "Direct-Purchased Project Materials",
      standardGroupKey: "coa_materials",
      standardGroupCode: "50203-02",
      standardGroupTitle: "Materials Expense (Operational & Project Materials)",
      standardGroupOrder: 20,
      lineCategoryLabel:
        customLabel || meaningfulMatCat || "Direct-Purchased Material",
      hasQtyCols: true,
      sortOrder: 30,
      isInventory: false,
      isMaterial: true,
      isSupply: false,
      isCredit,
      numericAmount,
    };
  }

  // 4. Inventory / Warehouse stock & PO direct deliveries
  const looksInventory =
    lineType === "consumable" ||
    source === "consumable_request" ||
    source === "project_expense" ||
    source === "po_direct" ||
    (!!line.consumableId && lineType !== "miscellaneous");

  if (looksInventory) {
    const resolvedClass = resolveConsumableClass(line);
    const rawInvCat = line.consumableCategory?.trim();
    const invCategory =
      rawInvCat &&
      !["miscellaneous", "uncategorized"].includes(rawInvCat.toLowerCase())
        ? rawInvCat
        : "";
    if (resolvedClass === "material") {
      return {
        groupKey: "operational_materials",
        accountCode: "50203-MAT",
        groupTitle: "Operational & Construction Materials (Inventory)",
        standardGroupKey: "coa_materials",
        standardGroupCode: "50203-02",
        standardGroupTitle: "Materials Expense (Operational & Project Materials)",
        standardGroupOrder: 20,
        lineCategoryLabel: invCategory || "Operational Material (Stock)",
        hasQtyCols: true,
        sortOrder: 20,
        isInventory: true,
        isMaterial: true,
        isSupply: false,
        isCredit,
        numericAmount,
      };
    }
    return {
      groupKey: "consumable_supplies",
      accountCode: "50203-SUP",
      groupTitle: "Consumable Supplies Issued (Inventory)",
      standardGroupKey: "coa_supplies",
      standardGroupCode: "50203-01",
      standardGroupTitle: "Supplies Expense (Consumable Supplies Dispatched)",
      standardGroupOrder: 10,
      lineCategoryLabel: invCategory || "Consumable Supply (Stock)",
      hasQtyCols: true,
      sortOrder: 10,
      isInventory: true,
      isMaterial: false,
      isSupply: true,
      isCredit,
      numericAmount,
    };
  }

  // 5. Direct Operating Expenses (separated strictly by natural COA category)
  if (category === "labor" || category === "services") {
    return {
      groupKey: "direct_labor",
      accountCode: "50211-LAB",
      groupTitle: "Direct Labor & Technical Services",
      standardGroupKey: "coa_direct_labor",
      standardGroupCode: "50211-00",
      standardGroupTitle: "Direct Labor & Contracted Services",
      standardGroupOrder: 30,
      lineCategoryLabel: customLabel || "Direct Labor & Services",
      hasQtyCols: false,
      sortOrder: 100,
      isInventory: false,
      isMaterial: false,
      isSupply: false,
      isCredit,
      numericAmount,
    };
  }

  if (category === "travel") {
    return {
      groupKey: "travel_transport",
      accountCode: "50201-TRV",
      groupTitle: "Travel, Freight & Transportation",
      standardGroupKey: "coa_operating_ga",
      standardGroupCode: "50200-99",
      standardGroupTitle: "General & Administrative Operating Expenses",
      standardGroupOrder: 40,
      lineCategoryLabel: "Travel & Transportation",
      hasQtyCols: false,
      sortOrder: 200,
      isInventory: false,
      isMaterial: false,
      isSupply: false,
      isCredit,
      numericAmount,
    };
  }

  if (category === "snacks") {
    return {
      groupKey: "meals_provisions",
      accountCode: "50203-MLS",
      groupTitle: "Meals, Subsistence & Crew Provisions",
      standardGroupKey: "coa_operating_ga",
      standardGroupCode: "50200-99",
      standardGroupTitle: "General & Administrative Operating Expenses",
      standardGroupOrder: 40,
      lineCategoryLabel: "Meals & Provisions",
      hasQtyCols: false,
      sortOrder: 300,
      isInventory: false,
      isMaterial: false,
      isSupply: false,
      isCredit,
      numericAmount,
    };
  }

  if (category === "fees") {
    return {
      groupKey: "permits_fees",
      accountCode: "50215-FEE",
      groupTitle: "Permits, Taxes & Regulatory Fees",
      standardGroupKey: "coa_operating_ga",
      standardGroupCode: "50200-99",
      standardGroupTitle: "General & Administrative Operating Expenses",
      standardGroupOrder: 40,
      lineCategoryLabel: "Permits, Taxes & Fees",
      hasQtyCols: false,
      sortOrder: 400,
      isInventory: false,
      isMaterial: false,
      isSupply: false,
      isCredit,
      numericAmount,
    };
  }

  // 6. Named custom operating accounts (`category === "other"` with label)
  if (category === "other") {
    if (customLabel) {
      const slug = slugifyAccountLabel(customLabel) || "custom";
      return {
        groupKey: `custom_account:${slug}`,
        accountCode: "50299-OTH",
        groupTitle: customLabel,
        standardGroupKey: "coa_operating_ga",
        standardGroupCode: "50200-99",
        standardGroupTitle: "General & Administrative Operating Expenses",
        standardGroupOrder: 40,
        lineCategoryLabel: customLabel,
        hasQtyCols: false,
        sortOrder: 500,
        isInventory: false,
        isMaterial: false,
        isSupply: false,
        isCredit,
        numericAmount,
      };
    }
    return {
      groupKey: "unclassified_other",
      accountCode: "50299-GEN",
      groupTitle: "Other Operating Expenses (Unspecified)",
      standardGroupKey: "coa_operating_ga",
      standardGroupCode: "50200-99",
      standardGroupTitle: "General & Administrative Operating Expenses",
      standardGroupOrder: 40,
      lineCategoryLabel: "Other Operating Expense",
      hasQtyCols: false,
      sortOrder: 700,
      isInventory: false,
      isMaterial: false,
      isSupply: false,
      isCredit,
      numericAmount,
    };
  }

  // 7. Genuine sundry / uncategorized fallback
  return {
    groupKey: "sundry_misc",
    accountCode: "50299-MSC",
    groupTitle: "Sundry / Uncategorized Operating Expenses",
    standardGroupKey: "coa_operating_ga",
    standardGroupCode: "50200-99",
    standardGroupTitle: "General & Administrative Operating Expenses",
    standardGroupOrder: 40,
    lineCategoryLabel: resolveStaticCategoryLabel(category, customLabel),
    hasQtyCols: false,
    sortOrder: 800,
    isInventory: false,
    isMaterial: false,
    isSupply: false,
    isCredit,
    numericAmount,
  };
}

const PLACEHOLDER_CATEGORIES = new Set(["miscellaneous", "uncategorized"]);

/**
 * Splits a materials (3B) line's category into two display columns:
 * - `general`: the item's general consumable class (Settings → consumable class),
 *   falling back to the accounting kind (stock vs direct-purchased material).
 * - `item`: the item's own specific category, or `null` when it has none
 *   (e.g. manual materials bought outside inventory).
 */
export function resolveMaterialCategoryColumns(
  line: AccountingExpenseInput,
  meta: Pick<ProjectExpenseClassification, "groupKey">
): { general: string; item: string | null } {
  const isDirect = meta.groupKey === "direct_materials";
  const general =
    line.consumableCategoryClass?.trim() ||
    (isDirect ? "Direct-Purchased Material" : "Operational Material (Stock)");

  const rawItem =
    line.consumableCategory?.trim() || (isDirect ? line.categoryLabel?.trim() : "") || "";
  const item =
    rawItem &&
    !PLACEHOLDER_CATEGORIES.has(rawItem.toLowerCase()) &&
    rawItem.toLowerCase() !== general.toLowerCase()
      ? rawItem
      : null;

  return { general, item };
}

/**
 * Produces grouped sub-ledgers, an executive Chart-of-Accounts summary schedule,
 * and a reconciled Gross / Credits / Net / Budget Variance rollup.
 */
export function summarizeProjectAccounting<T extends AccountingExpenseInput>(
  lines: readonly T[],
  approvedBudgetInput?: number | string | null
): ProjectAccountingSummary<T> {
  const sectionMap = new Map<
    ProjectAccountingGroupKey,
    ProjectAccountingSection<T> & { sortOrder: number }
  >();
  const standardGroupMap = new Map<
    ProjectAccountingStandardKey,
    ProjectAccountingStandardGroup<T> & {
      sortOrder: number;
      catMap: Map<string, ProjectAccountingCategorySubtotal>;
    }
  >();

  let grossCharges = 0;
  let totalCredits = 0;
  let netExpenditure = 0;
  let suppliesTotal = 0;
  let materialsTotal = 0;
  let directLaborTotal = 0;
  let travelTotal = 0;
  let mealsTotal = 0;
  let feesTotal = 0;
  let otherAccountsTotal = 0;
  let sundryTotal = 0;
  let writeOffsTotal = 0;
  let adjustmentsNet = 0;

  for (const line of lines) {
    const meta = classifyProjectExpenseLine(line);
    const amt = meta.numericAmount;

    if (amt >= 0) grossCharges = roundCentavos(grossCharges + amt);
    else totalCredits = roundCentavos(totalCredits + Math.abs(amt));
    netExpenditure = roundCentavos(netExpenditure + amt);

    if (meta.groupKey === "consumable_supplies") {
      suppliesTotal = roundCentavos(suppliesTotal + amt);
    } else if (
      meta.groupKey === "operational_materials" ||
      meta.groupKey === "direct_materials"
    ) {
      materialsTotal = roundCentavos(materialsTotal + amt);
    } else if (meta.groupKey === "direct_labor") {
      directLaborTotal = roundCentavos(directLaborTotal + amt);
    } else if (meta.groupKey === "travel_transport") {
      travelTotal = roundCentavos(travelTotal + amt);
    } else if (meta.groupKey === "meals_provisions") {
      mealsTotal = roundCentavos(mealsTotal + amt);
    } else if (meta.groupKey === "permits_fees") {
      feesTotal = roundCentavos(feesTotal + amt);
    } else if (
      meta.groupKey === "unclassified_other" ||
      meta.groupKey.startsWith("custom_account:")
    ) {
      otherAccountsTotal = roundCentavos(otherAccountsTotal + amt);
    } else if (meta.groupKey === "asset_writeoff") {
      writeOffsTotal = roundCentavos(writeOffsTotal + amt);
    } else if (meta.groupKey === "adjustment_credit") {
      adjustmentsNet = roundCentavos(adjustmentsNet + amt);
    } else {
      sundryTotal = roundCentavos(sundryTotal + amt);
    }

    let bucket = sectionMap.get(meta.groupKey);
    if (!bucket) {
      bucket = {
        groupKey: meta.groupKey,
        accountCode: meta.accountCode,
        title: meta.groupTitle,
        hasQtyCols: meta.hasQtyCols,
        items: [],
        debits: 0,
        credits: 0,
        netTotal: 0,
        sortOrder: meta.sortOrder,
      };
      sectionMap.set(meta.groupKey, bucket);
    }
    bucket.items.push({ line, meta });
    if (amt >= 0) bucket.debits = roundCentavos(bucket.debits + amt);
    else bucket.credits = roundCentavos(bucket.credits + Math.abs(amt));
    bucket.netTotal = roundCentavos(bucket.netTotal + amt);

    let stdGroup = standardGroupMap.get(meta.standardGroupKey);
    if (!stdGroup) {
      stdGroup = {
        standardGroupKey: meta.standardGroupKey,
        standardGroupCode: meta.standardGroupCode,
        standardGroupTitle: meta.standardGroupTitle,
        hasQtyCols: meta.hasQtyCols,
        items: [],
        categorySubtotals: [],
        debits: 0,
        credits: 0,
        netTotal: 0,
        sortOrder: meta.standardGroupOrder,
        catMap: new Map(),
      };
      standardGroupMap.set(meta.standardGroupKey, stdGroup);
    }
    if (meta.hasQtyCols) stdGroup.hasQtyCols = true;
    stdGroup.items.push({ line, meta });
    if (amt >= 0) stdGroup.debits = roundCentavos(stdGroup.debits + amt);
    else stdGroup.credits = roundCentavos(stdGroup.credits + Math.abs(amt));
    stdGroup.netTotal = roundCentavos(stdGroup.netTotal + amt);

    let catEntry = stdGroup.catMap.get(meta.lineCategoryLabel);
    if (!catEntry) {
      catEntry = {
        category: meta.lineCategoryLabel,
        count: 0,
        debits: 0,
        credits: 0,
        netTotal: 0,
      };
      stdGroup.catMap.set(meta.lineCategoryLabel, catEntry);
    }
    catEntry.count += 1;
    if (amt >= 0) catEntry.debits = roundCentavos(catEntry.debits + amt);
    else catEntry.credits = roundCentavos(catEntry.credits + Math.abs(amt));
    catEntry.netTotal = roundCentavos(catEntry.netTotal + amt);
  }

  const orderedSections = Array.from(sectionMap.values()).sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.title.localeCompare(b.title);
  });

  const sections: ProjectAccountingSection<T>[] = orderedSections.map(
    ({ sortOrder: _sortOrder, ...sec }) => sec
  );

  const accountingGroups: ProjectAccountingStandardGroup<T>[] = Array.from(
    standardGroupMap.values()
  )
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(({ sortOrder: _sortOrder, catMap, ...grp }) => ({
      ...grp,
      categorySubtotals: Array.from(catMap.values()).sort((a, b) => {
        const diff = Math.abs(b.netTotal) - Math.abs(a.netTotal);
        return diff !== 0 ? diff : a.category.localeCompare(b.category);
      }),
    }));

  const summaryRows: ProjectAccountingSummaryRow[] = sections.map((sec) => ({
    groupKey: sec.groupKey,
    accountCode: sec.accountCode,
    title: sec.title,
    lineCount: sec.items.length,
    debits: sec.debits,
    credits: sec.credits,
    netAmount: sec.netTotal,
    shareOfGrossPct:
      grossCharges > 0
        ? Math.round((Math.max(0, sec.debits) / grossCharges) * 1000) / 10
        : 0,
  }));

  let approvedBudget: number | null = null;
  if (approvedBudgetInput !== null && approvedBudgetInput !== undefined && approvedBudgetInput !== "") {
    const parsed =
      typeof approvedBudgetInput === "number"
        ? approvedBudgetInput
        : parseMoney(String(approvedBudgetInput));
    if (parsed !== null && Number.isFinite(parsed)) {
      approvedBudget = roundCentavos(parsed);
    }
  }

  const budgetVariance =
    approvedBudget !== null ? roundCentavos(approvedBudget - netExpenditure) : null;
  const budgetUtilizationPct =
    approvedBudget !== null && approvedBudget > 0
      ? Math.round((netExpenditure / approvedBudget) * 1000) / 10
      : null;

  return {
    sections,
    accountingGroups,
    summaryRows,
    totals: {
      lineCount: lines.length,
      grossCharges,
      totalCredits,
      netExpenditure,
      suppliesTotal,
      materialsTotal,
      directLaborTotal,
      travelTotal,
      mealsTotal,
      feesTotal,
      otherAccountsTotal,
      sundryTotal,
      writeOffsTotal,
      adjustmentsNet,
      approvedBudget,
      budgetVariance,
      budgetUtilizationPct,
    },
  };
}
