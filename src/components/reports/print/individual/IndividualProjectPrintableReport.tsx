"use client";

import { cn } from "@/lib/utils";
import {
  PrintMetricBar,
  PrintStatusBadge,
  PrintSignatories,
} from "../PrintCharts";
import {
  formatAccountingPhp,
  resolveMaterialCategoryColumns,
  summarizeProjectAccounting,
  type AccountingExpenseInput,
} from "@/lib/project-expense-accounting";
import type { ProjectDirectExpenseItem } from "@/types/reports";

function cleanPrintItemName(name: string): string {
  return name
    .replace(/\s*\(\s*[\d.,]+\s*[×x]\s*₱?[\d.,]+\s*\)\s*(\[PO:[^\]]+\])?\s*$/iu, "")
    .replace(/\s*[×x]\s*[\d.,]+\s*[a-zA-Z/%°]+\s*$/u, "")
    .trim();
}

export interface IndividualProjectAsset {
  id: string;
  assetCode?: string | null;
  assetName?: string | null;
  name?: string | null;
  assignedAt?: string | null;
  assignedByName?: string | null;
  status?: string | null;
}

export interface IndividualProjectExpense extends AccountingExpenseInput {
  id: string;
  incurredOn?: string | null;
  description?: string | null;
  name?: string | null;
  consumableName?: string | null;
  category?: string | null;
  categoryLabel?: string | null;
  classification?: string | null;
  consumableClassification?: string | null;
  consumableCategory?: string | null;
  /** Report-shaped alias of `consumableCategoryClass` (ConsumedSupplyItem). */
  categoryClass?: string | null;
  source?: string | null;
  referenceCode?: string | null;
  lineType?: string | null;
  consumableId?: string | null;
  quantity?: number | string | null;
  unit?: string | null;
  consumableUnit?: string | null;
  amount?: number | string | null;
  totalCost?: number | string | null;
  unitCost?: number | string | null;
  notes?: string | null;
  recordedByName?: string | null;
}

export interface IndividualProjectPrintableReportProps {
  project: {
    id: string;
    projectCode?: string;
    name?: string;
    projectName?: string;
    description?: string | null;
    status?: string;
    location?: string | null;
    department?: string | null;
    startDate?: string | null;
    endDate?: string | null;
    budget?: string | number | null;
    totalSpent?: string | number | null;
    totalProjectCost?: string | number | null;
    createdByName?: string | null;
    managerName?: string | null;
    assignedAssets?: IndividualProjectAsset[];
    consumedSupplies?: IndividualProjectExpense[];
    directExpenses?: ProjectDirectExpenseItem[];
  };
  assignedAssets?: IndividualProjectAsset[];
  expenses?: IndividualProjectExpense[];
  generatedAt?: Date;
  canViewCosts?: boolean;
}

