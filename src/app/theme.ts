export const THEME_STORAGE_KEY = "kaamhub-theme";

export type AppTheme = "light" | "dark";

export const THEME_INIT_SCRIPT = `(function(){try{var theme=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});document.documentElement.setAttribute("data-theme",theme==="dark"?"dark":"light");}catch(error){document.documentElement.setAttribute("data-theme","light");}})();`;
