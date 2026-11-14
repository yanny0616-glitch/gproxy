/** `cute` is a light palette of its own; `system` follows the OS between light and dark. */
export type Theme = "cute" | "light" | "dark" | "system"
/** The colour mode a theme renders in, which is what light/dark-only consumers ask for. */
export type ResolvedTheme = "light" | "dark"

export const THEME_STORAGE_KEY = "gproxy-console-theme"
/** What a browser with no stored choice gets. */
export const DEFAULT_THEME: Theme = "cute"
const themes = new Set<Theme>(["cute", "light", "dark", "system"])

export function resolveTheme(theme: Theme, systemDark: boolean): ResolvedTheme {
  if (theme === "system") return systemDark ? "dark" : "light"
  return theme === "dark" ? "dark" : "light"
}

export function storedTheme(storage: Pick<Storage, "getItem"> | null): Theme {
  try {
    const value = storage?.getItem(THEME_STORAGE_KEY)
    return value && themes.has(value as Theme) ? (value as Theme) : DEFAULT_THEME
  } catch {
    return DEFAULT_THEME
  }
}

export function systemPrefersDark() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches
}

export function applyTheme(theme: Theme, systemDark = systemPrefersDark()) {
  const root = document.documentElement.classList
  root.toggle("dark", resolveTheme(theme, systemDark) === "dark")
  root.toggle("cute", theme === "cute")
}

export function applyInitialTheme() {
  if (typeof window !== "undefined") applyTheme(storedTheme(window.localStorage))
}
