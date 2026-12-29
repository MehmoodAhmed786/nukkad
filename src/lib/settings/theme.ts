export type ThemePreference = "light" | "dark";

export const THEME_STORAGE_KEY = "kaamhub-theme";

export function isThemePreference(
  value: unknown
): value is ThemePreference {
  return value === "light" || value === "dark";
}

export function readStoredTheme(): ThemePreference | null {
  if (typeof window === "undefined") return null;

  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isThemePreference(stored)) return stored;
  } catch {
    // Ignore storage access failures (private mode, disabled storage, etc.).
  }

  return null;
}

export function writeStoredTheme(theme: ThemePreference): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage failures.
  }
}

export function getThemeInitScript(): string {
  return `(function(){try{var t=window.localStorage.getItem(${JSON.stringify(
    THEME_STORAGE_KEY
  )});if(t==='dark'){document.documentElement.dataset.theme='dark';}}catch(e){}})();`;
}
