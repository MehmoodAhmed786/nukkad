"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  THEME_STORAGE_KEY,
  isThemePreference,
  readStoredTheme,
  writeStoredTheme,
  type ThemePreference,
} from "@/lib/settings/theme";

type CustomerThemeContextValue = {
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
};

const ThemeContext = createContext<CustomerThemeContextValue | null>(null);

// External store for the theme preference.
let currentTheme: ThemePreference = "light";
const themeListeners = new Set<() => void>();

// Seed the store with the persisted preference (client only).
const initialStored = readStoredTheme();
if (initialStored) currentTheme = initialStored;

function subscribeToTheme(listener: () => void) {
  themeListeners.add(listener);
  return () => {
    themeListeners.delete(listener);
  };
}

function getThemeSnapshot(): ThemePreference {
  return currentTheme;
}

function getServerThemeSnapshot(): ThemePreference {
  return "light";
}

function setThemeInStore(theme: ThemePreference) {
  currentTheme = theme;
  themeListeners.forEach((listener) => listener());
}

export function CustomerThemeProvider({
  children,
}: {
  children: ReactNode;
}) {
  const theme = useSyncExternalStore(
    subscribeToTheme,
    getThemeSnapshot,
    getServerThemeSnapshot
  );

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;

    // The customer layout scopes the dark theme to its own wrapper so the
    // landing, admin, and expert areas stay untouched.
    const scope = document.querySelector<HTMLElement>(
      ".customer-theme-scope"
    );
    if (scope) scope.dataset.theme = theme;

    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === THEME_STORAGE_KEY &&
        isThemePreference(event.newValue)
      ) {
        setThemeInStore(event.newValue);
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [theme]);

  const setTheme = useCallback((next: ThemePreference) => {
    if (!isThemePreference(next)) return;
    writeStoredTheme(next);
    setThemeInStore(next);
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useCustomerTheme(): CustomerThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error(
      "useCustomerTheme must be used within a CustomerThemeProvider"
    );
  }
  return context;
}
