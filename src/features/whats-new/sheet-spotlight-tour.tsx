"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Sparkles,
  ArrowRight,
  ArrowLeft,
  Check,
  X,
  PackageMinus,
  Edit3,
  Trash2,
  Printer,
  CheckCircle2,
  Lightbulb,
  MousePointerClick,
  ListFilter,
  Wrench,
  Plus,
  Search,
  Wallet,
  Receipt,
  Boxes,
  PackagePlus,
  Flag,
  FolderKanban,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { SpotlightTourId } from "./types";

export interface SpotlightStep {
  target:
    | "sheet-footer-bar"
    | "sheet-delete-btn"
    | "sheet-primary-btn"
    | "sheet-maintenance-btn"
    | "sheet-header"
    | "project-sheet-header"
    | "project-sheet-budget"
    | "project-expense-search"
    | "project-expense-actions"
    | "project-sheet-footer";
  badge: string;
  title: string;
  whyChanged: string;
  description: string;
  benefits: string[];
  haloColor: "accent" | "danger" | "success" | "amber";
}

export const PROJECT_SHEET_SPOTLIGHT_STEPS: SpotlightStep[] = [
  {
    target: "project-sheet-header",
    badge: "Step 1 of 5 · Header & Statements",
    title: "Clean Sheet Header, Cost Ledger & Dossier",
    whyChanged:
      "Project reports and exports now live side-by-side at the top right (Progress, Cost Ledger with CSV Export, Dossier Print, and Quick Tour) while staying clearly separated from edit/close actions.",
    description:
      "Launch COA-grouped printable Cost Statements, Milestone Progress Sheets, or the Individual Project Dossier in one click.",
    benefits: [
      "Cost Ledger prints COA-grouped accounts (50203-01 to 50990-00) and exports matching CSV files",
      "Compact table-fixed columns widen Supply / Material Item names so rows stay clean on paper",
      "Launch this interactive Quick Tour anytime from the header Compass button",
    ],
    haloColor: "accent",
  },
  {
    target: "project-sheet-budget",
    badge: "Step 2 of 5 · Budget & COA Breakdown",
    title: "Approved Budget, Net Spend & COA Chips",
    whyChanged:
      "Previously, disparate costs lacked Chart of Accounts rollups on the project sheet. Approved Budget, Net Spent, Remaining Cap, and live COA account pills now give instant financial visibility.",
    description:
      "Monitor utilization percentage, over-budget warnings, and exact GL totals across Supplies, Materials, Direct Labor, and Operating G&A.",
    benefits: [
      "Tracks Approved Budget vs. Net Spent (including Credit adjustments) and Remaining balance",
      "COA chips show real-time totals per accounting group right inside the drawer",
      "Automatically highlights Over Budget projects with warning pills",
    ],
    haloColor: "success",
  },
  {
    target: "project-expense-search",
    badge: "Step 3 of 5 · Instant Expense Search",
    title: "Live Project Expense Search & COA Filter Chips",
    whyChanged:
      "Long-running construction and facility projects can accumulate dozens of material charges and vouchers. You can now search and slice expenses instantaneously without scrolling endlessly.",
    description:
      "Search across item description, stock code, COA group, category badge, notes, logger name, date, or amount with live Filtered Totals.",
    benefits: [
      "Real-time search box with one-click Reset Search & Filters fallback when empty",
      "Combine text queries with COA Account filter chips (All, Materials, Direct Labor, Operating G&A)",
      "Displays live 'Showing X of Y' count and Filtered Total directly above the ledger",
    ],
    haloColor: "accent",
  },
  {
    target: "project-expense-actions",
    badge: "Step 4 of 5 · COA-Clean Entry Flows",
    title: "Separated Inventory, Direct Material & Expense Actions",
    whyChanged:
      "Instead of dumping every charge into a generic miscellaneous bucket, stock issues, non-stock direct materials, and direct operating/labor expenses now capture clean COA categories and explicit pricing.",
    description:
      "Use Inventory Stock for tracked consumables, Direct Material for manual non-stock purchases, and Add Expense for labor, permits, or credits.",
    benefits: [
      "Inventory Stock deducts from purchase lots with automatic unit cost & classification sync",
      "Direct Material enforces explicit unit cost and material units for accurate cost statements",
      "Add Expense offers quick COA preset chips (Direct Labor, Operating G&A, Credit Adjustment)",
    ],
    haloColor: "amber",
  },
  {
    target: "project-sheet-footer",
    badge: "Step 5 of 5 · Docked Sheet Controls",
    title: "Persistent Footer & Project Settings",
    whyChanged:
      "Operational controls stay anchored at the bottom of the drawer with keyboard focus trapping and Esc support, separating safe navigation from project settings changes.",
    description:
      "Close safely or jump straight into Project Settings to revise budgets, schedules, or mutable status.",
    benefits: [
      "Always reachable regardless of how many expenses or assets are scrolled",
      "Accessible focus trapping keeps keyboard & screen-reader focus inside the active dialog",
      "Read-only lock automatically protects Completed / Cancelled projects from accidental edits",
    ],
    haloColor: "accent",
  },
];

