"use client";

import { useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  X,
  Printer,
  FileSpreadsheet,
  Calendar,
  Filter,
  Receipt,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import type { Project, ProjectExpenseLine } from "@/types/projects";
import { toCsv } from "@/lib/csv";
import { escapeHtml } from "@/lib/html";
import {
  classifyProjectExpenseLine,
  formatAccountingPhp,
  getLocalDateString,
  getLocalMonthString,
  summarizeProjectAccounting,
  type ProjectAccountingGroupKey,
} from "@/lib/project-expense-accounting";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import { cn } from "@/lib/utils";

function formatLongDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso.includes("T") ? iso : `${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/** Drop redundant qty/PO suffixes when qty is shown in its own column. */
function cleanItemDescription(description: string): string {
  return description
    .replace(/\s*\(\s*[\d.,]+\s*[×x]\s*₱?[\d.,]+\s*\)\s*(\[PO:[^\]]+\])?\s*$/iu, "")
    .replace(/\s*[×x]\s*[\d.,]+\s*[a-zA-Z/%°]+\s*$/u, "")
    .trim();
}

export type DateFilterMode =
  | "all"
  | "this_month"
  | "last_month"
  | "specific_month"
  | "custom";

export interface ExpensePrintDateRange {
  dateFilterMode: DateFilterMode;
  specificMonth?: string;
  customStart?: string;
  customEnd?: string;
  accountFilter?: string;
}

export function resolveExpensePrintPeriod(range: ExpensePrintDateRange): {
  startDate: string | null;
  endDate: string | null;
  periodLabel: string;
} {
  const now = new Date();
  if (range.dateFilterMode === "this_month") {
    const startDate = getLocalDateString(
      new Date(now.getFullYear(), now.getMonth(), 1)
    );
    const endDate = getLocalDateString(
      new Date(now.getFullYear(), now.getMonth() + 1, 0)
    );
    const periodLabel = now.toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    });
    return { startDate, endDate, periodLabel };
  }
  if (range.dateFilterMode === "last_month") {
    const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const startDate = getLocalDateString(lastMonthDate);
    const endDate = getLocalDateString(
      new Date(now.getFullYear(), now.getMonth(), 0)
    );
    const periodLabel = lastMonthDate.toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    });
    return { startDate, endDate, periodLabel };
  }
  if (range.dateFilterMode === "specific_month" && range.specificMonth) {
    const [y, m] = range.specificMonth.split("-").map(Number);
    if (y && m) {
      const target = new Date(y, m - 1, 1);
      const startDate = `${range.specificMonth}-01`;
      const endDate = getLocalDateString(new Date(y, m, 0));
      const periodLabel = target.toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
      });
      return { startDate, endDate, periodLabel };
    }
  }
  if (range.dateFilterMode === "custom") {
    const startDate = range.customStart || null;
    const endDate = range.customEnd || null;
    if (startDate && endDate) {
      return {
        startDate,
        endDate,
        periodLabel: `${formatLongDate(startDate)} – ${formatLongDate(endDate)}`,
      };
    }
    if (startDate) {
      return {
        startDate,
        endDate: null,
        periodLabel: `From ${formatLongDate(startDate)}`,
      };
    }
    if (endDate) {
      return {
        startDate: null,
        endDate,
        periodLabel: `Until ${formatLongDate(endDate)}`,
      };
    }
  }
  return { startDate: null, endDate: null, periodLabel: "Cumulative / All Dates" };
}

/**
 * Generates an itemized COA/CHED accounting CSV with UTF-8 BOM & formula neutralization.
 */
export function buildProjectExpenseCsv(
  project: Project,
  filteredLines: ProjectExpenseLine[],
  periodLabel: string
): string {
  const accounting = summarizeProjectAccounting(filteredLines, project.budget);
  const headers = [
    "Project Code",
    "Project Name",
    "Period",
    "Standard Group Code",
    "Accounting Expense Group",
    "Account Code",
    "Row Category",
    "Incurred Date",
    "Item Name",
    "Quantity",
    "Unit",
    "Unit Cost (PHP)",
    "Debit (PHP)",
    "Credit (PHP)",
    "Net Amount (PHP)",
    "Recorded By",
    "Notes / Reference",
  ];

  const rows: (string | number | null | undefined)[][] = [];
  for (const grp of accounting.accountingGroups) {
    for (const { line, meta } of grp.items) {
      const amt = meta.numericAmount;
      const debit = amt >= 0 ? amt.toFixed(2) : "0.00";
      const credit = amt < 0 ? Math.abs(amt).toFixed(2) : "0.00";
      rows.push([
        project.projectCode,
        project.name,
        periodLabel,
        grp.standardGroupCode,
        grp.standardGroupTitle,
        meta.accountCode,
        meta.lineCategoryLabel,
        line.incurredOn,
        cleanItemDescription(line.consumableName || line.description || ""),
        grp.hasQtyCols && line.quantity != null ? Number(line.quantity) : "",
        grp.hasQtyCols ? line.consumableUnit || "pcs" : "",
        grp.hasQtyCols && line.unitCost != null ? Number(line.unitCost).toFixed(2) : "",
        debit,
        credit,
        amt.toFixed(2),
        line.recordedByName,
        line.notes || "",
      ]);
    }
  }

  // Reconciled accounting footer rows
  rows.push([
    project.projectCode,
    project.name,
    periodLabel,
    "TOTAL-DR",
    "GROSS DIRECT & MATERIAL CHARGES",
    "",
    "",
    "",
    `${accounting.totals.lineCount} ledger entry(ies)`,
    "",
    "",
    "",
    accounting.totals.grossCharges.toFixed(2),
    "0.00",
    accounting.totals.grossCharges.toFixed(2),
    "",
    "",
  ]);
  rows.push([
    project.projectCode,
    project.name,
    periodLabel,
    "TOTAL-CR",
    "LESS: CREDITS, RETURNS & REVERSALS",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "0.00",
    accounting.totals.totalCredits.toFixed(2),
    (-accounting.totals.totalCredits).toFixed(2),
    "",
    "",
  ]);
  rows.push([
    project.projectCode,
    project.name,
    periodLabel,
    "TOTAL-NET",
    "NET PROJECT EXPENDITURE",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    accounting.totals.grossCharges.toFixed(2),
    accounting.totals.totalCredits.toFixed(2),
    accounting.totals.netExpenditure.toFixed(2),
    "",
    "",
  ]);
  if (accounting.totals.approvedBudget != null) {
    rows.push([
      project.projectCode,
      project.name,
      periodLabel,
      "BUDGET",
      "APPROVED PROJECT BUDGET",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      accounting.totals.approvedBudget.toFixed(2),
      "",
      `Variance: ${(accounting.totals.budgetVariance ?? 0).toFixed(2)}`,
    ]);
  }

  return toCsv(headers, rows);
}

/**
 * Generates an institutional pure-black COA-aligned Project Cost Statement HTML
 * grouping rows by formal Accounting Standard Expense Group while displaying each
 * member row's exact Category and inline group category subtotals.
 */
export function buildProjectExpensePrintHtml(params: {
  project: Project;
  filteredLines: ProjectExpenseLine[];
  periodLabel: string;
  accountFilterLabel?: string;
  logoUrl?: string;
  generatedDate?: string;
}): string {
  const {
    project,
    filteredLines,
    periodLabel,
    accountFilterLabel = "All Expense Accounts",
    logoUrl = "/CRMC%20LOGO.png",
    generatedDate = formatLongDate(getLocalDateString()),
  } = params;

  const accounting = summarizeProjectAccounting(filteredLines, project.budget);
  const { totals, summaryRows, accountingGroups } = accounting;

  const scheduleSummaryHtml =
    summaryRows.length === 0
      ? `<tr><td colspan="7" class="empty">No ledger entries recorded for the selected filters.</td></tr>`
      : summaryRows
          .map(
            (r) => `
          <tr>
            <td class="mono">${escapeHtml(r.accountCode)}</td>
            <td class="bold">${escapeHtml(r.title)}</td>
            <td class="num mono">${r.lineCount}</td>
            <td class="num mono">${escapeHtml(formatAccountingPhp(r.debits))}</td>
            <td class="num mono">${r.credits > 0 ? escapeHtml(formatAccountingPhp(-r.credits, { showCreditTag: true })) : "—"}</td>
            <td class="num mono bold">${escapeHtml(formatAccountingPhp(r.netAmount, { showCreditTag: true }))}</td>
            <td class="num mono">${r.shareOfGrossPct.toFixed(1)}%</td>
          </tr>`
          )
          .join("");

  const groupedLedgersHtml =
    accountingGroups.length === 0
      ? ""
      : accountingGroups
          .map((grp, gIdx) => {
            const sectionCode = String.fromCharCode(66 + gIdx); // B, C, D...
            const showItemCol =
              grp.standardGroupKey === "coa_supplies" ||
              grp.standardGroupKey === "coa_materials";
            const colSpan = 4 + (showItemCol ? 1 : 0) + (grp.hasQtyCols ? 2 : 0);
            const rowsHtml = grp.items
              .map(({ line, meta }, rowIdx) => {
                const amt = meta.numericAmount;
                const itemCell = showItemCol
                  ? `<td class="bold">${escapeHtml(
                      cleanItemDescription(line.consumableName || line.description || "")
                    )}</td>`
                  : "";
                const qtyCell = grp.hasQtyCols
                  ? `<td class="num mono nowrap">${
                      line.quantity != null
                        ? `${escapeHtml(String(Number(line.quantity)))}${line.consumableUnit ? ` ${escapeHtml(line.consumableUnit)}` : ""}`
                        : "—"
                    }</td>
                     <td class="num mono nowrap">${
                       line.unitCost != null ? escapeHtml(formatAccountingPhp(line.unitCost)) : "—"
                     }</td>`
                  : "";
                const amountDisplay = formatAccountingPhp(amt, { showCreditTag: true });

                return `
                  <tr>
                    <td class="mono center">${rowIdx + 1}</td>
                    <td class="mono nowrap">${escapeHtml(line.incurredOn)}</td>
                    ${itemCell}
                    <td><span class="cat-tag">${escapeHtml(meta.lineCategoryLabel)}</span></td>
                    ${qtyCell}
                    <td class="num mono bold">${escapeHtml(amountDisplay)}</td>
                  </tr>`;
              })
              .join("");

            const categorySummaryLine =
              grp.categorySubtotals.length > 1
                ? `<tr class="cat-breakdown-row">
                     <td colspan="${colSpan}">
                       <strong>Breakdown by Member Category:</strong>
                       ${grp.categorySubtotals
                         .map(
                           (c) =>
                             `${escapeHtml(c.category)} (${c.count}): <span class="mono bold">${escapeHtml(
                               formatAccountingPhp(c.netTotal, { showCreditTag: true })
                             )}</span>`
                         )
                         .join(" &nbsp;·&nbsp; ")}
                     </td>
                   </tr>`
                : "";

            return `
              <div class="ledger-block">
                <table>
                  <thead>
                    <tr class="group-banner-row">
                      <th colspan="${colSpan}">
                        <div class="section-bar-inner">
                          <span>Schedule ${sectionCode} · ${escapeHtml(grp.standardGroupCode)} — ${escapeHtml(grp.standardGroupTitle)}</span>
                          <span class="mono">${grp.items.length} item${grp.items.length === 1 ? "" : "s"} · Group Total ${escapeHtml(formatAccountingPhp(grp.netTotal, { showCreditTag: true }))}</span>
                        </div>
                      </th>
                    </tr>
                    <tr>
                      <th class="center" style="width: ${showItemCol ? "4%" : "5%"};">#</th>
                      <th style="width: ${showItemCol ? "11%" : grp.hasQtyCols ? "12%" : "14%"};">Date</th>
                      ${showItemCol ? '<th style="width: 41%;">Item</th>' : ""}
                      <th style="width: ${showItemCol ? "15%" : grp.hasQtyCols ? "45%" : "63%"};">Category</th>
                      ${
                        grp.hasQtyCols
                          ? `<th class="num" style="width: ${showItemCol ? "9%" : "11%"};">Qty &amp; Unit</th><th class="num" style="width: ${showItemCol ? "9%" : "12%"};">Unit Cost</th>`
                          : ""
                      }
                      <th class="num" style="width: ${showItemCol ? "11%" : grp.hasQtyCols ? "15%" : "18%"};">Amount (PHP)</th>
                    </tr>
                  </thead>
                  <tbody>${rowsHtml}</tbody>
                  <tfoot>
                    ${categorySummaryLine}
                    <tr class="subtotal-row">
                      <td colspan="${colSpan - 1}" class="num bold">
                        Group Subtotal — ${escapeHtml(grp.standardGroupTitle)} (${grp.items.length} line${grp.items.length === 1 ? "" : "s"}):
                      </td>
                      <td class="num mono bold double-rule">${escapeHtml(formatAccountingPhp(grp.netTotal, { showCreditTag: true }))}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>`;
          })
          .join("");

  const varianceLineHtml =
    totals.approvedBudget != null
      ? `
      <div class="fin-row">
        <span>Approved Budget Ceiling</span>
        <span class="mono bold">${escapeHtml(formatAccountingPhp(totals.approvedBudget))}</span>
      </div>
      <div class="fin-row">
        <span>Budget Variance (${(totals.budgetVariance ?? 0) >= 0 ? "Remaining" : "Overrun"})</span>
        <span class="mono bold">${escapeHtml(formatAccountingPhp(totals.budgetVariance))}${
          totals.budgetUtilizationPct != null ? ` (${totals.budgetUtilizationPct.toFixed(1)}%)` : ""
        }</span>
      </div>`
      : `
      <div class="fin-row">
        <span>Approved Budget Ceiling</span>
        <span class="mono">Unbudgeted</span>
      </div>`;

  const controlNo = `CRMC-ACCT-${project.projectCode}-${getLocalDateString().replace(/-/g, "")}`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Accounting Cost Statement — ${escapeHtml(project.projectCode)}</title>
  <style>
    @page { size: letter portrait; margin: 11mm 12mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: "Segoe UI", Arial, Helvetica, sans-serif;
      color: #000;
      background: #fff;
      font-size: 9pt;
      line-height: 1.35;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .mono { font-family: ui-monospace, "Cascadia Mono", Consolas, monospace; font-variant-numeric: tabular-nums; }
    .bold { font-weight: 700; }
    .num { text-align: right; white-space: nowrap; }
    .center { text-align: center; }
    .nowrap { white-space: nowrap; }
    .inst-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #000;
      padding-bottom: 8px;
      margin-bottom: 10px;
    }
    .inst-left { display: flex; align-items: center; gap: 10px; }
    .inst-left img { width: 46px; height: 46px; object-fit: contain; }
    .inst-title { font-size: 11.5pt; font-weight: 800; text-transform: uppercase; letter-spacing: 0.02em; }
    .inst-office { font-size: 9pt; font-weight: 700; text-transform: uppercase; }
    .inst-addr { font-size: 8pt; }
    .control-box { border: 1px solid #000; padding: 5px 9px; font-size: 8pt; text-align: right; }
    .doc-title-bar {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-bottom: 1px solid #000;
      padding-bottom: 6px;
      margin-bottom: 10px;
    }
    .doc-title-bar h1 { font-size: 10.5pt; font-weight: 800; text-transform: uppercase; letter-spacing: 0.015em; }
    .doc-subtitle { font-size: 8.2pt; margin-top: 2px; }
    .exec-grid {
      display: grid;
      grid-template-columns: 1.35fr 1fr;
      gap: 10px;
      margin-bottom: 12px;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .exec-card { border: 1px solid #000; padding: 7px 9px; }
    .exec-card-title {
      font-size: 7.5pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      border-bottom: 1px solid #000;
      padding-bottom: 3px;
      margin-bottom: 5px;
    }
    .profile-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 5px 10px;
      font-size: 8pt;
    }
    .meta-lbl { font-size: 6.8pt; font-weight: 700; text-transform: uppercase; display: block; opacity: 0.85; }
    .fin-row { display: flex; justify-content: space-between; align-items: baseline; font-size: 8.2pt; padding: 2px 0; }
    .fin-net {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      font-size: 9.2pt;
      font-weight: 800;
      border-top: 1px solid #000;
      border-bottom: 3px double #000;
      padding: 4px 0;
      margin: 3px 0;
    }
    .keep-with-next { break-after: avoid; page-break-after: avoid; }
    .section-bar-inner {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      font-size: 8.2pt;
      font-weight: 800;
      text-transform: uppercase;
    }
    .group-banner-row th {
      background: #f5f5f5;
      padding: 5px 7px;
      border-bottom: 1.5px solid #000;
    }
    .ledger-block { margin-bottom: 8px; }
    table { width: 100%; table-layout: fixed; border-collapse: collapse; border: 1px solid #000; font-size: 8pt; }
    thead { display: table-header-group; }
    tfoot { display: table-row-group; }
    tr { page-break-inside: avoid; break-inside: avoid; }
    th, td { border: 1px solid #000; padding: 3px 5px; vertical-align: top; word-wrap: break-word; overflow-wrap: break-word; line-height: 1.25; }
    th { font-size: 7pt; font-weight: 800; text-transform: uppercase; letter-spacing: 0.03em; background: #fff; }
    .subline { font-size: 7pt; margin-top: 2px; color: #000; }
    .cat-tag {
      display: inline-block;
      border: 1px solid #000;
      padding: 1px 4px;
      font-size: 7pt;
      font-weight: 700;
      line-height: 1.15;
    }
    .cat-breakdown-row td {
      font-size: 7.5pt;
      background: #fff;
      border-top: 1px dashed #000;
      padding: 4px 6px;
    }
    .subtotal-row td { border-top: 1.5px solid #000; background: #fff; font-weight: 700; }
    .double-rule { border-bottom: 3px double #000; }
    .empty { text-align: center; padding: 14px; font-style: italic; }
    .signatories {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 14px;
      margin-top: 20px;
      padding-top: 10px;
      border-top: 1.5px solid #000;
      page-break-inside: avoid;
      break-inside: avoid;
      font-size: 8pt;
      text-align: center;
    }
    .sig-role { text-align: left; font-weight: 700; text-transform: uppercase; font-size: 7.2pt; }
    .sig-line { border-bottom: 1px solid #000; height: 26px; margin-bottom: 4px; }
    .sig-name { font-weight: 800; text-transform: uppercase; }
    .sig-date { font-size: 7pt; margin-top: 2px; }
  </style>
</head>
<body>
  <header class="inst-header">
    <div class="inst-left">
      <img src="${escapeHtml(logoUrl)}" alt="CRMC Seal" />
      <div>
        <div class="inst-title">Cebu Roosevelt Memorial Colleges, Inc.</div>
        <div class="inst-office">Property Custodian &amp; Accounting Office</div>
        <div class="inst-addr">Upper Pandan, Bogo City, Cebu 6010 · Institutional Project Expenditure Statement</div>
      </div>
    </div>
    <div class="control-box mono">
      <div><strong>Ref:</strong> ${escapeHtml(controlNo)}</div>
      <div><strong>Printed:</strong> ${escapeHtml(generatedDate)}</div>
    </div>
  </header>

  <div class="doc-title-bar">
    <div>
      <h1>Statement of Project Expenditures &amp; Cost Allocation</h1>
      <div class="doc-subtitle">
        <strong>${escapeHtml(project.projectCode)}</strong> — ${escapeHtml(project.name)} · Period: ${escapeHtml(periodLabel)} · Filter: ${escapeHtml(accountFilterLabel)}
      </div>
    </div>
    <div class="mono" style="font-size: 7.5pt; font-weight: 800;">COA / CHED ACCOUNTING STANDARD</div>
  </div>

  <div class="exec-grid">
    <div class="exec-card">
      <div class="exec-card-title">I. Project Profile &amp; Responsibility Center</div>
      <div class="profile-grid">
        <div><span class="meta-lbl">Department / Office</span><span class="bold">${escapeHtml(project.department || "General Operations")}</span></div>
        <div><span class="meta-lbl">Work Site / Location</span><span class="bold">${escapeHtml(project.location || "CRMC Main Campus")}</span></div>
        <div><span class="meta-lbl">Implementation Dates</span><span class="mono">${escapeHtml(formatLongDate(project.startDate))} → ${escapeHtml(formatLongDate(project.endDate))}</span></div>
        <div><span class="meta-lbl">Accountable Lead</span><span class="bold">${escapeHtml(project.createdByName || "Property Custodian")}</span></div>
      </div>
    </div>
    <div class="exec-card">
      <div class="exec-card-title">II. Executive Financial Reconciliation (${escapeHtml(periodLabel)})</div>
      <div class="fin-row">
        <span>Gross Charges (DR · ${totals.lineCount} entries)</span>
        <span class="mono bold">${escapeHtml(formatAccountingPhp(totals.grossCharges))}</span>
      </div>
      <div class="fin-row">
        <span>Less: Credits, Rebates &amp; Reversals (CR)</span>
        <span class="mono bold">${totals.totalCredits > 0 ? escapeHtml(formatAccountingPhp(-totals.totalCredits, { showCreditTag: true })) : "₱0.00"}</span>
      </div>
      <div class="fin-net">
        <span>NET PROJECT EXPENDITURE</span>
        <span class="mono">${escapeHtml(formatAccountingPhp(totals.netExpenditure, { showCreditTag: true }))}</span>
      </div>
      ${varianceLineHtml}
    </div>
  </div>

  <div class="ledger-block">
    <table>
      <thead>
        <tr class="group-banner-row">
          <th colspan="7">
            <div class="section-bar-inner">
              <span>Schedule A · Summary by Detailed Expense Category</span>
              <span class="mono">${summaryRows.length} categor${summaryRows.length === 1 ? "y" : "ies"} · ${totals.lineCount} lines</span>
            </div>
          </th>
        </tr>
        <tr>
          <th style="width: 78px;">Acct Code</th>
          <th>Expense Category Title</th>
          <th class="num" style="width: 50px;">Lines</th>
          <th class="num" style="width: 92px;">Debits (DR)</th>
          <th class="num" style="width: 92px;">Credits (CR)</th>
          <th class="num" style="width: 98px;">Net Amount</th>
          <th class="num" style="width: 54px;">% Share</th>
        </tr>
      </thead>
      <tbody>${scheduleSummaryHtml}</tbody>
      <tfoot>
        <tr class="subtotal-row">
          <td colspan="2" class="num bold">RECONCILED TOTAL PROJECT EXPENDITURE:</td>
          <td class="num mono">${totals.lineCount}</td>
          <td class="num mono">${escapeHtml(formatAccountingPhp(totals.grossCharges))}</td>
          <td class="num mono">${totals.totalCredits > 0 ? escapeHtml(formatAccountingPhp(-totals.totalCredits, { showCreditTag: true })) : "—"}</td>
          <td class="num mono bold double-rule">${escapeHtml(formatAccountingPhp(totals.netExpenditure, { showCreditTag: true }))}</td>
          <td class="num mono">100.0%</td>
        </tr>
      </tfoot>
    </table>
  </div>

  ${groupedLedgersHtml}

  <div class="signatories">
    <div>
      <div class="sig-role">Prepared by:</div>
      <div class="sig-line"></div>
      <div class="sig-name">${escapeHtml(project.createdByName || "Property Custodian Staff")}</div>
      <div>Project Lead / Preparer</div>
      <div class="sig-date mono">Date: ________________</div>
    </div>
    <div>
      <div class="sig-role">Verified by (Accounting):</div>
      <div class="sig-line"></div>
      <div class="sig-name">Internal Auditor / Comptroller</div>
      <div>Financial Audit &amp; COA Review</div>
      <div class="sig-date mono">Date: ________________</div>
    </div>
    <div>
      <div class="sig-role">Certified Correct:</div>
      <div class="sig-line"></div>
      <div class="sig-name">Head Property Custodian</div>
      <div>Property &amp; Logistics Office</div>
      <div class="sig-date mono">Date: ________________</div>
    </div>
    <div>
      <div class="sig-role">Approved by:</div>
      <div class="sig-line"></div>
      <div class="sig-name">VP for Administration</div>
      <div>College Executive Administration</div>
      <div class="sig-date mono">Date: ________________</div>
    </div>
  </div>
</body>
</html>`;
}

