"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import type { SpotlightTourId, WhatsNewContextValue } from "./types";
import { WHATS_NEW_REGISTRY, getFeatureById } from "./registry";
import {
  isFeatureSeen,
  markFeatureSeen,
  markAllFeaturesSeen,
  getUnseenNewFeaturesCount,
  hasUnseenNewFeatures,
  WHATS_NEW_UPDATE_EVENT,
} from "./storage";
import { WhatsNewDialog } from "./whats-new-dialog";
import { SheetSpotlightTour } from "./sheet-spotlight-tour";

const WhatsNewContext = createContext<WhatsNewContextValue | null>(null);

export function WhatsNewProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isQuickTourOpen, setIsQuickTourOpen] = useState(false);
  const [activeTourId, setActiveTourId] = useState<SpotlightTourId>("projects-sheet");
  const [activeFeatureId, setActiveFeatureId] = useState<string | null>(null);
  const [unseenCount, setUnseenCount] = useState(0);
  const [hasUnseenNew, setHasUnseenNew] = useState(false);

  // Sync unseen count on client mount and when updates occur
  const refreshUnseenCount = useCallback(() => {
    setUnseenCount(getUnseenNewFeaturesCount());
    setHasUnseenNew(hasUnseenNewFeatures());
  }, []);

  useEffect(() => {
    refreshUnseenCount();

    function handleUpdate() {
      refreshUnseenCount();
    }

    if (typeof window !== "undefined") {
      window.addEventListener("storage", handleUpdate);
      window.addEventListener(WHATS_NEW_UPDATE_EVENT, handleUpdate);
      return () => {
        window.removeEventListener("storage", handleUpdate);
        window.removeEventListener(WHATS_NEW_UPDATE_EVENT, handleUpdate);
      };
    }
  }, [refreshUnseenCount]);

  const openWhatsNew = useCallback(
    (featureId?: string) => {
      setIsQuickTourOpen(false);
      setActiveFeatureId(featureId || null);
      setIsOpen(true);
    },
    []
  );

  const closeWhatsNew = useCallback(() => {
    setIsOpen(false);
    refreshUnseenCount();
  }, [refreshUnseenCount]);

  const openQuickTour = useCallback((tourId: SpotlightTourId = "projects-sheet") => {
    setIsOpen(false);
    setActiveTourId(tourId);
    setIsQuickTourOpen(true);
  }, []);

  const closeQuickTour = useCallback(() => {
    setIsQuickTourOpen(false);
    refreshUnseenCount();
  }, [refreshUnseenCount]);

  const handleMarkSeen = useCallback(
    (featureId: string) => {
      markFeatureSeen(featureId);
      refreshUnseenCount();
    },
    [refreshUnseenCount]
  );

  const handleMarkAllSeen = useCallback(() => {
    markAllFeaturesSeen();
    refreshUnseenCount();
  }, [refreshUnseenCount]);

  const activeFeature = activeFeatureId
    ? getFeatureById(activeFeatureId) ?? null
    : null;

  const value: WhatsNewContextValue = {
    isOpen,
    isQuickTourOpen,
    activeTourId,
    activeFeature,
    activeFeatureId,
    allFeatures: WHATS_NEW_REGISTRY,
    unseenCount,
    hasUnseenNew,
    openWhatsNew,
    closeWhatsNew,
    openQuickTour,
    closeQuickTour,
    isFeatureSeen,
    markAsSeen: handleMarkSeen,
    markAllAsSeen: handleMarkAllSeen,
  };

  return (
    <WhatsNewContext.Provider value={value}>
      {children}
      <WhatsNewDialog
        isOpen={isOpen}
        onClose={closeWhatsNew}
        initialFeatureId={activeFeatureId}
        features={WHATS_NEW_REGISTRY}
        onMarkSeen={handleMarkSeen}
        onLaunchQuickTour={openQuickTour}
      />
      <SheetSpotlightTour
        isOpen={isQuickTourOpen}
        initialTourId={activeTourId}
        onClose={closeQuickTour}
        onFinish={() =>
          handleMarkSeen(
            activeTourId === "projects-sheet"
              ? "projects-accounting-audit-v1-4"
              : "asset-sheet-button-layout"
          )
        }
        onViewCatalog={() => {
          closeQuickTour();
          openWhatsNew();
        }}
      />
    </WhatsNewContext.Provider>
  );
}

export function useWhatsNew(): WhatsNewContextValue {
  const context = useContext(WhatsNewContext);
  if (!context) {
    throw new Error("useWhatsNew must be used within a WhatsNewProvider");
  }
  return context;
}