export const SHEET_SPOTLIGHT_STEPS: SpotlightStep[] = [
  {
    target: "sheet-footer-bar",
    badge: "Step 1 of 5 · Docked Action Bar",
    title: "Sticky Bottom Action Bar",
    whyChanged:
      "Previously, buttons were placed at the very top of the drawer. When reviewing long specifications, custody logs, or audit timelines, you had to scroll all the way back up to act. Now, primary actions are permanently pinned to the bottom of your screen.",
    description:
      "Operational buttons (Issue, Maintenance, Edit) remain in thumb-reach at all times, regardless of how far you scroll.",
    benefits: [
      "Zero scrolling needed to access primary operations",
      "Full touch-friendly 36px targets with readable text labels",
      "Clean separation between content and actions",
    ],
    haloColor: "accent",
  },
  {
    target: "sheet-delete-btn",
    badge: "Step 2 of 5 · Safety Separation",
    title: "Isolated Destructive Action",
    whyChanged:
      "Previously, Delete was packed directly beside daily utility buttons (Print and Edit) in the header, risking accidental clicks. We anchored Delete far to the bottom-left with a cautious outline style.",
    description:
      "Physical distance between destructive and productive actions prevents costly mis-clicks while issuing or updating assets.",
    benefits: [
      "Anchored to bottom-left away from primary action flow",
      "Subtle warning outline style instead of prominent solid fill",
      "Protected by standard confirmation safeguards",
    ],
    haloColor: "danger",
  },
  {
    target: "sheet-primary-btn",
    badge: "Step 3 of 5 · Context-Aware CTA",
    title: "Adaptive Primary Button",
    whyChanged:
      "Different asset states require different next steps. Instead of forcing you to hunt through multiple icons, the primary button dynamically shows the single most relevant action for this asset.",
    description:
      "The rightmost CTA automatically adapts to current equipment readiness:",
    benefits: [
      "Needs Repair ➔ 'Mark Serviceable' in status orange",
      "Active & In Stock ➔ 'Issue Asset' in emerald green",
      "In Custody / Fixed ➔ 'Flag Maintenance' in amber",
    ],
    haloColor: "success",
  },
  {
    target: "sheet-maintenance-btn",
    badge: "Step 4 of 5 · Custom Conditions",
    title: "+ Add Custom Condition during Maintenance",
    whyChanged:
      "When clicking 'Flag Maintenance', you can now click '+ Add custom condition' to specify real-world defect states like 'Calibration Required', 'Overheating', or 'Sensor Drift' rather than being restricted to generic labels, while preserving official SLA tracking.",
    description:
      "Click '+ Add custom condition' in the maintenance dialog to assign custom defect tags:",
    benefits: [
      "Click '+ Add custom condition' to unlock granular equipment condition tagging",
      "Type any defect note with automatic suggestion chips for 1-click reuse",
      "Automatically maps to baseline repair severity for SLA and inventory tracking",
    ],
    haloColor: "amber",
  },
  {
    target: "sheet-header",
    badge: "Step 5 of 5 · Clean Header",
    title: "De-cluttered Header & Instant Print",
    whyChanged:
      "We eliminated the cramped 5-icon toolbar from the top bar. The header is now focused purely on asset orientation, with a dedicated 1-click Print Dossier utility.",
    description:
      "Clear asset title with status and availability badges, plus 1-click access to the enhanced Portrait PDF dossier with scannable QR verification.",
    benefits: [
      "Uncluttered view of asset identity, tag, and status",
      "1-click access to official portrait equipment dossier",
      "Close drawer anytime with backdrop click, Esc, or footer",
    ],
    haloColor: "accent",
  },
];

