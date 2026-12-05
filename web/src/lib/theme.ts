import { useCallback, useEffect, useState } from "react";

export type ResolvedTheme =
  | "midnight"
  | "daylight"
  | "ocean"
  | "aurora"
  | "sunset"
  | "paper"
  | "high-contrast";

export type ThemePreference = "system" | ResolvedTheme;
export type ColorScheme = "dark" | "light";

export interface ThemeDefinition {
  id: ResolvedTheme;
  scheme: ColorScheme;
  themeColor: string;
  swatches: readonly [string, string, string]; // [bg, surface, accent]
}

export const THEMES: readonly ThemeDefinition[] = [
  { id: "midnight", scheme: "dark", themeColor: "#0a0a0c", swatches: ["#0a0a0c", "#181a20", "#22c58b"] },
  { id: "daylight", scheme: "light", themeColor: "#fafafa", swatches: ["#fafafa", "#ffffff", "#0b754f"] },
  { id: "ocean", scheme: "dark", themeColor: "#070d17", swatches: ["#070d17", "#122036", "#38bdf8"] },
  { id: "aurora", scheme: "dark", themeColor: "#0b0a14", swatches: ["#0b0a14", "#18152b", "#a78bfa"] },
  { id: "sunset", scheme: "dark", themeColor: "#120d0a", swatches: ["#120d0a", "#211812", "#f58a38"] },
  { id: "paper", scheme: "light", themeColor: "#f7f4ee", swatches: ["#f7f4ee", "#fffdfa", "#1d4ed8"] },
  { id: "high-contrast", scheme: "dark", themeColor: "#000000", swatches: ["#000000", "#141414", "#ffe600"] },
] as const;

const THEME_MAP = new Map<ResolvedTheme, ThemeDefinition>(THEMES.map((t) => [t.id, t]));
const STORAGE_KEY = "leash-theme";

export function normalizeThemePreference(raw: string | null | undefined): ThemePreference | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (v === "system") return "system";
  if (v === "dark" || v === "midnight") return "midnight";
  if (v === "light" || v === "daylight") return "daylight";
  if (v === "ocean" || v === "aurora" || v === "sunset" || v === "paper") return v;
  if (v === "high-contrast" || v === "highcontrast" || v === "hc") return "high-contrast";
  return null;
}

export function getSystemResolvedTheme(): ResolvedTheme {
  if (typeof window === "undefined" || !window.matchMedia) return "midnight";
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "daylight" : "midnight";
}

export function resolveTheme(pref: ThemePreference): ResolvedTheme {
  return pref === "system" ? getSystemResolvedTheme() : pref;
}

export function getThemeDefinition(theme: ResolvedTheme): ThemeDefinition {
  return THEME_MAP.get(theme) ?? THEMES[0];
}

function readInitialPreference(): ThemePreference {
  if (typeof window === "undefined") return "system";
  const fromQuery = normalizeThemePreference(new URLSearchParams(window.location.search).get("theme"));
  if (fromQuery) return fromQuery;
  try {
    const stored = normalizeThemePreference(localStorage.getItem(STORAGE_KEY));
    if (stored) return stored;
  } catch {
    // Storage blocked
  }
  return "system";
}

function applyThemeToDocument(pref: ThemePreference, animate: boolean) {
  if (typeof document === "undefined") return;
  const resolved = resolveTheme(pref);
  const def = getThemeDefinition(resolved);
  const root = document.documentElement;

  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  if (animate && !prefersReduced) {
    root.dataset.themeTransition = "true";
    window.setTimeout(() => {
      delete root.dataset.themeTransition;
    }, 220);
  }

  root.dataset.theme = resolved;
  root.dataset.themePref = pref;
  root.dataset.scheme = def.scheme;
  root.classList.toggle("dark", def.scheme === "dark");

  const csMeta = document.querySelector('meta[name="color-scheme"]');
  if (csMeta) {
    csMeta.setAttribute("content", pref === "system" ? "dark light" : def.scheme);
  }
  const tcMeta = document.querySelector('meta[name="theme-color"]');
  if (tcMeta) {
    tcMeta.setAttribute("content", def.themeColor);
  }
}

export function useTheme() {
  const [preference, setPreferenceState] = useState<ThemePreference>(readInitialPreference);
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(getSystemResolvedTheme);

  const resolved: ResolvedTheme = preference === "system" ? systemTheme : preference;
  const definition = getThemeDefinition(resolved);

  useEffect(() => {
    applyThemeToDocument(preference, false);
  }, [preference, systemTheme]);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    applyThemeToDocument(next, true);
    try {
      if (next === "system") {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, next);
      }
    } catch {
      // Storage blocked; theme still applies for current session.
    }
  }, []);

  // Follow OS color-scheme changes live when preference is "system"
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? "daylight" : "midnight");
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Cross-tab synchronization
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return;
      const synced = normalizeThemePreference(e.newValue) ?? "system";
      setPreferenceState(synced);
      applyThemeToDocument(synced, false);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return {
    preference,
    resolved,
    scheme: definition.scheme,
    definition,
    setPreference,
  };
}
