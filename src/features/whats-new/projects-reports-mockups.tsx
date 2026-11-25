"use client";

import {
  BarChart3,
  Compass,
  Download,
  FileSpreadsheet,
  FolderKanban,
  Printer,
  Receipt,
  Search,
  Wallet,
} from "lucide-react";

export type ProjectsReportsMockupType =
  | "projects-coa-groups-ui"
  | "projects-print-compact-ui"
  | "projects-expense-search-ui"
  | "projects-budget-kpi-ui"
  | "reports-priority-charts-ui"
  | "disbursements-pagination-ui";

export function ProjectsReportsMockup({
  type,
}: {
  type: ProjectsReportsMockupType;
}) {
  if (type === "projects-coa-groups-ui") {
    return (
      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden select-none text-[10px]">
        <div className="px-3 py-2 bg-bg-subtle border-b border-border flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-semibold text-text">
            <Receipt className="h-3 w-3 text-accent" />
            <span>COA Project Expense Accounts</span>
          </div>
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold text-[9px]">
            <Download className="h-2.5 w-2.5" /> COA CSV Export
          </span>
        </div>

        <div className="p-3 space-y-1.5 bg-bg/60">
          {[
            {
              code: "50203-01",
              label: "Office & Custodial Supplies",
              cat: "Supplies Issued",
              amt: "₱4,250.00",
              tone: "bg-teal-500/15 text-teal-700 dark:text-teal-300",
            },
            {
              code: "50203-02",
              label: "Construction & Project Materials",
              cat: "Direct Purchase / Stock",
              amt: "₱141,240.00",
              tone: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
            },
            {
              code: "50213-01",
              label: "Direct Labor & Contracted Services",
              cat: "Labor & Subcontract",
              amt: "₱28,500.00",
              tone: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
            },
            {
              code: "50299-01",
              label: "General & Admin Operating Expenses",
              cat: "Permits · Hauling",
              amt: "₱6,800.00",
              tone: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
            },
          ].map((row) => (
            <div
              key={row.code}
              className="rounded-lg border border-border bg-bg px-2.5 py-1.5 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-bg-subtle border border-border text-text-secondary shrink-0">
                  {row.code}
                </span>
                <div className="min-w-0">
                  <p className="font-bold text-text truncate">{row.label}</p>
                  <p className="text-[9px] text-text-secondary truncate">{row.cat}</p>
                </div>
              </div>
              <span className={`px-1.5 py-0.5 rounded font-mono font-bold shrink-0 ${row.tone}`}>
                {row.amt}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (type === "projects-print-compact-ui") {
    return (
      <div className="rounded-xl border border-border bg-bg shadow-inner p-3 text-[9px] select-none">
        <div className="rounded-lg border border-black bg-white text-black overflow-hidden">
          <div className="px-2.5 py-1.5 bg-neutral-100 border-b border-black flex items-center justify-between font-bold">
            <span>3B. OPERATIONAL &amp; PROJECT MATERIALS</span>
            <span className="font-mono">50203-02 · ₱141,240.00</span>
          </div>
          <div className="grid grid-cols-12 border-b border-black bg-neutral-50 font-bold text-[8px] uppercase">
            <div className="col-span-2 px-1.5 py-1 border-r border-black/30">Date</div>
            <div className="col-span-5 px-1.5 py-1 border-r border-black/30">
              Supply / Material Item (47%)
            </div>
            <div className="col-span-3 px-1.5 py-1 border-r border-black/30">Category</div>
            <div className="col-span-2 px-1.5 py-1 text-right">Amount</div>
          </div>
          <div className="grid grid-cols-12 border-b border-black/30 text-[8.5px]">
            <div className="col-span-2 px-1.5 py-1 border-r border-black/20 font-mono">2026-11-14</div>
            <div className="col-span-5 px-1.5 py-1 border-r border-black/20">
              <span className="font-bold">Island Prima Latex White</span>{" "}
              <span className="text-black/65">[Direct Purchase]</span>
            </div>
            <div className="col-span-3 px-1.5 py-1 border-r border-black/20">
              <span className="inline-block border border-black/60 px-1 py-0.2 text-[7px] font-bold uppercase">
                Construction Materials
              </span>
            </div>
            <div className="col-span-2 px-1.5 py-1 text-right font-mono font-bold">₱43,936.00</div>
          </div>
          <div className="px-2.5 py-1 bg-neutral-100/70 flex items-center justify-between font-bold text-[8px]">
            <span>GROUP SUBTOTAL (NO ORPHANED HEADERS · COMPACT ROWS)</span>
            <span className="font-mono border-b-2 border-double border-black">₱141,240.00</span>
          </div>
        </div>
      </div>
    );
  }

  if (type === "projects-expense-search-ui") {
    return (
      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden select-none text-[10px]">
        <div className="p-3 space-y-2 bg-bg/60">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-accent" />
            <div className="h-7 pl-7 pr-3 rounded-lg border border-accent bg-bg flex items-center justify-between text-text font-medium">
              <span>Latex</span>
              <span className="text-[9px] font-mono text-accent font-bold">Filtered: ₱48,682.00</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <span className="px-2 py-0.5 rounded bg-bg-subtle border border-border text-[9px] text-text-secondary">
              All (14)
            </span>
            <span className="px-2 py-0.5 rounded bg-accent/15 border border-accent text-[9px] font-bold text-accent">
              Materials (11)
            </span>
            <span className="px-2 py-0.5 rounded bg-bg-subtle border border-border text-[9px] text-text-secondary">
              Direct Labor (2)
            </span>
            <span className="px-2 py-0.5 rounded bg-bg-subtle border border-border text-[9px] text-text-secondary">
              Operating G&amp;A (1)
            </span>
          </div>

          <div className="rounded-lg border border-border bg-bg p-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-bold text-text truncate">Lampblack Latex · Direct Material</p>
              <p className="text-[9px] text-text-secondary">
                Showing 2 of 14 line(s) · Matches item, COA group, notes, or date
              </p>
            </div>
            <span className="font-mono font-bold text-text shrink-0">₱195.00</span>
          </div>
        </div>
      </div>
    );
  }

  if (type === "projects-budget-kpi-ui") {
    return (
      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden select-none text-[10px]">
        <div className="px-3 py-2 bg-bg-subtle border-b border-border flex items-center justify-between">
          <span className="font-semibold text-text inline-flex items-center gap-1.5">
            <FolderKanban className="h-3 w-3 text-accent" />
            <span>PRJ-2026-58D6 · New College Building</span>
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-accent/15 text-accent font-bold text-[9px]">
            <Compass className="h-2.5 w-2.5" /> Quick Tour Ready
          </span>
        </div>

        <div className="p-3 space-y-2 bg-bg/60">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg border border-border bg-bg p-2">
              <p className="text-[8px] font-bold uppercase text-text-secondary">Approved Budget</p>
              <p className="font-mono font-bold text-text mt-0.5">₱250,000.00</p>
            </div>
            <div className="rounded-lg border border-border bg-bg p-2">
              <p className="text-[8px] font-bold uppercase text-text-secondary">Net Spent</p>
              <p className="font-mono font-bold text-accent mt-0.5">₱180,790.00</p>
            </div>
            <div className="rounded-lg border border-border bg-bg p-2">
              <p className="text-[8px] font-bold uppercase text-text-secondary">Remaining</p>
              <p className="font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                ₱69,210.00
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-border/70 bg-bg-subtle/60 px-2.5 py-1.5 flex items-center justify-between text-[9px] text-text-secondary">
            <span>4-Card KPI Summary Strip &amp; Accessible Modal Navigation</span>
            <span className="font-bold text-emerald-600 dark:text-emerald-400">72% utilized</span>
          </div>
        </div>
      </div>
    );
  }

  if (type === "reports-priority-charts-ui") {
    return (
      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden select-none text-[10px]">
        <div className="px-3 py-2 bg-bg-subtle border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-semibold text-text">
            <BarChart3 className="h-3 w-3 text-accent" />
            <span>Operational Priority Hub &amp; Interactive Charts</span>
          </div>
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-bg border border-border text-[9px] font-semibold text-text-secondary">
            <Printer className="h-2.5 w-2.5" /> Letter / Legal
          </span>
        </div>

        <div className="p-3 grid grid-cols-2 gap-2.5 bg-bg/60">
          <div className="rounded-lg border border-border bg-bg p-2 space-y-1.5">
            <p className="text-[9px] font-bold text-text">Category Valuation Trend</p>
            <div className="h-12 flex items-end gap-1.5 pt-1">
              <div className="flex-1 bg-accent/80 rounded-t h-10" />
              <div className="flex-1 bg-teal-500/80 rounded-t h-7" />
              <div className="flex-1 bg-amber-500/80 rounded-t h-9" />
              <div className="flex-1 bg-sky-500/80 rounded-t h-5" />
            </div>
            <p className="text-[8.5px] text-text-secondary">Interactive tooltips &amp; cross-links</p>
          </div>
          <div className="rounded-lg border border-border bg-bg p-2 space-y-1.5">
            <p className="text-[9px] font-bold text-text">Custody &amp; General Services</p>
            <div className="space-y-1 text-[8.5px]">
              <div className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 font-bold">
                Borrowed Custody Badge
              </div>
              <div className="px-1.5 py-0.5 rounded bg-bg-subtle border border-border text-text font-medium">
                Home Department Preserved
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden select-none text-[10px]">
      <div className="px-3 py-2 bg-bg-subtle border-b border-border flex items-center justify-between">
        <div className="flex items-center gap-1.5 font-semibold text-text">
          <FileSpreadsheet className="h-3 w-3 text-accent" />
          <span>Vouchers &amp; Petty Cash Pagination</span>
        </div>
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-accent/15 text-accent font-bold text-[9px]">
          <Wallet className="h-2.5 w-2.5" /> URL Filters
        </span>
      </div>

      <div className="p-3 space-y-2 bg-bg/60">
        <div className="rounded-lg border border-border bg-bg p-2 flex items-center justify-between">
          <div>
            <p className="font-bold text-text">DV-2026-0118 · Facility Supplies</p>
            <p className="text-[9px] text-text-secondary">Server-paginated ledger · Fast load</p>
          </div>
          <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold text-[9px]">
            Released
          </span>
        </div>
        <div className="flex items-center justify-between text-[9px] text-text-secondary px-1">
          <span>Showing 1–20 of 142 disbursements</span>
          <span className="font-mono font-bold text-text">Page 1 / 8</span>
        </div>
      </div>
    </div>
  );
}
