import { describe, expect, it } from "vitest";
import {
  classifyProjectExpenseLine,
  formatAccountingPhp,
  summarizeProjectAccounting,
} from "@/lib/project-expense-accounting";
import {
  buildProjectExpenseCsv,
  buildProjectExpensePrintHtml,
} from "@/components/projects/project-expense-print-dialog";
import type { Project, ProjectExpenseLine } from "@/types/projects";

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "prj-1",
    projectCode: "PRJ-2026-0001",
    name: "STEM Lab Renovation",
    description: "Electrical & laboratory buildout",
    status: "active",
    location: "Science Building 2F",
    department: "Facilities & Maintenance",
    startDate: "2026-01-10",
    endDate: "2026-06-30",
    budget: "50000.00",
    notes: null,
    totalSpent: "12350.00",
    budgetRemaining: "37650.00",
    createdByUserId: "u1",
    createdByName: "Engr. Santos",
    createdAt: "2026-01-10T00:00:00Z",
    updatedAt: "2026-01-10T00:00:00Z",
    isMutable: true,
    ...overrides,
  };
}

function makeLine(
  partial: Partial<ProjectExpenseLine> & { id: string }
): ProjectExpenseLine {
  return {
    projectId: "prj-1",
    lineType: "miscellaneous",
    category: "miscellaneous",
    categoryLabel: null,
    description: "Line item",
    amount: "0.00",
    quantity: null,
    unitCost: null,
    consumableId: null,
    assetId: null,
    incurredOn: "2026-02-01",
    notes: null,
    recordedByUserId: "u1",
    recordedByName: "Engr. Santos",
    createdAt: "2026-02-01T00:00:00Z",
    updatedAt: "2026-02-01T00:00:00Z",
    ...partial,
  };
}

