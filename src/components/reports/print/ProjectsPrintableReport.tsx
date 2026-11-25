"use client";

import type { ProjectReportRow, ProjectReportSummary, BaseReportFilters } from "@/types/reports";
import { formatAccountingPhp, getLocalDateString } from "@/lib/project-expense-accounting";

interface ProjectsPrintableReportProps {
  data: ProjectReportRow[];
  summary?: ProjectReportSummary;
  canViewCosts?: boolean;
  filters?: BaseReportFilters;
  generatedAt?: Date;
}

/** Formats dates to standard CHED/COA DD-MMM-YYYY format (e.g., 15-Jan-2026). */
function formatChedDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso.includes("T") ? iso : `${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  const day = String(d.getDate()).padStart(2, "0");
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const mon = monthNames[d.getMonth()];
  const year = d.getFullYear();
  return `${day}-${mon}-${year}`;
}

/** Formats currency with Philippine Peso symbol and institutional accounting precision. */
function formatPhp(amount: number | null | undefined): string {
  return formatAccountingPhp(amount, { showCreditTag: true });
}

/** Normalizes internal project status to CHED standard status (Ongoing/Completed/Suspended). */
function formatChedStatus(status: string): "Ongoing" | "Completed" | "Suspended" {
  if (status === "active") return "Ongoing";
  if (status === "completed") return "Completed";
  return "Suspended";
}

export function ProjectsPrintableReport({
  data = [],
  summary,
  canViewCosts = true,
  filters,
  generatedAt = new Date(),
}: ProjectsPrintableReportProps) {
  const totalProjects = summary?.totalProjects ?? data.length;
  const activeProjects = summary?.activeProjects ?? data.filter((d) => d.status === "active").length;
  const completedProjects = summary?.completedProjects ?? data.filter((d) => d.status === "completed").length;
  const suspendedProjects = data.filter((d) => d.status === "on_hold" || d.status === "cancelled").length;
  const totalProjectCostSum = data.reduce((sum, d) => sum + (d.totalProjectCost || 0), 0);
  const totalSuppliesConsumed =
    summary?.totalSuppliesConsumed ?? data.reduce((sum, d) => sum + (d.suppliesConsumedCount || 0), 0);
  const totalMaterialsConsumed =
    summary?.totalMaterialsConsumed ?? data.reduce((sum, d) => sum + (d.materialsConsumedCount || 0), 0);
  const totalSuppliesValue = data.reduce((sum, d) => sum + (d.suppliesValue || 0), 0);
  const totalMaterialsValue = data.reduce((sum, d) => sum + (d.materialsValue || 0), 0);
  const totalDirectOpsValue = data.reduce((sum, d) => sum + (d.directExpensesValue || 0), 0);
  const totalWriteOffsValue = data.reduce((sum, d) => sum + (d.writeOffsValue || 0), 0);
  const totalAdjustmentsValue = data.reduce((sum, d) => sum + (d.adjustmentsValue || 0), 0);

  const formattedGeneratedDate = formatChedDate(getLocalDateString(generatedAt));

  // Determine reporting period display
  const reportingPeriod =
    filters?.startDate && filters?.endDate
      ? `${formatChedDate(filters.startDate)} to ${formatChedDate(filters.endDate)}`
      : filters?.startDate
      ? `From ${formatChedDate(filters.startDate)}`
      : `As of ${formattedGeneratedDate}`;

  const controlNumber = `CRMC-CUST-PRJ-${generatedAt.getFullYear()}${String(generatedAt.getMonth() + 1).padStart(2, "0")}-${String(generatedAt.getDate()).padStart(2, "0")}`;

  return (
    <div className="print-page mx-auto w-full bg-white text-black text-[9.5px] leading-tight font-sans space-y-2 p-0">

      {/* ─── 1. Formal Institutional Header Block (Pure Black Ink) ────────── */}
      <header className="avoid-break border-b-2 border-black pb-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/CRMC%20LOGO.png"
              alt="CRMC Seal"
              className="h-12 w-12 object-contain shrink-0"
            />
            <div className="space-y-0.5">
              <div className="text-[12px] font-black uppercase tracking-wide text-black">
                Cebu Roosevelt Memorial Colleges, Inc.
              </div>
              <div className="text-[10.5px] font-bold text-black uppercase tracking-wider">
                Property Custodian Office
              </div>
              <div className="text-[9px] text-black">
                Upper Pandan, Bogo City, Cebu, Philippines 6010 · aims@crmc.edu.ph
              </div>
            </div>
          </div>

          <div className="border border-black bg-white px-3 py-1 text-right font-mono text-[9px] space-y-0.5 shrink-0 text-black">
            <div>
              <span className="uppercase font-sans font-bold">Control No:</span>{" "}
              <span className="font-bold">{controlNumber}</span>
            </div>
            <div>
              <span className="uppercase font-sans font-bold">Date Printed:</span>{" "}
              <span className="font-semibold">{formattedGeneratedDate}</span>
            </div>
          </div>
        </div>

        <div className="mt-2 pt-1.5 border-t border-black flex items-end justify-between text-black">
          <div>
            <h1 className="text-sm font-black tracking-tight uppercase text-black">
              Custodian Report on Ongoing and Completed Projects
            </h1>
            <div className="text-[10px] font-medium mt-0.5 text-black">
              <span className="font-bold">Reporting Period:</span> {reportingPeriod}
            </div>
          </div>
          <div className="text-right text-[9px] font-mono text-black">
            <span>CHED / COA Property Accountability Standard</span>
          </div>
        </div>
      </header>

      {/* ─── 2. Quantitative Summary Rollup (Pure Black Ink) ──────────────── */}
      <section className="avoid-break grid grid-cols-2 sm:grid-cols-5 print:grid-cols-[repeat(auto-fit,minmax(1.3in,1fr))] gap-2 text-center text-[10px] text-black">
        <div className="border border-black p-1.5 bg-white">
          <span className="text-[8.5px] font-bold uppercase tracking-wider block">
            Total Projects
          </span>
          <span className="text-sm font-black font-mono">{totalProjects}</span>
        </div>
        <div className="border border-black p-1.5 bg-white">
          <span className="text-[8.5px] font-bold uppercase tracking-wider block">
            Ongoing Projects
          </span>
          <span className="text-sm font-black font-mono">{activeProjects}</span>
        </div>
        <div className="border border-black p-1.5 bg-white">
          <span className="text-[8.5px] font-bold uppercase tracking-wider block">
            Completed Projects
          </span>
          <span className="text-sm font-black font-mono">{completedProjects}</span>
        </div>
        <div className="border border-black p-1.5 bg-white">
          <span className="text-[8.5px] font-bold uppercase tracking-wider block">
            Suspended / On Hold
          </span>
          <span className="text-sm font-black font-mono">{suspendedProjects}</span>
        </div>
        <div className="border border-black p-1.5 bg-white">
          <span className="text-[8.5px] font-bold uppercase tracking-wider block">
            Combined Projects Cost
          </span>
          <span className="text-sm font-black font-mono">
            {canViewCosts ? formatPhp(totalProjectCostSum) : "—"}
          </span>
          <span className="text-[7.5px] font-mono block">
            {totalSuppliesConsumed.toLocaleString()} Sup · {totalMaterialsConsumed.toLocaleString()} Mat
          </span>
        </div>
      </section>

      {/* ─── 3. Standard CHED Custodian Projects Table (Pure Black Ink) ───── */}
      <section className="w-full">
        <table className="w-full border-2 border-black border-collapse text-left text-[9px] text-black bg-white">
          <thead>
              <tr className="bg-white text-black border-b-2 border-black uppercase font-bold text-[8.5px] tracking-wider avoid-orphan-header">
                <th className="py-2 px-1 text-center w-8 border-r border-black">Item No.</th>
                <th className="py-2 px-2 border-r border-black min-w-44">Project Title / Description</th>
                <th className="py-2 px-2 border-r border-black text-center whitespace-nowrap">Status</th>
                <th className="py-2 px-2 border-r border-black whitespace-nowrap">Cost Breakdown by Account</th>
                <th className="py-2 px-2 text-right border-r border-black whitespace-nowrap">Total Project Cost</th>
                <th className="py-2 px-2 border-r border-black whitespace-nowrap">Date Started</th>
                <th className="py-2 px-2 border-r border-black whitespace-nowrap">Target / Actual Completion</th>
                <th className="py-2 px-2 border-r border-black min-w-32">Accountable Person / Office</th>
                <th className="py-2 px-2 min-w-28">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/40 text-black">
              {data.map((row, index) => {
                const statusLabel = formatChedStatus(row.status);
                const suppliesCount = row.suppliesConsumedCount ?? 0;
                const materialsCount = row.materialsConsumedCount ?? 0;
                const accountable = row.department || "Unassigned";
                const budgetCost = row.totalProjectCost != null ? formatPhp(row.totalProjectCost) : "—";
                const completionDate = row.endDate
                  ? formatChedDate(row.endDate)
                  : row.status === "completed"
                  ? "—"
                  : "Ongoing";

                const remarks =
                  row.status === "completed"
                    ? "Completed; 100% physically accomplished"
                    : row.status === "active"
                    ? "Ongoing physical accomplishment"
                    : "Suspended / deferred implementation";

                return (
                  <tr key={row.id}>
                    <td className="py-1.5 px-1 text-center font-mono font-bold border-r border-black">
                      {index + 1}
                    </td>
                    <td className="py-1.5 px-2 border-r border-black font-semibold text-black">
                      <div>{row.projectName}</div>
                      {row.description && (
                        <div className="text-[8px] font-normal">
                          {row.description}
                        </div>
                      )}
                    </td>
                    <td className="py-1.5 px-2 border-r border-black text-center whitespace-nowrap">
                      <span className="font-bold text-[8px] uppercase">
                        {statusLabel}
                      </span>
                    </td>
                    <td className="py-1.5 px-2 border-r border-black text-black font-mono text-[8px]">
                      <div>{suppliesCount.toLocaleString()} Sup · {materialsCount.toLocaleString()} Mat</div>
                      {canViewCosts && (
                        <div className="text-[7.5px] space-y-0.5 mt-0.5">
                          {(row.suppliesValue || row.materialsValue) ? (
                            <div>Sup {formatPhp(row.suppliesValue ?? 0)} · Mat {formatPhp(row.materialsValue ?? 0)}</div>
                          ) : null}
                          {(row.directExpensesValue || row.writeOffsValue || row.adjustmentsValue) ? (
                            <div>
                              Ops {formatPhp(row.directExpensesValue ?? 0)}
                              {row.writeOffsValue ? ` · W/O ${formatPhp(row.writeOffsValue)}` : ""}
                              {row.adjustmentsValue ? ` · Adj ${formatPhp(row.adjustmentsValue)}` : ""}
                            </div>
                          ) : null}
                        </div>
                      )}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono font-semibold border-r border-black whitespace-nowrap">
                      {canViewCosts ? budgetCost : "—"}
                    </td>
                    <td className="py-1.5 px-2 border-r border-black font-mono whitespace-nowrap">
                      {row.startDate ? formatChedDate(row.startDate) : "—"}
                    </td>
                    <td className="py-1.5 px-2 border-r border-black font-mono whitespace-nowrap">
                      {completionDate}
                    </td>
                    <td className="py-1.5 px-2 border-r border-black font-medium">
                      {accountable}
                    </td>
                    <td className="py-1.5 px-2 text-[8px]">
                      {remarks}
                    </td>
                  </tr>
                );
              })}

              {data.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-6 text-center italic text-[10px]">
                    No ongoing or completed projects found matching specified filters.
                  </td>
                </tr>
              )}
            </tbody>

            {/* Grand Total Cost Row */}
            {data.length > 0 && (
              <tfoot>
                <tr className="bg-white font-black border-t-2 border-b-2 border-black text-black text-[9.5px]">
                  <td colSpan={4} className="py-1.5 px-2 text-right uppercase tracking-wider border-r border-black">
                    Grand Total Projects Cost:
                  </td>
                  <td className="py-1.5 px-2 text-right font-mono border-r border-black">
                    {canViewCosts ? formatPhp(totalProjectCostSum) : "—"}
                  </td>
                  <td colSpan={4} className="py-1.5 px-2 text-[8px] font-sans font-normal">
                    {totalSuppliesConsumed.toLocaleString()} supplies &amp; {totalMaterialsConsumed.toLocaleString()} materials across {data.length} project(s).
                    {canViewCosts && (
                      <span className="font-mono ml-1">
                        (Sup: {formatPhp(totalSuppliesValue)} · Mat: {formatPhp(totalMaterialsValue)} · Direct Ops: {formatPhp(totalDirectOpsValue)}
                        {totalWriteOffsValue !== 0 ? ` · Write-Offs: ${formatPhp(totalWriteOffsValue)}` : ""}
                        {totalAdjustmentsValue !== 0 ? ` · Adj: ${formatPhp(totalAdjustmentsValue)}` : ""})
                      </span>
                    )}
                  </td>
                </tr>
              </tfoot>
            )}
        </table>
      </section>

      {/* ─── 4. Formal Quadruple Signature Block (Pure Black Ink) ─────────── */}
      <footer className="avoid-break pt-3 border-t-2 border-black space-y-3 text-black">
        <div className="grid grid-cols-4 gap-4 text-center">
          {/* 1. Prepared by */}
          <div className="space-y-1">
            <div className="text-[9px] font-bold uppercase tracking-wider text-left">
              Prepared by:
            </div>
            <div className="border-b border-black pt-7 mb-1" />
            <div className="text-[10px] font-bold uppercase">
              Property Custodian Staff
            </div>
            <div className="text-[8.5px]">
              Accountable Custodian Officer
            </div>
            <div className="text-[8.5px] font-mono">
              Date: ____________________
            </div>
          </div>

          {/* 2. Reviewed by */}
          <div className="space-y-1">
            <div className="text-[9px] font-bold uppercase tracking-wider text-left">
              Reviewed by:
            </div>
            <div className="border-b border-black pt-7 mb-1" />
            <div className="text-[10px] font-bold uppercase">
              Internal Auditor / Planning
            </div>
            <div className="text-[8.5px]">
              Audit &amp; Inspection Committee
            </div>
            <div className="text-[8.5px] font-mono">
              Date: ____________________
            </div>
          </div>

          {/* 3. Certified Correct by */}
          <div className="space-y-1">
            <div className="text-[9px] font-bold uppercase tracking-wider text-left">
              Certified Correct by:
            </div>
            <div className="border-b border-black pt-7 mb-1" />
            <div className="text-[10px] font-bold uppercase">
              Head Property Custodian
            </div>
            <div className="text-[8.5px]">
              Physical Plant &amp; Custodial Services
            </div>
            <div className="text-[8.5px] font-mono">
              Date: ____________________
            </div>
          </div>

          {/* 4. Approved by */}
          <div className="space-y-1">
            <div className="text-[9px] font-bold uppercase tracking-wider text-left">
              Approved by:
            </div>
            <div className="border-b border-black pt-7 mb-1" />
            <div className="text-[10px] font-bold uppercase">
              VP for Administration / President
            </div>
            <div className="text-[8.5px]">
              College Executive Administration
            </div>
            <div className="text-[8.5px] font-mono">
              Date: ____________________
            </div>
          </div>
        </div>

        <div className="mt-2 pt-1.5 border-t border-black flex items-center justify-between text-[8px] font-mono text-black">
          <div>Cebu Roosevelt Memorial Colleges, Inc. · CRMC-AIMS Custodian Office</div>
          <div>Official CHED Report Form · Pure Black Ink Folio</div>
          <div suppressHydrationWarning>
            Verification: {controlNumber}
          </div>
        </div>
      </footer>
    </div>
  );
}