export function ProjectExpensePrintDialog({
  project,
  expenses,
  isOpen,
  onClose,
}: {
  project: Project | null;
  expenses: ProjectExpenseLine[];
  isOpen: boolean;
  onClose: () => void;
}) {
  const [dateFilterMode, setDateFilterMode] = useState<DateFilterMode>("all");
  const [specificMonth, setSpecificMonth] = useState(() => getLocalMonthString());
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [accountFilter, setAccountFilter] = useState<string>("all");
  const [isPrinting, setIsPrinting] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useFocusTrap(isOpen && !!project, dialogRef, onClose);

  const period = useMemo(
    () =>
      resolveExpensePrintPeriod({
        dateFilterMode,
        specificMonth,
        customStart,
        customEnd,
      }),
    [dateFilterMode, specificMonth, customStart, customEnd]
  );

  // Distinct expense account groups present in the current project ledger
  const availableAccounts = useMemo(() => {
    const map = new Map<ProjectAccountingGroupKey, string>();
    for (const line of expenses) {
      const meta = classifyProjectExpenseLine(line);
      if (!map.has(meta.groupKey)) {
        map.set(meta.groupKey, meta.groupTitle);
      }
    }
    return Array.from(map.entries()).map(([key, title]) => ({ key, title }));
  }, [expenses]);

  const filteredLines = useMemo(() => {
    return expenses.filter((line) => {
      if (period.startDate && line.incurredOn < period.startDate) return false;
      if (period.endDate && line.incurredOn > period.endDate) return false;
      if (accountFilter !== "all") {
        const meta = classifyProjectExpenseLine(line);
        if (meta.groupKey !== accountFilter) return false;
      }
      return true;
    });
  }, [expenses, period.startDate, period.endDate, accountFilter]);

  const accounting = useMemo(
    () => summarizeProjectAccounting(filteredLines, project?.budget),
    [filteredLines, project?.budget]
  );

  if (!isOpen || !project) return null;

  const selectedAccountLabel =
    accountFilter === "all"
      ? "All Expense Accounts"
      : availableAccounts.find((a) => a.key === accountFilter)?.title ?? "Selected Account";

  const handleExportCsv = () => {
    const csv = buildProjectExpenseCsv(project, filteredLines, period.periodLabel);
    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${project.projectCode}-cost-ledger-${getLocalDateString()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    if (isPrinting) return;
    setIsPrinting(true);
    const logoUrl = `${window.location.origin}/CRMC%20LOGO.png`;
    const html = buildProjectExpensePrintHtml({
      project,
      filteredLines,
      periodLabel: period.periodLabel,
      accountFilterLabel: selectedAccountLabel,
      logoUrl,
      generatedDate: formatLongDate(getLocalDateString()),
    });

    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "none";
    iframe.style.opacity = "0";
    iframe.style.pointerEvents = "none";
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      setIsPrinting(false);
      return;
    }

    doc.open();
    doc.write(html);
    doc.close();

    let triggered = false;
    const triggerPrint = () => {
      if (triggered) return;
      triggered = true;
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setIsPrinting(false);
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    };

    const img = doc.querySelector("img");
    if (img && !img.complete) {
      img.addEventListener("load", () => setTimeout(triggerPrint, 80), { once: true });
      img.addEventListener("error", () => setTimeout(triggerPrint, 80), { once: true });
      setTimeout(triggerPrint, 900);
    } else {
      setTimeout(triggerPrint, 200);
    }
  };

  const { totals, summaryRows, accountingGroups } = accounting;

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto print:hidden">
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="expense-report-heading"
        tabIndex={-1}
        className="relative w-full max-w-5xl bg-bg border border-border rounded-2xl shadow-2xl z-10 overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[90vh]"
      >
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-border bg-bg-subtle/50 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Image
              src="/CRMC%20LOGO.png"
              alt="CRMC Logo"
              width={36}
              height={36}
              className="rounded-md border border-border shrink-0 bg-white"
            />
            <div className="min-w-0">
              <h2
                id="expense-report-heading"
                className="text-sm font-bold text-text truncate"
              >
                Project Cost Statement &amp; Accounting Ledger
              </h2>
              <p className="text-[11px] text-text-secondary truncate">
                {project.projectCode} · {project.name} · Grouped by Accounting Standard with Row Categories
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold rounded-lg border border-border bg-bg text-text hover:bg-bg-subtle transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={isPrinting}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-bold rounded-lg bg-accent hover:bg-accent-hover text-white transition-colors cursor-pointer shadow-xs disabled:opacity-60"
            >
              <Printer className="h-3.5 w-3.5" />
              {isPrinting ? "Preparing…" : "Print / Save PDF"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-text-secondary hover:text-text hover:bg-bg-subtle transition-colors cursor-pointer"
              aria-label="Close cost ledger dialog"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Filter Bar: Period & Account Category */}
        <div className="px-5 py-3 border-b border-border bg-bg-subtle/30 shrink-0 flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5 text-text-secondary font-medium">
            <Calendar className="h-3.5 w-3.5" />
            <label htmlFor="expense-print-period" className="sr-only">
              Reporting period
            </label>
            <select
              id="expense-print-period"
              value={dateFilterMode}
              onChange={(e) => setDateFilterMode(e.target.value as DateFilterMode)}
              className="h-8 rounded-lg border border-border bg-bg px-2.5 text-xs text-text focus:outline-none focus:ring-2 focus:ring-accent"
            >
              <option value="all">All Dates (Cumulative)</option>
              <option value="this_month">This Month</option>
              <option value="last_month">Last Month</option>
              <option value="specific_month">Specific Month</option>
              <option value="custom">Custom Range</option>
            </select>
          </div>

          {dateFilterMode === "specific_month" && (
            <input
              type="month"
              aria-label="Select month"
              value={specificMonth}
              onChange={(e) => setSpecificMonth(e.target.value)}
              className="h-8 rounded-lg border border-border bg-bg px-2.5 text-xs text-text"
            />
          )}

          {dateFilterMode === "custom" && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                aria-label="Start date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="h-8 rounded-lg border border-border bg-bg px-2 text-xs text-text"
              />
              <span className="text-text-secondary">to</span>
              <input
                type="date"
                aria-label="End date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="h-8 rounded-lg border border-border bg-bg px-2 text-xs text-text"
              />
            </div>
          )}

          <div className="flex items-center gap-1.5 text-text-secondary font-medium">
            <Filter className="h-3.5 w-3.5" />
            <label htmlFor="expense-print-account" className="sr-only">
              Filter by expense category
            </label>
            <select
              id="expense-print-account"
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
              className="h-8 rounded-lg border border-border bg-bg px-2.5 text-xs text-text focus:outline-none focus:ring-2 focus:ring-accent max-w-[260px]"
            >
              <option value="all">All Categories ({expenses.length})</option>
              {availableAccounts.map((acc) => (
                <option key={acc.key} value={acc.key}>
                  {acc.title}
                </option>
              ))}
            </select>
          </div>

          <span className="ml-auto text-[11px] text-text-secondary font-mono">
            Showing {filteredLines.length} of {expenses.length} line(s)
          </span>
        </div>

        {/* Scrollable Accounting Schedule & Grouped Sub-Ledgers Preview */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Reconciliation Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-border bg-bg-subtle/40 p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-text-secondary">
                Gross Charges (DR)
              </div>
              <div className="text-base font-mono font-bold text-text mt-1 tabular-nums">
                {formatAccountingPhp(totals.grossCharges)}
              </div>
              <div className="text-[10px] text-text-secondary mt-0.5">
                {totals.lineCount} ledger entry(ies)
              </div>
            </div>

            <div className="rounded-xl border border-border bg-bg-subtle/40 p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-text-secondary">
                Credits / Reversals (CR)
              </div>
              <div className="text-base font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                {totals.totalCredits > 0
                  ? formatAccountingPhp(-totals.totalCredits, { showCreditTag: true })
                  : "₱0.00"}
              </div>
              <div className="text-[10px] text-text-secondary mt-0.5">
                Returns &amp; cost reductions
              </div>
            </div>

            <div className="rounded-xl border border-border bg-bg-subtle/40 p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-text-secondary">
                Net Expenditure
              </div>
              <div className="text-base font-mono font-bold text-accent mt-1 tabular-nums">
                {formatAccountingPhp(totals.netExpenditure, { showCreditTag: true })}
              </div>
              <div className="text-[10px] text-text-secondary mt-0.5">
                {period.periodLabel}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-bg-subtle/40 p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-text-secondary">
                Approved Budget Variance
              </div>
              <div className="text-base font-mono font-bold text-text mt-1 tabular-nums">
                {totals.approvedBudget != null
                  ? formatAccountingPhp(totals.budgetVariance)
                  : "Unbudgeted"}
              </div>
              <div className="text-[10px] mt-0.5 flex items-center gap-1">
                {totals.approvedBudget == null ? (
                  <span className="text-text-secondary">Set budget in project settings</span>
                ) : (totals.budgetVariance ?? 0) >= 0 ? (
                  <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3" />
                    Within {formatAccountingPhp(totals.approvedBudget)} ceiling
                  </span>
                ) : (
                  <span className="text-red-600 dark:text-red-400 inline-flex items-center gap-1 font-semibold">
                    <AlertTriangle className="h-3 w-3" />
                    Over {formatAccountingPhp(totals.approvedBudget)} ceiling
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Schedule A: Executive Summary by Detailed Category */}
          <section className="rounded-xl border border-border overflow-hidden bg-card">
            <div className="px-4 py-2.5 bg-bg-subtle/60 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text">
                <Receipt className="h-3.5 w-3.5 text-accent" />
                Schedule A · Summary by Detailed Expense Category
              </div>
              <span className="text-[11px] text-text-secondary font-mono">
                {summaryRows.length} categor{summaryRows.length === 1 ? "y" : "ies"}
              </span>
            </div>
            {summaryRows.length === 0 ? (
              <div className="p-6 text-center text-xs text-text-secondary">
                No expenses match the selected period and category filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-bg-subtle/40 border-b border-border text-[10px] font-bold uppercase tracking-wider text-text-secondary">
                    <tr>
                      <th className="py-2 px-3 text-left">Account Code</th>
                      <th className="py-2 px-3 text-left">Expense Category Title</th>
                      <th className="py-2 px-3 text-right">Lines</th>
                      <th className="py-2 px-3 text-right">Debits (DR)</th>
                      <th className="py-2 px-3 text-right">Credits (CR)</th>
                      <th className="py-2 px-3 text-right">Net Amount</th>
                      <th className="py-2 px-3 text-right">Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {summaryRows.map((row) => (
                      <tr key={row.groupKey} className="hover:bg-bg-subtle/30">
                        <td className="py-2 px-3 font-mono text-[11px] text-text-secondary whitespace-nowrap">
                          {row.accountCode}
                        </td>
                        <td className="py-2 px-3 font-semibold text-text">
                          {row.title}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {row.lineCount}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {formatAccountingPhp(row.debits)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                          {row.credits > 0
                            ? formatAccountingPhp(-row.credits, { showCreditTag: true })
                            : "—"}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold tabular-nums text-text">
                          {formatAccountingPhp(row.netAmount, { showCreditTag: true })}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-text-secondary">
                          {row.shareOfGrossPct.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-bg-subtle/50 border-t border-border font-bold">
                    <tr>
                      <td colSpan={2} className="py-2 px-3 text-right uppercase tracking-wider text-[11px]">
                        Reconciled Portfolio Total
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {totals.lineCount}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {formatAccountingPhp(totals.grossCharges)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                        {totals.totalCredits > 0
                          ? formatAccountingPhp(-totals.totalCredits, { showCreditTag: true })
                          : "—"}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-accent">
                        {formatAccountingPhp(totals.netExpenditure, { showCreditTag: true })}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        100.0%
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </section>

          {/* Itemized Ledgers Grouped by Accounting Standard with Per-Row Category */}
          {accountingGroups.map((grp, idx) => {
            const showItemCol =
              grp.standardGroupKey === "coa_supplies" ||
              grp.standardGroupKey === "coa_materials";
            const previewColSpan =
              4 + (showItemCol ? 1 : 0) + (grp.hasQtyCols ? 2 : 0);

            return (
            <section
              key={grp.standardGroupKey}
              className="rounded-xl border border-border overflow-hidden bg-card"
            >
              <div className="px-4 py-2.5 bg-bg-subtle/60 border-b border-border flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-text">
                  <span className="font-mono text-text-secondary mr-1.5">
                    Schedule {String.fromCharCode(66 + idx)} · {grp.standardGroupCode}
                  </span>
                  {grp.standardGroupTitle}
                </div>
                <div className="text-xs font-mono font-bold text-text tabular-nums">
                  {grp.items.length} item{grp.items.length === 1 ? "" : "s"} · Group Total{" "}
                  {formatAccountingPhp(grp.netTotal, { showCreditTag: true })}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-bg-subtle/30 border-b border-border text-[10px] font-bold uppercase tracking-wider text-text-secondary">
                    <tr>
                      <th className="py-1.5 px-3 text-left w-10">#</th>
                      <th className="py-1.5 px-3 text-left whitespace-nowrap w-24">Date</th>
                      {showItemCol && <th className="py-1.5 px-3 text-left">Item</th>}
                      <th className="py-1.5 px-3 text-left whitespace-nowrap">Category</th>
                      {grp.hasQtyCols && (
                        <>
                          <th className="py-1.5 px-3 text-right whitespace-nowrap w-24">Qty</th>
                          <th className="py-1.5 px-3 text-right whitespace-nowrap w-24">Unit Cost</th>
                        </>
                      )}
                      <th className="py-1.5 px-3 text-right whitespace-nowrap w-28">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {grp.items.map(({ line, meta }, rowIdx) => (
                      <tr key={line.id} className="hover:bg-bg-subtle/20">
                        <td className="py-2 px-3 font-mono text-[11px] text-text-secondary">
                          {rowIdx + 1}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] text-text-secondary whitespace-nowrap">
                          {line.incurredOn}
                        </td>
                        {showItemCol && (
                          <td className="py-2 px-3 font-medium text-text">
                            {cleanItemDescription(line.consumableName || line.description || "")}
                          </td>
                        )}
                        <td className="py-2 px-3 whitespace-nowrap">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-bg-subtle border border-border text-text">
                            {meta.lineCategoryLabel}
                          </span>
                        </td>
                        {grp.hasQtyCols && (
                          <>
                            <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                              {line.quantity != null ? Number(line.quantity) : "—"}{" "}
                              {line.consumableUnit || ""}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                              {line.unitCost != null ? formatAccountingPhp(line.unitCost) : "—"}
                            </td>
                          </>
                        )}
                        <td
                          className={cn(
                            "py-2 px-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap",
                            meta.isCredit
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-text"
                          )}
                        >
                          {formatAccountingPhp(meta.numericAmount, { showCreditTag: true })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  {grp.categorySubtotals.length > 1 && (
                    <tfoot>
                      <tr className="bg-bg-subtle/40 border-t border-border">
                        <td
                          colSpan={previewColSpan}
                          className="px-3 py-2 text-[11px] text-text-secondary"
                        >
                          <span className="font-bold text-text mr-2">Member Categories:</span>
                          <span className="inline-flex flex-wrap gap-x-3 gap-y-1">
                            {grp.categorySubtotals.map((c) => (
                              <span key={c.category}>
                                {c.category} ({c.count}):{" "}
                                <strong className="font-mono text-text">
                                  {formatAccountingPhp(c.netTotal, { showCreditTag: true })}
                                </strong>
                              </span>
                            ))}
                          </span>
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