export interface SheetSpotlightTourProps {
  isOpen: boolean;
  initialTourId?: SpotlightTourId;
  onClose: () => void;
  onFinish?: () => void;
  onViewCatalog?: () => void;
}

export function SheetSpotlightTour({
  isOpen,
  initialTourId = "projects-sheet",
  onClose,
  onFinish,
  onViewCatalog,
}: SheetSpotlightTourProps) {
  const [activeTourId, setActiveTourId] = useState<SpotlightTourId>(initialTourId);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const [isInSitu, setIsInSitu] = useState(false);
  const prevIsOpenRef = useRef(false);

  const steps =
    activeTourId === "asset-sheet"
      ? SHEET_SPOTLIGHT_STEPS
      : PROJECT_SHEET_SPOTLIGHT_STEPS;
  const step = steps[currentStepIndex] ?? steps[0];
  const isLast = currentStepIndex === steps.length - 1;

  const handleDismiss = useCallback(() => {
    onFinish?.();
    onClose();
  }, [onFinish, onClose]);

  const handleNext = useCallback(() => {
    if (isLast) {
      handleDismiss();
    } else {
      setCurrentStepIndex((prev) => prev + 1);
    }
  }, [isLast, handleDismiss]);

  const handlePrev = useCallback(() => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex((prev) => prev - 1);
    }
  }, [currentStepIndex]);

  const handleSelectStep = useCallback((idx: number) => {
    setCurrentStepIndex(idx);
  }, []);

  const handleSwitchTour = useCallback((tourId: SpotlightTourId) => {
    setActiveTourId(tourId);
    setCurrentStepIndex(0);
  }, []);

  // Reset to step 0 and initialTourId on open transition
  useEffect(() => {
    if (isOpen && !prevIsOpenRef.current) {
      setActiveTourId(initialTourId);
      setCurrentStepIndex(0);
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen, initialTourId]);

  // Measure live target element position (if the matching drawer is mounted)
  const updateTargetRect = useCallback(() => {
    if (!isOpen || !step) return;
    const currentTarget = step.target;

    let element = document.querySelector(`[data-tour-target="${currentTarget}"]`);
    if (
      !element &&
      (currentTarget === "sheet-delete-btn" ||
        currentTarget === "sheet-primary-btn" ||
        currentTarget === "sheet-maintenance-btn")
    ) {
      element = document.querySelector(`[data-tour-target="sheet-footer-bar"]`);
    }
    if (!element && currentTarget === "project-expense-search") {
      element = document.querySelector(`[data-tour-target="project-expense-actions"]`);
    }

    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "nearest" });
      const rect = element.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setTargetRect(rect);
        setIsInSitu(true);
        return;
      }
    }

    setTargetRect(null);
    setIsInSitu(false);
  }, [isOpen, step]);

  useEffect(() => {
    if (!isOpen) return;
    updateTargetRect();
    const handleResizeOrScroll = () => updateTargetRect();
    window.addEventListener("resize", handleResizeOrScroll);
    window.addEventListener("scroll", handleResizeOrScroll, true);
    return () => {
      window.removeEventListener("resize", handleResizeOrScroll);
      window.removeEventListener("scroll", handleResizeOrScroll, true);
    };
  }, [isOpen, updateTargetRect]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (!isOpen) return;
      if (e.key === "Escape") {
        handleDismiss();
      } else if (e.key === "ArrowRight") {
        if (currentStepIndex < steps.length - 1) {
          setCurrentStepIndex((prev) => prev + 1);
        }
      } else if (e.key === "ArrowLeft") {
        if (currentStepIndex > 0) {
          setCurrentStepIndex((prev) => prev - 1);
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, currentStepIndex, steps.length, handleDismiss]);

  if (!isOpen || !step) return null;

  // ─── MODE A: IN-SITU SPOTLIGHT (Matching sheet is visible on screen) ───────
  if (isInSitu && targetRect) {
    const pad = 6;
    const cutout = {
      x: Math.max(0, targetRect.left - pad),
      y: Math.max(0, targetRect.top - pad),
      width: targetRect.width + pad * 2,
      height: targetRect.height + pad * 2,
    };

    const isBottom = targetRect.top > window.innerHeight / 2;
    const clearance = 28;
    const cardBottom = window.innerHeight - targetRect.top + clearance;
    const cardTop = targetRect.bottom + 20;

    const cardWidth = 420;
    const cardLeft = Math.min(
      window.innerWidth - cardWidth - 16,
      Math.max(16, targetRect.right - cardWidth)
    );

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="spotlight-title"
        className="fixed inset-0 z-70 pointer-events-auto select-none print:hidden no-print"
      >
        <svg
          className="fixed inset-0 w-full h-full pointer-events-auto transition-all duration-300"
          style={{ width: "100vw", height: "100vh" }}
          onClick={handleDismiss}
        >
          <defs>
            <mask id="spotlight-mask">
              <rect x="0" y="0" width="100%" height="100%" fill="white" />
              <rect
                x={cutout.x}
                y={cutout.y}
                width={cutout.width}
                height={cutout.height}
                rx="10"
                ry="10"
                fill="black"
              />
            </mask>
          </defs>
          <rect
            x="0"
            y="0"
            width="100%"
            height="100%"
            fill="rgba(0, 0, 0, 0.72)"
            mask="url(#spotlight-mask)"
          />
        </svg>

        <div
          className={cn(
            "fixed rounded-xl pointer-events-none transition-all duration-300 ring-4 animate-pulse",
            step.haloColor === "danger"
              ? "ring-status-outofservice-text bg-status-outofservice-bg/10 shadow-[0_0_24px_rgba(239,68,68,0.5)]"
              : step.haloColor === "success"
                ? "ring-emerald-500 bg-emerald-500/10 shadow-[0_0_24px_rgba(16,185,129,0.5)]"
                : step.haloColor === "amber"
                  ? "ring-amber-400 bg-amber-400/10 shadow-[0_0_24px_rgba(245,158,11,0.5)]"
                  : "ring-accent bg-accent/10 shadow-[0_0_24px_rgba(59,130,246,0.5)]"
          )}
          style={{
            left: `${cutout.x}px`,
            top: `${cutout.y}px`,
            width: `${cutout.width}px`,
            height: `${cutout.height}px`,
          }}
        />

        <div
          className="fixed z-80 w-105 max-w-[calc(100vw-32px)] bg-bg border border-border/80 shadow-2xl rounded-2xl overflow-y-auto p-5 space-y-4 animate-in fade-in-50 zoom-in-95 duration-200 pointer-events-auto"
          style={
            isBottom
              ? {
                  bottom: `${cardBottom}px`,
                  left: `${cardLeft}px`,
                  maxHeight: `calc(${targetRect.top}px - ${clearance + 16}px)`,
                }
              : {
                  top: `${cardTop}px`,
                  left: `${cardLeft}px`,
                  maxHeight: `calc(100vh - ${targetRect.bottom}px - 32px)`,
                }
          }
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-3 border-b border-border/60 pb-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent/15 text-accent shadow-2xs shrink-0">
                <Sparkles className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-accent block truncate">
                  {step.badge}
                </span>
                <h3 id="spotlight-title" className="text-sm font-extrabold text-text leading-tight truncate">
                  {step.title}
                </h3>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {onViewCatalog && (
                <button
                  type="button"
                  onClick={onViewCatalog}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-text-secondary hover:text-text px-2 py-1 rounded-md hover:bg-border/60 transition-colors cursor-pointer"
                >
                  <ListFilter className="h-3 w-3" />
                  <span>What&apos;s New</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Close tour"
                className="p-1 rounded-lg text-text-secondary hover:text-text hover:bg-border transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="p-3.5 rounded-xl border border-accent/25 bg-accent/5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-accent font-bold text-xs uppercase tracking-wide">
              <Lightbulb className="h-3.5 w-3.5 shrink-0" />
              <span>Why We Built This</span>
            </div>
            <p className="text-xs text-text leading-relaxed">{step.whyChanged}</p>
          </div>

          {step.target === "sheet-maintenance-btn" && (
            <div className="p-3 rounded-xl border border-accent/40 bg-accent/10 flex items-center justify-between text-xs animate-in fade-in-50 duration-200">
              <div className="space-y-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-accent block">
                  Maintenance Action
                </span>
                <span className="text-xs font-semibold text-text">In Flag Maintenance dialog:</span>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-accent bg-bg px-3 py-1.5 rounded-lg border border-accent/40 shadow-xs ring-2 ring-accent/20">
                <Plus className="h-3.5 w-3.5" />
                <span>Add custom condition</span>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            {step.benefits.map((benefit, idx) => (
              <div key={idx} className="flex items-start gap-2 text-xs text-text">
                <CheckCircle2 className="h-3.5 w-3.5 text-accent shrink-0 mt-0.5" />
                <span>{benefit}</span>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-border flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              {steps.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSelectStep(idx)}
                  aria-label={`Go to step ${idx + 1}`}
                  className={cn(
                    "h-1.5 rounded-full transition-all cursor-pointer",
                    idx === currentStepIndex
                      ? "w-6 bg-accent"
                      : "w-1.5 bg-border hover:bg-text-secondary/40"
                  )}
                />
              ))}
            </div>

            <div className="flex items-center gap-2">
              {currentStepIndex > 0 && (
                <button
                  type="button"
                  onClick={handlePrev}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-bg hover:bg-bg-subtle text-text transition-colors cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition-opacity cursor-pointer shadow-xs"
              >
                <span>{isLast ? "Got it, finish tour" : "Next highlight"}</span>
                {isLast ? <Check className="h-3.5 w-3.5" /> : <ArrowRight className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ─── MODE B: SPACIOUS SIMULATOR (No matching drawer open on screen) ─────
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="spotlight-title"
      className="fixed inset-0 z-70 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs animate-in fade-in-50 duration-200 print:hidden no-print"
    >
      <div className="absolute inset-0" onClick={handleDismiss} aria-hidden="true" />

      <div className="relative z-10 w-full max-w-xl bg-bg border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
        {/* Modal Top Bar */}
        <div className="px-5 py-3.5 border-b border-border bg-bg-subtle/50 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/15 text-accent shadow-2xs shrink-0">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-accent">
                CRMC-AIMS Quick Tour
              </p>
              <h3 id="spotlight-title" className="text-sm font-bold text-text leading-tight truncate">
                {activeTourId === "projects-sheet"
                  ? "Project Sheet · COA Accounting & Search"
                  : "Asset Sheet · Sticky Action Bar & Conditions"}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onViewCatalog && (
              <button
                type="button"
                onClick={onViewCatalog}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-text-secondary hover:text-text px-2 py-1 rounded-md hover:bg-border/60 transition-colors cursor-pointer"
              >
                <ListFilter className="h-3 w-3" />
                <span>What&apos;s New</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Close"
              className="p-1 rounded-lg text-text-secondary hover:text-text hover:bg-border transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto flex-1">
          {/* Interactive Tour Switcher + Simulator Stage */}
          <div className="p-4 sm:p-5 bg-neutral-900/10 dark:bg-black/30 border-b border-border space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="inline-flex items-center rounded-lg border border-border bg-bg p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => handleSwitchTour("projects-sheet")}
                  className={cn(
                    "px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer",
                    activeTourId === "projects-sheet"
                      ? "bg-accent text-white shadow-2xs"
                      : "text-text-secondary hover:text-text"
                  )}
                >
                  Projects Sheet Tour
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchTour("asset-sheet")}
                  className={cn(
                    "px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer",
                    activeTourId === "asset-sheet"
                      ? "bg-accent text-white shadow-2xs"
                      : "text-text-secondary hover:text-text"
                  )}
                >
                  Asset Sheet Tour
                </button>
              </div>
              <span className="font-bold text-accent text-[10px] uppercase tracking-wide">
                Highlighting: {step.title}
              </span>
            </div>

            {activeTourId === "projects-sheet" ? (
              <div className="rounded-xl border border-border bg-bg shadow-md overflow-hidden text-xs">
                <div className="px-3.5 py-1.5 bg-bg-subtle border-b border-border flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-text-secondary flex items-center gap-1.5">
                    <MousePointerClick className="h-3.5 w-3.5 text-accent" />
                    <span>Simulating Project Detail Drawer</span>
                  </span>
                </div>

                {/* Simulated Header */}
                <div
                  className={cn(
                    "p-3 border-b transition-all duration-300 flex items-center justify-between gap-2",
                    step.target === "project-sheet-header"
                      ? "border-accent bg-accent/10 ring-2 ring-accent/50"
                      : "border-border/60 bg-bg-subtle/40 opacity-80"
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-accent/15 text-accent font-mono font-bold text-[10px]">
                        <FolderKanban className="h-3 w-3" /> PRJ-2026-58D6
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold text-[10px]">
                        In Progress
                      </span>
                    </div>
                    <p className="font-bold text-text text-xs mt-1 truncate">
                      New College Building Renovation
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="px-2 py-1 rounded border border-border bg-card text-[10px] font-semibold inline-flex items-center gap-1">
                      <Flag className="h-3 w-3 text-teal-500" /> Progress
                    </span>
                    <span className="px-2 py-1 rounded border border-border bg-card text-[10px] font-semibold inline-flex items-center gap-1">
                      <Receipt className="h-3 w-3 text-accent" /> Cost Ledger
                    </span>
                    <span className="px-2 py-1 rounded border border-border bg-card text-[10px] font-semibold inline-flex items-center gap-1">
                      <Printer className="h-3 w-3" /> Dossier
                    </span>
                  </div>
                </div>

                {/* Simulated Body */}
                <div className="p-3 space-y-2.5 bg-bg-subtle/20">
                  {/* Budget Tile */}
                  <div
                    className={cn(
                      "p-2.5 rounded-lg border transition-all duration-300 space-y-2 bg-bg",
                      step.target === "project-sheet-budget"
                        ? "border-emerald-500 ring-2 ring-emerald-500/40 bg-emerald-500/5"
                        : "border-border/70 opacity-85"
                    )}
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold text-text-secondary">
                      <span className="inline-flex items-center gap-1">
                        <Wallet className="h-3 w-3 text-accent" /> BUDGET &amp; COA BREAKDOWN
                      </span>
                      <span className="text-emerald-600 dark:text-emerald-400">72% utilized</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-center text-[10px]">
                      <div className="p-1.5 rounded border border-border bg-bg-subtle/40">
                        <div className="text-[8.5px] uppercase text-text-secondary">Approved</div>
                        <div className="font-mono font-bold text-text">₱250,000</div>
                      </div>
                      <div className="p-1.5 rounded border border-border bg-bg-subtle/40">
                        <div className="text-[8.5px] uppercase text-text-secondary">Net Spent</div>
                        <div className="font-mono font-bold text-accent">₱180,790</div>
                      </div>
                      <div className="p-1.5 rounded border border-border bg-bg-subtle/40">
                        <div className="text-[8.5px] uppercase text-text-secondary">Remaining</div>
                        <div className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          ₱69,210
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div
                    className={cn(
                      "p-2 rounded-lg border transition-all duration-300 flex items-center justify-between gap-2 bg-bg",
                      step.target === "project-expense-actions"
                        ? "border-amber-400 ring-2 ring-amber-400/50 bg-amber-500/5"
                        : "border-border/70 opacity-85"
                    )}
                  >
                    <span className="text-[10px] font-bold uppercase text-text-secondary">
                      Expenses &amp; Materials
                    </span>
                    <div className="flex items-center gap-1">
                      <span className="px-2 py-1 rounded border border-border text-[9.5px] font-bold inline-flex items-center gap-1">
                        <Boxes className="h-3 w-3" /> Inventory
                      </span>
                      <span className="px-2 py-1 rounded border border-border text-[9.5px] font-bold inline-flex items-center gap-1">
                        <PackagePlus className="h-3 w-3" /> Direct
                      </span>
                      <span className="px-2 py-1 rounded bg-accent text-white text-[9.5px] font-bold inline-flex items-center gap-1">
                        <Plus className="h-3 w-3" /> Add Expense
                      </span>
                    </div>
                  </div>

                  {/* Search & Filter Row */}
                  <div
                    className={cn(
                      "p-2 rounded-lg border transition-all duration-300 space-y-1.5 bg-bg",
                      step.target === "project-expense-search"
                        ? "border-accent ring-2 ring-accent/50 bg-accent/5"
                        : "border-border/70 opacity-85"
                    )}
                  >
                    <div className="h-6 px-2 rounded border border-border bg-bg-subtle flex items-center justify-between text-[10px]">
                      <span className="inline-flex items-center gap-1.5 text-text-secondary">
                        <Search className="h-3 w-3 text-accent" /> Search items, COA category, notes...
                      </span>
                      <span className="font-mono font-bold text-text">Total: ₱48,682</span>
                    </div>
                    <div className="flex items-center gap-1 text-[9px]">
                      <span className="px-1.5 py-0.5 rounded bg-text text-bg font-bold">All (14)</span>
                      <span className="px-1.5 py-0.5 rounded bg-accent/15 text-accent font-semibold">
                        Materials (11)
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-bg-subtle text-text-secondary">
                        Direct Labor (2)
                      </span>
                    </div>
                  </div>
                </div>

                {/* Simulated Footer */}
                <div
                  className={cn(
                    "px-3.5 py-2.5 border-t flex items-center justify-end gap-2 transition-all duration-300 bg-bg",
                    step.target === "project-sheet-footer"
                      ? "border-accent bg-accent/10 ring-2 ring-accent/50"
                      : "border-border/70 opacity-85"
                  )}
                >
                  <span className="px-3 py-1 rounded-lg border border-border text-[10px] font-bold">
                    Close
                  </span>
                  <span className="px-3 py-1 rounded-lg border border-border text-[10px] font-bold inline-flex items-center gap-1">
                    <Edit3 className="h-3 w-3" /> Edit Project Settings
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-border bg-bg shadow-md overflow-hidden relative">
                <div className="px-3.5 py-1.5 bg-bg-subtle border-b border-border flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-text-secondary flex items-center gap-1.5">
                    <MousePointerClick className="h-3.5 w-3.5 text-accent" />
                    <span>Simulating Asset Detail Drawer</span>
                  </span>
                </div>

                <div
                  className={cn(
                    "p-4 border-b transition-all duration-300 flex items-center justify-between gap-3",
                    step.target === "sheet-header"
                      ? "border-amber-500 bg-amber-500/10 shadow-sm ring-2 ring-amber-400/50"
                      : "border-border/60 bg-bg-subtle/40 opacity-70"
                  )}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-text text-sm truncate">
                        Dell Latitude 5520 Core i7
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-status-active-bg text-white">
                        Active
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">
                        Available
                      </span>
                    </div>
                    <p className="text-xs text-text-secondary font-mono tracking-tight">
                      AST-EM-003 · Computer Equipment
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <div
                      className={cn(
                        "flex items-center justify-center h-8 w-8 rounded-lg border transition-colors",
                        step.target === "sheet-header"
                          ? "border-amber-400 bg-amber-400/20 text-amber-500 ring-2 ring-amber-400/50 font-bold"
                          : "border-border bg-bg text-text-secondary"
                      )}
                      title="Print Dossier (PDF)"
                    >
                      <Printer className="h-4 w-4" />
                    </div>
                  </div>
                </div>

                <div className="p-4 space-y-3 bg-bg-subtle/20 opacity-75">
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2 rounded-lg border border-border/60 bg-bg space-y-0.5">
                      <span className="text-[10px] font-bold uppercase text-text-secondary">Category</span>
                      <p className="font-semibold text-text">IT &amp; AV Equipment</p>
                    </div>
                    <div className="p-2 rounded-lg border border-border/60 bg-bg space-y-0.5">
                      <span className="text-[10px] font-bold uppercase text-text-secondary">Custodian</span>
                      <p className="font-semibold text-text">Main Storage Vault</p>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg border border-dashed border-border/70 bg-bg text-center text-xs text-text-secondary italic">
                    Scroll through specifications, financial TCO, and custody history...
                  </div>
                </div>

                <div
                  className={cn(
                    "p-3.5 border-t transition-all duration-300 flex items-center justify-between gap-3 bg-bg/95",
                    step.target === "sheet-footer-bar"
                      ? "border-accent bg-accent/10 ring-2 ring-accent/50 shadow-md"
                      : "border-border/80"
                  )}
                >
                  <div
                    className={cn(
                      "flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all duration-300",
                      step.target === "sheet-delete-btn"
                        ? "border border-status-outofservice-text bg-status-outofservice-bg/20 text-status-outofservice-text ring-2 ring-status-outofservice-text/50 shadow-md font-bold"
                        : "text-status-outofservice-text/80 hover:bg-status-outofservice-bg/10 border border-transparent"
                    )}
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>Delete</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-border bg-bg text-text text-xs font-semibold shadow-xs">
                      <Edit3 className="h-3.5 w-3.5 text-text-secondary" />
                      <span>Edit</span>
                    </div>

                    <div
                      className={cn(
                        "flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all duration-300",
                        step.target === "sheet-maintenance-btn"
                          ? "border border-amber-400 bg-amber-400/20 text-amber-700 dark:text-amber-300 ring-4 ring-amber-400/40 shadow-lg font-bold animate-pulse"
                          : "border border-amber-400/30 bg-amber-400/10 text-amber-700 dark:text-amber-400"
                      )}
                    >
                      <Wrench className="h-3.5 w-3.5" />
                      <span>Flag Maintenance</span>
                    </div>

                    <div
                      className={cn(
                        "flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white shadow-xs transition-all duration-300",
                        step.target === "sheet-primary-btn"
                          ? "bg-emerald-600 ring-4 ring-emerald-500/40 shadow-lg animate-pulse"
                          : "bg-emerald-600/90"
                      )}
                    >
                      <PackageMinus className="h-4 w-4" />
                      <span>Issue Asset</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Step Explanation & Rationale */}
          <div className="p-5 space-y-3.5">
            <div className="space-y-1">
              <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-accent/10 text-accent">
                {step.badge}
              </span>
              <h4 className="text-base font-extrabold text-text leading-tight">
                {step.title}
              </h4>
            </div>

            <div className="p-3.5 rounded-xl border border-accent/25 bg-accent/5 space-y-1.5">
              <div className="flex items-center gap-1.5 text-accent font-bold text-xs uppercase tracking-wide">
                <Lightbulb className="h-3.5 w-3.5 shrink-0" />
                <span>Why We Built This</span>
              </div>
              <p className="text-xs text-text leading-relaxed">{step.whyChanged}</p>
            </div>

            {step.target === "sheet-maintenance-btn" && (
              <div className="p-3 rounded-xl border border-accent/40 bg-accent/10 flex items-center justify-between text-xs animate-in fade-in-50 duration-200">
                <div className="space-y-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-accent block">
                    Maintenance Action
                  </span>
                  <span className="text-xs font-semibold text-text">In Flag Maintenance dialog:</span>
                </div>
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-accent bg-bg px-3 py-1.5 rounded-lg border border-accent/40 shadow-xs ring-2 ring-accent/20">
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add custom condition</span>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              {step.benefits.map((benefit, idx) => (
                <div key={idx} className="flex items-start gap-2 text-xs text-text">
                  <CheckCircle2 className="h-3.5 w-3.5 text-accent shrink-0 mt-0.5" />
                  <span>{benefit}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Modal Navigation Footer */}
        <div className="px-5 py-3.5 border-t border-border bg-bg-subtle/50 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1.5">
            {steps.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSelectStep(idx)}
                aria-label={`Go to step ${idx + 1}`}
                className={cn(
                  "h-1.5 rounded-full transition-all cursor-pointer",
                  idx === currentStepIndex
                    ? "w-6 bg-accent"
                    : "w-1.5 bg-border hover:bg-text-secondary/40"
                )}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {currentStepIndex > 0 && (
              <button
                type="button"
                onClick={handlePrev}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-border bg-bg hover:bg-bg-subtle text-text transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition-opacity cursor-pointer shadow-xs"
            >
              <span>{isLast ? "Got it, finish tour" : "Next highlight"}</span>
              {isLast ? <Check className="h-3.5 w-3.5" /> : <ArrowRight className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
