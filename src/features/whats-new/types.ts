import type { ReactNode } from "react";

export type WhatsNewCategory =
  | "Projects"
  | "Requests"
  | "Assets"
  | "Maintenance"
  | "Reports"
  | "Disbursements"
  | "General";

export type SpotlightTourId = "projects-sheet" | "asset-sheet";

export interface WhatsNewStep {
  badge: string;
  title: string;
  subtitle: string;
  description: string;
  highlights: string[];
  mockupType?:
    | "projects-coa-groups-ui"
    | "projects-print-compact-ui"
    | "projects-expense-search-ui"
    | "projects-budget-kpi-ui"
    | "reports-priority-charts-ui"
    | "disbursements-pagination-ui"
    | "sheet-buttons"
    | "custom-condition"
    | "dossier-print"
    | "supplies-materials-ui"
    | "cart-wizard-ui"
    | "pending-edit-ui"
    | "issued-history-ui"
    | "generic";
  mockupHighlight?: "footer-primary" | "footer-destructive" | "footer-contextual" | "header";
  customIllustration?: ReactNode;
}

export interface WhatsNewFeature {
  id: string;
  version: string;
  releaseDate: string;
  title: string;
  tagline: string;
  category: WhatsNewCategory;
  badge?: string;
  isNew?: boolean;
  tourId?: SpotlightTourId;
  steps: WhatsNewStep[];
}

export interface WhatsNewContextValue {
  isOpen: boolean;
  isQuickTourOpen: boolean;
  activeTourId: SpotlightTourId;
  activeFeature: WhatsNewFeature | null;
  activeFeatureId: string | null;
  allFeatures: WhatsNewFeature[];
  unseenCount: number;
  hasUnseenNew: boolean;
  openWhatsNew: (featureId?: string) => void;
  closeWhatsNew: () => void;
  openQuickTour: (tourId?: SpotlightTourId) => void;
  closeQuickTour: () => void;
  isFeatureSeen: (featureId: string) => boolean;
  markAsSeen: (featureId: string) => void;
  markAllAsSeen: () => void;
}