export function IndividualProjectPrintableReport({
  project,
  assignedAssets: propAssignedAssets,
  expenses: propExpenses,
  generatedAt = new Date(),
  canViewCosts = true,
}: IndividualProjectPrintableReportProps) {
  const formattedDate = generatedAt.toLocaleDateString("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  const formattedTime = generatedAt.toLocaleTimeString("en-PH", {
    hour: "2-digit",
    minute: "2-digit",
  });

  const projectName = project.projectName || project.name || "Project";
  const projectCode = project.projectCode || `PRJ-${project.id.slice(0, 6)}`;
  const projectLead = project.managerName || project.createdByName || "Project Lead";

  const effectiveAssets: IndividualProjectAsset[] =
    propAssignedAssets ||
    project.assignedAssets?.map((a) => ({
      id: a.id,
      assetCode: a.assetCode || a.id,
      assetName: a.name || a.assetName || "Capital Equipment",
      assignedAt: a.assignedAt || null,
      assignedByName: a.assignedByName || "Admin",
      status: a.status || "active",
    })) ||
    [];

  const mappedConsumed: IndividualProjectExpense[] =
    project.consumedSupplies?.map((s) => {
      const inferredLineType =
        s.lineType ??
        (s.source === "manual_material"
          ? "material"
          : s.source === "miscellaneous" ||
              s.source === "adjustment" ||
              s.source === "asset_writeoff"
            ? s.source
            : "consumable");
      return {
        id: s.id,
        incurredOn: s.incurredOn || null,
        description: s.name || s.description || "Consumed Item",
        consumableName: s.name || s.description,
        category: s.category || "Uncategorized",
        categoryLabel: s.categoryLabel ?? null,
        consumableCategory:
          s.consumableCategory ??
          (inferredLineType === "material" ? null : s.category || null),
        consumableCategoryClass:
          s.consumableCategoryClass ?? s.categoryClass ?? null,
        classification: s.classification ?? s.consumableClassification ?? null,
        consumableClassification:
          s.consumableClassification ?? s.classification ?? null,
        source: s.source ?? null,
        referenceCode: s.referenceCode ?? null,
        lineType: inferredLineType,
        consumableId: s.consumableId ?? null,
        quantity: s.quantity,
        unit: s.unit || s.consumableUnit,
        consumableUnit: s.consumableUnit || s.unit,
        unitCost: s.unitCost ?? null,
        amount: s.totalCost ?? s.amount ?? 0,
      };
    }) || [];

  const mappedDirect: IndividualProjectExpense[] =
    project.directExpenses?.map((d) => ({
      id: d.id,
      incurredOn: d.incurredOn,
      description: d.description,
      category: d.category,
      categoryLabel: d.categoryLabel ?? null,
      lineType: d.lineType,
      source: d.lineType,
      quantity: d.quantity ?? null,
      unitCost: d.unitCost ?? null,
      amount: d.amount ?? 0,
      notes: d.notes ?? null,
      recordedByName: d.recordedByName ?? null,
    })) || [];

  const effectiveExpenses: IndividualProjectExpense[] =
    propExpenses ?? [...mappedConsumed, ...mappedDirect];

  const accounting = summarizeProjectAccounting(effectiveExpenses, project.budget);

  // Organize Section 3 into canonical Accounting Standard Expense Groups while
  // ensuring 3A (Consumable Supplies) and 3B (Operational Materials) always render,
  // and every member row explicitly displays its specific Category + Group Breakdown.
  const suppliesGroup = accounting.accountingGroups.find(
    (g) => g.standardGroupKey === "coa_supplies"
  );
  const materialsGroup = accounting.accountingGroups.find(
    (g) => g.standardGroupKey === "coa_materials"
  );
  const remainingStdGroups = accounting.accountingGroups.filter(
    (g) =>
      g.standardGroupKey !== "coa_supplies" &&
      g.standardGroupKey !== "coa_materials"
  );

  const sectionParts = [
    {
      key: "3a-supplies",
      accountCode: "50203-01",
      title: "3A. Consumable Supplies Dispatched",
      accountingSubtitle: "Supplies Expense (COA 50203-01)",
      items: suppliesGroup?.items ?? [],
      categorySubtotals: suppliesGroup?.categorySubtotals ?? [],
      hasQtyCols: true,
      emptyText: "No consumable supply disbursements recorded for this project.",
      alwaysShow: true,
    },
    {
      key: "3b-materials",
      accountCode: "50203-02",
      title: "3B. Operational & Project Materials Dispatched",
      accountingSubtitle: "Materials Expense (COA 50203-02)",
      items: materialsGroup?.items ?? [],
      categorySubtotals: materialsGroup?.categorySubtotals ?? [],
      hasQtyCols: true,
      emptyText:
        "No operational or construction material disbursements recorded for this project.",
      alwaysShow: true,
    },
    ...remainingStdGroups.map((grp, i) => {
      const letter = String.fromCharCode(67 + i); // C, D, E, F
      return {
        key: `3-${grp.standardGroupKey}`,
        accountCode: grp.standardGroupCode,
        title: `3${letter}. ${grp.standardGroupTitle}`,
        accountingSubtitle: `Accounting Group (${grp.standardGroupCode})`,
        items: grp.items,
        categorySubtotals: grp.categorySubtotals,
        hasQtyCols: grp.hasQtyCols,
        emptyText: `No entries recorded under ${grp.standardGroupTitle}.`,
        alwaysShow: false,
      };
    }),
  ];

  const totalBudget = accounting.totals.approvedBudget ?? 0;
  const parsedProjectSpend =
    project.totalProjectCost ?? project.totalSpent ?? accounting.totals.netExpenditure;
  const actualSpend = Number.isFinite(Number(parsedProjectSpend))
    ? Number(parsedProjectSpend)
    : accounting.totals.netExpenditure;
  const budgetVariance = totalBudget > 0 ? totalBudget - actualSpend : 0;

  return (
    <div className="print-page print-dossier-portrait mx-auto w-full max-w-[7.8in] print:max-w-none print:w-full bg-white text-black text-[10.5px] leading-normal font-sans space-y-3">
      {/* ─── Institutional Header ───────────────────────────────────────── */}
      <header className="avoid-break border-b-2 border-[#2A3260] print:border-black pb-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/CRMC%20LOGO.png"
              alt="CRMC Seal"
              className="h-11 w-11 object-contain shrink-0"
            />
            <div className="space-y-0.5">
              <h1 className="text-base font-extrabold tracking-tight text-[#2A3260] print:text-black uppercase">
                CRMC-AIMS
              </h1>
              <div className="text-[11px] font-semibold text-neutral-800 print:text-black">
                Cebu Roosevelt Memorial Colleges, Inc. · Asset &amp; Inventory Management System
              </div>
              <div className="text-[9.5px] font-medium text-neutral-600 print:text-black">
                Upper Pandan, Bogo City, Cebu, Philippines · Capital Project Accounting &amp; Asset Oversight
              </div>
            </div>
          </div>
          <div suppressHydrationWarning className="rounded-xs border border-neutral-400 print:border-black bg-neutral-50/80 print:bg-white px-2.5 py-1 text-right font-mono text-[9.5px] space-y-0.5 shrink-0">
            <div>
              <span className="text-neutral-600 print:text-black">Generated:</span>{" "}
              <span className="font-semibold text-black">{formattedDate}, {formattedTime}</span>
            </div>
            <div>
              <span className="text-neutral-600 print:text-black">Doc ID:</span>{" "}
              <span className="font-bold text-black">
                PRJ-DOS-{projectCode}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-2 flex items-baseline justify-between border-t border-neutral-300 print:border-black pt-1.5">
          <div>
            <h2 className="text-sm font-extrabold text-[#2A3260] print:text-black tracking-tight uppercase">
              Individual Capital Project Dossier &amp; Cost Statement
            </h2>
            <div className="text-[10px] text-neutral-700 print:text-black mt-0.5 font-mono">
              Project Code: <span className="font-bold text-black">{projectCode}</span> · Department: {project.department || "Institutional Infrastructure"}
            </div>
          </div>
          <span className="text-[9px] font-bold tracking-wider text-teal-800 print:text-black uppercase bg-teal-50 print:bg-white border border-teal-300 print:border-black px-2 py-0.5 rounded-xs">
            COA / CHED Project Dossier
          </span>
        </div>
      </header>

      {/* ─── Metric Bar ──────────────────────────────────────────────────── */}
      <section className="avoid-break">
        <PrintMetricBar
          metrics={[
            {
              label: "Approved Budget",
              value: canViewCosts && totalBudget > 0 ? formatAccountingPhp(totalBudget) : "—",
              delta: totalBudget > 0 ? "Authorized Ceiling" : "Unbudgeted",
              deltaType: "neutral",
              subtext: "Capital fund line",
            },
            {
              label: "Net Project Spend",
              value: canViewCosts ? formatAccountingPhp(actualSpend, { showCreditTag: true }) : "—",
              delta:
                canViewCosts && totalBudget > 0
                  ? budgetVariance >= 0
                    ? `${formatAccountingPhp(budgetVariance)} remaining`
                    : `${formatAccountingPhp(budgetVariance)} over`
                  : `${accounting.totals.lineCount} ledger lines`,
              deltaType: totalBudget > 0 && budgetVariance < 0 ? "warning" : "positive",
              subtext: `DR ${formatAccountingPhp(accounting.totals.grossCharges)}`,
            },
            {
              label: "Allocated Assets",
              value: `${effectiveAssets.length} Units`,
              delta: "In Deployment",
              deltaType: "neutral",
              subtext: "Assigned equipment",
            },
            {
              label: "Project Status",
              value: (project.status || "ACTIVE").replace(/_/g, " ").toUpperCase(),
              delta: project.status === "completed" ? "Completed" : "In Progress",
              deltaType: project.status === "completed" ? "positive" : "neutral",
              subtext: project.location || "CRMC Campus",
            },
          ]}
        />
      </section>

      {/* ─── Section 1: Project Overview & Metadata ─────────────────────── */}
      <section className="avoid-break">
        <div className="rounded-xs border border-black/40 print:border-black bg-white overflow-hidden print:overflow-visible w-full">
          <div className="border-b border-black/40 print:border-black bg-neutral-50 print:bg-white px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-wider text-black flex items-center justify-between">
            <span>1. Capital Project Overview &amp; Site Allocation</span>
            <span className="text-[9.5px] font-mono">Code: {projectCode}</span>
          </div>
          <div className="p-3 grid grid-cols-12 gap-2.5 text-[10.5px]">
            <div className="col-span-5 space-y-0.5">
              <div className="text-[9px] font-bold uppercase text-neutral-500 print:text-black">Project Title / Name</div>
              <div className="font-bold text-[#2A3260] print:text-black text-[11.5px]">{projectName}</div>
            </div>
            <div className="col-span-4 space-y-0.5">
              <div className="text-[9px] font-bold uppercase text-neutral-500 print:text-black">Lead Department</div>
              <div className="font-semibold text-black">{project.department || "Institutional Infrastructure"}</div>
            </div>
            <div className="col-span-3 space-y-0.5">
              <div className="text-[9px] font-bold uppercase text-neutral-500 print:text-black">Project Status</div>
              <div><PrintStatusBadge status={project.status || "active"} /></div>
            </div>

            <div className="col-span-4 space-y-0.5 border-t border-neutral-200 print:border-black/40 pt-1.5">
              <div className="text-[9px] font-bold uppercase text-neutral-500 print:text-black">Accountable Project Lead</div>
              <div className="font-semibold text-black">{projectLead}</div>
            </div>
            <div className="col-span-4 space-y-0.5 border-t border-neutral-200 print:border-black/40 pt-1.5">
              <div className="text-[9px] font-bold uppercase text-neutral-500 print:text-black">Work Site / Location</div>
              <div className="text-black">{project.location || "CRMC Main Campus"}</div>
            </div>
            <div className="col-span-4 space-y-0.5 border-t border-neutral-200 print:border-black/40 pt-1.5">
              <div className="text-[9px] font-bold uppercase text-neutral-500 print:text-black">Implementation Timeline</div>
              <div className="font-mono text-black">
                {project.startDate || "Unscheduled"} → {project.endDate || "Ongoing"}
              </div>
            </div>

            {project.description && (
              <div className="col-span-12 border-t border-neutral-200 print:border-black/40 pt-1.5">
                <div className="text-[9px] font-bold uppercase text-neutral-500 print:text-black mb-0.5">Project Scope &amp; Objectives</div>
                <div className="text-black text-[10px] leading-relaxed bg-neutral-50 print:bg-white p-2 rounded-xs">
                  {project.description}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ─── Section 2: Allocated Capital Assets Table ──────────────────── */}
      <section>
        <table className="w-full border border-black border-collapse text-[10px] table-auto bg-white">
          <thead>
            <tr className="border-b border-black bg-neutral-100 print:bg-white text-black">
              <th colSpan={5} className="py-1.5 px-2.5 text-left font-bold uppercase tracking-wider text-[10px]">
                <div className="flex items-center justify-between gap-2">
                  <span>2. Allocated Capital Equipment &amp; Assets</span>
                  <span className="text-[9.5px] font-mono">
                    {effectiveAssets.length} Units Assigned
                  </span>
                </div>
              </th>
            </tr>
            <tr className="border-b border-black bg-neutral-50 print:bg-white text-[9px] font-bold uppercase tracking-wider text-black">
              <th className="py-1.5 px-2.5 text-left whitespace-nowrap w-24 border-r border-black/30 print:border-black">Asset Tag</th>
              <th className="py-1.5 px-2.5 text-left border-r border-black/30 print:border-black">Equipment Name</th>
              <th className="py-1.5 px-2.5 text-left whitespace-nowrap w-28 border-r border-black/30 print:border-black">Assigned Date</th>
              <th className="py-1.5 px-2.5 text-left whitespace-nowrap w-32 border-r border-black/30 print:border-black">Assigned By</th>
              <th className="py-1.5 px-2.5 text-left whitespace-nowrap w-24">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/30 print:divide-black text-black">
            {effectiveAssets.map((item) => (
              <tr key={item.id}>
                <td className="py-1.5 px-2.5 font-mono font-bold text-[#2A3260] print:text-black whitespace-nowrap border-r border-black/30 print:border-black">
                  {item.assetCode || `AST-${item.id}`}
                </td>
                <td className="py-1.5 px-2.5 font-medium border-r border-black/30 print:border-black">
                  {item.assetName || item.name || "Capital Equipment"}
                </td>
                <td className="py-1.5 px-2.5 font-mono whitespace-nowrap border-r border-black/30 print:border-black">
                  {item.assignedAt ? new Date(item.assignedAt).toLocaleDateString("en-PH") : "—"}
                </td>
                <td className="py-1.5 px-2.5 whitespace-nowrap border-r border-black/30 print:border-black">
                  {item.assignedByName || "Custodian"}
                </td>
                <td className="py-1.5 px-2.5 whitespace-nowrap">
                  <PrintStatusBadge status={item.status || "active"} />
                </td>
              </tr>
            ))}
            {effectiveAssets.length === 0 && (
              <tr>
                <td colSpan={5} className="py-2.5 text-center text-neutral-500 print:text-black italic text-[10px]">
                  No capital fleet equipment currently allocated to this project work site.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      {/* ─── Schedule A: Summary by Detailed Expense Category ────────────── */}
      {canViewCosts && accounting.summaryRows.length > 0 && (
        <section className="avoid-break">
          <table className="w-full border border-black border-collapse text-[10px] table-auto bg-white">
            <thead>
              <tr className="border-b border-black bg-neutral-100 print:bg-white text-black">
                <th colSpan={7} className="py-1.5 px-2.5 text-left font-bold uppercase tracking-wider text-[10px]">
                  <div className="flex items-center justify-between gap-2">
                    <span>Chart-of-Accounts Cost Summary by Category</span>
                    <span className="text-[9.5px] font-mono">
                      {accounting.summaryRows.length} Categor(y/ies) · Net {formatAccountingPhp(accounting.totals.netExpenditure, { showCreditTag: true })}
                    </span>
                  </div>
                </th>
              </tr>
              <tr className="border-b border-black bg-neutral-50 print:bg-white text-[9px] font-bold uppercase tracking-wider text-black">
                <th className="py-1.5 px-2 text-left whitespace-nowrap border-r border-black/30 print:border-black">Acct Code</th>
                <th className="py-1.5 px-2 text-left border-r border-black/30 print:border-black">Expense Category Title</th>
                <th className="py-1.5 px-2 text-right whitespace-nowrap border-r border-black/30 print:border-black">Lines</th>
                <th className="py-1.5 px-2 text-right whitespace-nowrap border-r border-black/30 print:border-black">Debits (DR)</th>
                <th className="py-1.5 px-2 text-right whitespace-nowrap border-r border-black/30 print:border-black">Credits (CR)</th>
                <th className="py-1.5 px-2 text-right whitespace-nowrap border-r border-black/30 print:border-black">Net Total</th>
                <th className="py-1.5 px-2 text-right whitespace-nowrap">% Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/30 print:divide-black text-black">
              {accounting.summaryRows.map((row) => (
                <tr key={row.groupKey}>
                  <td className="py-1 px-2 font-mono text-[9.5px] whitespace-nowrap border-r border-black/30 print:border-black">
                    {row.accountCode}
                  </td>
                  <td className="py-1 px-2 font-semibold border-r border-black/30 print:border-black">{row.title}</td>
                  <td className="py-1 px-2 text-right font-mono tabular-nums border-r border-black/30 print:border-black">{row.lineCount}</td>
                  <td className="py-1 px-2 text-right font-mono tabular-nums border-r border-black/30 print:border-black">
                    {formatAccountingPhp(row.debits)}
                  </td>
                  <td className="py-1 px-2 text-right font-mono tabular-nums border-r border-black/30 print:border-black">
                    {row.credits > 0 ? formatAccountingPhp(-row.credits, { showCreditTag: true }) : "—"}
                  </td>
                  <td className="py-1 px-2 text-right font-mono font-bold tabular-nums border-r border-black/30 print:border-black">
                    {formatAccountingPhp(row.netAmount, { showCreditTag: true })}
                  </td>
                  <td className="py-1 px-2 text-right font-mono tabular-nums">
                    {row.shareOfGrossPct.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-[1.5px] border-black border-b-4 border-double bg-neutral-50 print:bg-white font-bold text-[10px]">
                <td colSpan={2} className="py-1.5 px-2 text-right uppercase tracking-wider border-r border-black/30 print:border-black">
                  Reconciled Total Expenditure:
                </td>
                <td className="py-1.5 px-2 text-right font-mono border-r border-black/30 print:border-black">{accounting.totals.lineCount}</td>
                <td className="py-1.5 px-2 text-right font-mono border-r border-black/30 print:border-black">
                  {formatAccountingPhp(accounting.totals.grossCharges)}
                </td>
                <td className="py-1.5 px-2 text-right font-mono border-r border-black/30 print:border-black">
                  {accounting.totals.totalCredits > 0
                    ? formatAccountingPhp(-accounting.totals.totalCredits, { showCreditTag: true })
                    : "—"}
                </td>
                <td className="py-1.5 px-2 text-right font-mono border-r border-black/30 print:border-black">
                  {formatAccountingPhp(accounting.totals.netExpenditure, { showCreditTag: true })}
                </td>
                <td className="py-1.5 px-2 text-right font-mono">100.0%</td>
              </tr>
            </tfoot>
          </table>
        </section>
      )}

      {/* ─── Section 3: Grouped by Accounting Standard with Per-Row Category ── */}
      {sectionParts
        .filter((part) => part.items.length > 0 || part.alwaysShow)
        .map((part) => {
          const sectionNet = part.items.reduce(
            (sum, { meta }) => sum + meta.numericAmount,
            0
          );
          const showItemCol =
            part.key === "3a-supplies" || part.key === "3b-materials";
          // 3B splits category into the general class + the item's own category.
          const showItemCategoryCol = part.key === "3b-materials";
          const totalCols =
            2 +
            (showItemCol ? 1 : 0) +
            (showItemCategoryCol ? 1 : 0) +
            (part.hasQtyCols ? 1 : 0) +
            (canViewCosts ? 1 : 0);

          return (
            <section key={part.key}>
              <table className="w-full border border-black border-collapse text-[9.5px] table-fixed bg-white">
                <thead>
                  <tr className="border-b border-black bg-neutral-100 print:bg-white text-black">
                    <th colSpan={totalCols} className="py-1 px-2 text-left font-bold uppercase tracking-wider text-[9.5px]">
                      <div className="flex items-center justify-between gap-2">
                        <span>{part.title}</span>
                        <span className="text-[9px] font-mono shrink-0">
                          {part.accountCode} · {part.items.length} Line(s)
                          {canViewCosts ? ` · ${formatAccountingPhp(sectionNet, { showCreditTag: true })}` : ""}
                        </span>
                      </div>
                    </th>
                  </tr>
                  <tr className="border-b border-black bg-neutral-50 print:bg-white text-[8.5px] font-bold uppercase tracking-wider text-black">
                    <th
                      className={cn(
                        "py-1 px-2 text-left whitespace-nowrap border-r border-black/30 print:border-black",
                        showItemCategoryCol
                          ? canViewCosts
                            ? "w-[12%]"
                            : "w-[13%]"
                          : showItemCol
                          ? canViewCosts
                            ? "w-[13%]"
                            : "w-[14%]"
                          : part.hasQtyCols
                            ? "w-[14%]"
                            : "w-[15%]"
                      )}
                    >
                      Date
                    </th>
                    {showItemCol && (
                      <th
                        className={cn(
                          "py-1 px-2 text-left border-r border-black/30 print:border-black",
                          showItemCategoryCol
                            ? canViewCosts
                              ? "w-[35%]"
                              : "w-[44%]"
                            : canViewCosts
                              ? "w-[47%]"
                              : "w-[55%]"
                        )}
                      >
                        Item
                      </th>
                    )}
                    <th
                      className={cn(
                        "py-1 px-2 text-left border-r border-black/30 print:border-black",
                        showItemCategoryCol
                          ? "w-[15%]"
                          : showItemCol
                          ? canViewCosts
                            ? "w-[16%]"
                            : "w-[18%]"
                          : part.hasQtyCols
                            ? canViewCosts
                              ? "w-[56%]"
                              : "w-[85%]"
                            : canViewCosts
                              ? "w-[68%]"
                              : "w-[85%]"
                      )}
                    >
                      {showItemCategoryCol ? "General Category" : "Category"}
                    </th>
                    {showItemCategoryCol && (
                      <th className="py-1 px-2 text-left border-r border-black/30 print:border-black w-[15%]">
                        Item Category
                      </th>
                    )}
                    {part.hasQtyCols && (
                      <th
                        className={cn(
                          "py-1 px-2 text-right whitespace-nowrap border-r border-black/30 print:border-black",
                          showItemCol
                            ? canViewCosts
                              ? "w-[11%]"
                              : "w-[13%]"
                            : "w-[13%]"
                        )}
                      >
                        Quantity
                      </th>
                    )}
                    {canViewCosts && (
                      <th
                        className={cn(
                          "py-1 px-2 text-right whitespace-nowrap",
                          showItemCategoryCol
                            ? "w-[12%]"
                            : showItemCol
                              ? "w-[13%]"
                              : "w-[17%]"
                        )}
                      >
                        Amount
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/30 print:divide-black text-black">
                  {part.items.map(({ line, meta }) => {
                    const sourceBadge =
                      line.lineType === "material" || line.source === "project_manual"
                        ? "Direct Purchase"
                        : line.source === "request"
                          ? "Stock Request"
                          : null;
                    const qtyText = part.hasQtyCols
                      ? line.quantity != null
                        ? `${Number(line.quantity)} ${line.consumableUnit || line.unit || "units"}`
                        : "1 lot"
                      : null;
                    const displayItemName = cleanPrintItemName(
                      line.consumableName || line.name || "Project item"
                    );
                    const materialCats = showItemCategoryCol
                      ? resolveMaterialCategoryColumns(line, meta)
                      : null;

                    return (
                      <tr key={line.id}>
                        <td className="py-1 px-2 font-mono whitespace-nowrap border-r border-black/30 print:border-black align-top">
                          {line.incurredOn || "Unrecorded"}
                        </td>
                        {showItemCol && (
                          <td className="py-1 px-2 font-medium border-r border-black/30 print:border-black align-top wrap-break-word">
                            <span className="font-semibold">{displayItemName}</span>
                            {(line.referenceCode || sourceBadge) && (
                              <span className="ml-1.5 text-[8px] font-mono text-neutral-600 print:text-black">
                                [{[
                                  sourceBadge,
                                  line.referenceCode ? `Ref: ${line.referenceCode}` : null,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}]
                              </span>
                            )}
                          </td>
                        )}
                        <td className="py-1 px-2 font-semibold text-[8.5px] border-r border-black/30 print:border-black align-top wrap-break-word">
                          {materialCats ? materialCats.general : meta.lineCategoryLabel}
                        </td>
                        {materialCats && (
                          <td className="py-1 px-2 text-[8.5px] border-r border-black/30 print:border-black align-top wrap-break-word">
                            {materialCats.item ?? "—"}
                          </td>
                        )}
                        {part.hasQtyCols && (
                          <td className="py-1 px-2 text-right font-mono tabular-nums whitespace-nowrap border-r border-black/30 print:border-black align-top">
                            {qtyText}
                          </td>
                        )}
                        {canViewCosts && (
                          <td className="py-1 px-2 text-right font-mono font-semibold tabular-nums whitespace-nowrap align-top">
                            {formatAccountingPhp(meta.numericAmount, { showCreditTag: true })}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {part.items.length === 0 && (
                    <tr>
                      <td
                        colSpan={totalCols}
                        className="py-2.5 text-center text-neutral-500 print:text-black italic text-[10px]"
                      >
                        {part.emptyText}
                      </td>
                    </tr>
                  )}
                </tbody>
                {part.items.length > 0 && canViewCosts && (
                  <tfoot>
                    {part.categorySubtotals.length > 1 && (
                      <tr className="border-t border-black bg-neutral-50/70 print:bg-white text-[9.5px]">
                        <td colSpan={totalCols} className="py-1 px-2.5">
                          <span className="font-bold uppercase tracking-wider mr-2">
                            Category Breakdown:
                          </span>
                          {part.categorySubtotals
                            .map(
                              (c) =>
                                `${c.category} (${c.count}): ${formatAccountingPhp(c.netTotal, { showCreditTag: true })}`
                            )
                            .join(" · ")}
                        </td>
                      </tr>
                    )}
                    <tr className="border-t-[1.5px] border-black border-b-4 border-double bg-neutral-50 print:bg-white font-bold text-[10px]">
                      <td
                        colSpan={totalCols - 1}
                        className="py-1.5 px-2.5 text-right uppercase tracking-wider border-r border-black/30 print:border-black"
                      >
                        Group Subtotal ({part.items.length} line(s)):
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-mono whitespace-nowrap">
                        {formatAccountingPhp(sectionNet, { showCreditTag: true })}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </section>
          );
        })}

      {/* ─── Signatories ────────────────────────────────────────────────── */}
      <PrintSignatories
        signers={[
          { name: projectLead, role: "Prepared by", title: "Project Lead / Requestor" },
          { name: "Head Property Custodian", role: "Certified Correct", title: "Property & Logistics Office" },
          { name: "Internal Auditor / VP Admin", role: "Approved & Audited by", title: "Financial & COA Oversight" },
        ]}
      />

      {/* ─── Institutional Footer ───────────────────────────────────────── */}
      <footer className="avoid-break pt-2 border-t border-neutral-300 print:border-black">
        <div className="flex items-center justify-between text-[9px] text-neutral-600 print:text-black font-mono">
          <div>Cebu Roosevelt Memorial Colleges, Inc. · CRMC-AIMS Individual Project Dossier</div>
          <div>Official Project Audit</div>
          <div suppressHydrationWarning>
            Verification Code: CRMC-PRJ-{projectCode}-{generatedAt.getTime().toString(36).toUpperCase()}
          </div>
        </div>
      </footer>
    </div>
  );
}
