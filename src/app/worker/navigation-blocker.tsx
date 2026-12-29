"use client";

import { createContext, useContext, useMemo, useRef, type ReactNode } from "react";

export const UNSAVED_CHANGES_MESSAGE =
  "You have unsaved changes. Are you sure you want to discard them?";

type NavigationBlockerContextValue = {
  setNavigationBlocked: (blocked: boolean) => void;
  confirmNavigation: () => boolean;
};

const NavigationBlockerContext = createContext<NavigationBlockerContextValue | null>(null);

export function NavigationBlockerProvider({ children }: { children: ReactNode }) {
  const blockedRef = useRef(false);
  const value = useMemo<NavigationBlockerContextValue>(
    () => ({
      setNavigationBlocked(blocked) {
        blockedRef.current = blocked;
      },
      confirmNavigation() {
        return !blockedRef.current || window.confirm(UNSAVED_CHANGES_MESSAGE);
      },
    }),
    [],
  );

  return (
    <NavigationBlockerContext.Provider value={value}>
      {children}
    </NavigationBlockerContext.Provider>
  );
}

export function useNavigationBlocker() {
  const context = useContext(NavigationBlockerContext);

  if (!context) {
    throw new Error("useNavigationBlocker must be used within NavigationBlockerProvider");
  }

  return context;
}