describe("project expense accounting classification and exports", () => {
  it("separates inventory supplies, inventory materials, manual materials, named COA categories, write-offs, and adjustments without lumping into miscellaneous", () => {
    const lines: ProjectExpenseLine[] = [
      makeLine({
        id: "l1",
        lineType: "consumable",
        category: "miscellaneous",
        consumableId: "c1",
        consumableClassification: "supply",
        consumableCategory: "Office Supplies",
        description: "Bond Paper Ream",
        quantity: "4.00",
        unitCost: "250.00",
        consumableUnit: "ream",
        amount: "1000.00",
      }),
      makeLine({
        id: "l2",
        lineType: "consumable",
        category: "miscellaneous",
        consumableId: "c2",
        consumableClassification: "material",
        consumableCategory: "Electrical",
        description: "THHN Copper Wire #12",
        quantity: "2.00",
        unitCost: "1500.00",
        consumableUnit: "roll",
        amount: "3000.00",
      }),
      makeLine({
        id: "l3",
        lineType: "material",
        category: "miscellaneous",
        consumableId: null,
        consumableUnit: "bags",
        description: "Portland Cement",
        quantity: "10.00",
        unitCost: "280.00",
        amount: "2800.00",
      }),
      makeLine({
        id: "l4",
        lineType: "miscellaneous",
        category: "labor",
        description: "Master Electrician Subcontract",
        amount: "4500.00",
      }),
      makeLine({
        id: "l5",
        lineType: "miscellaneous",
        category: "travel",
        description: "Site Hauling Fuel",
        amount: "650.00",
      }),
      makeLine({
        id: "l6",
        lineType: "miscellaneous",
        category: "other",
        categoryLabel: "Equipment Rental",
        description: "Scaffolding 7-day lease",
        amount: "1200.00",
      }),
      makeLine({
        id: "l7",
        lineType: "miscellaneous",
        category: "other",
        categoryLabel: "Utilities & Power",
        description: "Temporary meter hookup",
        amount: "400.00",
      }),
      makeLine({
        id: "l8",
        lineType: "asset_writeoff",
        category: "broken_asset",
        assetId: "a1",
        description: "Damaged rotary hammer drill",
        quantity: "1.00",
        unitCost: "300.00",
        amount: "300.00",
      }),
      makeLine({
        id: "l9",
        lineType: "adjustment",
        category: "adjustment",
        description: "Supplier volume rebate credit",
        amount: "-1500.00",
      }),
    ];

    // Confirm individual lines resolve to distinct accounting groups
    expect(classifyProjectExpenseLine(lines[0]).groupKey).toBe("consumable_supplies");
    expect(classifyProjectExpenseLine(lines[1]).groupKey).toBe("operational_materials");
    expect(classifyProjectExpenseLine(lines[2]).groupKey).toBe("direct_materials");
    expect(classifyProjectExpenseLine(lines[3]).groupKey).toBe("direct_labor");
    expect(classifyProjectExpenseLine(lines[4]).groupKey).toBe("travel_transport");
    expect(classifyProjectExpenseLine(lines[5]).groupKey).toBe("custom_account:equipment_rental");
    expect(classifyProjectExpenseLine(lines[6]).groupKey).toBe("custom_account:utilities_power");
    expect(classifyProjectExpenseLine(lines[7]).groupKey).toBe("asset_writeoff");
    expect(classifyProjectExpenseLine(lines[8]).groupKey).toBe("adjustment_credit");

    const summary = summarizeProjectAccounting(lines, "50000.00");
    // 9 distinct categories in Schedule A summary — Equipment Rental and Utilities are NOT merged!
    expect(summary.sections).toHaveLength(9);
    // 6 canonical Accounting Standard Expense Groups in printed sub-ledgers
    expect(summary.accountingGroups).toHaveLength(6);
    const gaGroup = summary.accountingGroups.find(
      (g) => g.standardGroupKey === "coa_operating_ga"
    );
    expect(gaGroup?.standardGroupTitle).toBe(
      "General & Administrative Operating Expenses"
    );
    expect(gaGroup?.categorySubtotals.map((c) => c.category)).toEqual(
      expect.arrayContaining([
        "Equipment Rental",
        "Travel & Transportation",
        "Utilities & Power",
      ])
    );

    const htmlWithGroups = buildProjectExpensePrintHtml({
      project: makeProject(),
      filteredLines: lines,
      periodLabel: "Cumulative / All Dates",
    });
    expect(htmlWithGroups).toContain("General &amp; Administrative Operating Expenses");
    expect(htmlWithGroups).toContain("Equipment Rental");
    expect(htmlWithGroups).toContain("Travel &amp; Transportation");
    expect(htmlWithGroups).toContain("Utilities &amp; Power");
    expect(htmlWithGroups).toContain("Breakdown by Member Category:");
    expect(htmlWithGroups).toContain("Office Supplies");
    expect(htmlWithGroups).toContain("Direct-Purchased Material");
    expect(htmlWithGroups).not.toContain("Item / Particulars Description");
    expect(htmlWithGroups).not.toContain("Scaffolding 7-day lease");
    expect(htmlWithGroups).toMatch(/<table>\s*<thead>\s*<tr class="group-banner-row">/);

    expect(summary.totals.grossCharges).toBe(13850);
    expect(summary.totals.totalCredits).toBe(1500);
    expect(summary.totals.netExpenditure).toBe(12350);
    expect(summary.totals.suppliesTotal).toBe(1000);
    expect(summary.totals.materialsTotal).toBe(5800);
    expect(summary.totals.directLaborTotal).toBe(4500);
    expect(summary.totals.travelTotal).toBe(650);
    expect(summary.totals.otherAccountsTotal).toBe(1600);
    expect(summary.totals.writeOffsTotal).toBe(300);
    expect(summary.totals.adjustmentsNet).toBe(-1500);
    expect(summary.totals.budgetVariance).toBe(37650);
  });

  it("formats credits with accounting parentheses and generates formula-safe CSV and pure-black COA print HTML", () => {
    expect(formatAccountingPhp(1250)).toBe("₱1,250.00");
    expect(formatAccountingPhp(-500, { showCreditTag: true })).toBe("(₱500.00) CR");

    const project = makeProject();
    const lines: ProjectExpenseLine[] = [
      makeLine({
        id: "1",
        lineType: "miscellaneous",
        category: "labor",
        description: "=SUM(A1:A5) Dangerous Payee",
        amount: "2500.00",
      }),
      makeLine({
        id: "2",
        lineType: "adjustment",
        category: "adjustment",
        description: "Returned wire credit",
        amount: "-500.00",
      }),
    ];

    const csv = buildProjectExpenseCsv(project, lines, "Cumulative / All Dates");
    expect(csv).toContain("Standard Group Code");
    expect(csv).toContain("Accounting Expense Group");
    expect(csv).toContain("Row Category");
    expect(csv).toContain("Direct Labor & Contracted Services");
    expect(csv).toContain("Cost Adjustments, Rebates & Credits");
    expect(csv).toContain("'=SUM(A1:A5) Dangerous Payee");
    expect(csv).toContain("TOTAL-NET");
    expect(csv).toContain("APPROVED PROJECT BUDGET");

    const html = buildProjectExpensePrintHtml({
      project,
      filteredLines: lines,
      periodLabel: "Cumulative / All Dates",
    });
    expect(html).toContain("Schedule A · Summary by Detailed Expense Category");
    expect(html).toContain("50211-00");
    expect(html).toContain("50211-LAB");
    expect(html).toContain("(₱500.00) CR");
    expect(html).toContain("Statement of Project Expenditures &amp; Cost Allocation");
    expect(html).not.toContain("[TO BE FILLED]");
  });
});
