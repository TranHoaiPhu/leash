import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import en from "./locales/en.ts";
import { LOCALES, normalizeLocale, type LocaleCode, type LocaleMeta, type MessageKey, type Messages } from "./types.ts";

export { LOCALES, normalizeLocale, type LocaleCode, type LocaleMeta, type MessageKey, type Messages };

const STORAGE_KEY = "leash-lang";

const LOCALE_LOADERS: Record<Exclude<LocaleCode, "en">, () => Promise<Messages>> = {
  vi: () => import("./locales/vi.ts").then((m) => m.default),
  "zh-CN": () => import("./locales/zh-CN.ts").then((m) => m.default),
  ja: () => import("./locales/ja.ts").then((m) => m.default),
  ko: () => import("./locales/ko.ts").then((m) => m.default),
  es: () => import("./locales/es.ts").then((m) => m.default),
  fr: () => import("./locales/fr.ts").then((m) => m.default),
  de: () => import("./locales/de.ts").then((m) => m.default),
  "pt-BR": () => import("./locales/pt-BR.ts").then((m) => m.default),
  id: () => import("./locales/id.ts").then((m) => m.default),
};

const loadedDictionaries = new Map<LocaleCode, Messages>([["en", en]]);

export function detectInitialLocale(): LocaleCode {
  if (typeof window === "undefined") return "en";
  const fromQuery = normalizeLocale(new URLSearchParams(window.location.search).get("lang"));
  if (fromQuery) return fromQuery;
  try {
    const stored = normalizeLocale(localStorage.getItem(STORAGE_KEY));
    if (stored) return stored;
  } catch {
    // Storage blocked
  }
  const navLangs = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const candidate of navLangs) {
    const match = normalizeLocale(candidate);
    if (match) return match;
  }
  return "en";
}

export type TranslateFn = (key: MessageKey, vars?: Record<string, string | number>) => string;

interface I18nContextValue {
  locale: LocaleCode;
  meta: LocaleMeta;
  setLocale: (next: LocaleCode) => void;
  t: TranslateFn;
  ready: boolean;
}

const I18nContext = createContext<I18nContextValue>({
  locale: "en",
  meta: LOCALES[0],
  setLocale: () => {},
  t: (key) => en[key],
  ready: true,
});

function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<LocaleCode>(detectInitialLocale);
  const [messages, setMessages] = useState<Messages>(() => loadedDictionaries.get(locale) ?? en);
  const [ready, setReady] = useState<boolean>(() => loadedDictionaries.has(locale));

  useEffect(() => {
    document.documentElement.lang = locale;

    const cached = loadedDictionaries.get(locale);
    if (cached) {
      setMessages(cached);
      setReady(true);
      return;
    }

    let cancelled = false;
    setReady(false);
    const loader = LOCALE_LOADERS[locale as Exclude<LocaleCode, "en">];
    loader()
      .then((dict) => {
        loadedDictionaries.set(locale, dict);
        if (!cancelled) {
          setMessages(dict);
          setReady(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMessages(en);
          setReady(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [locale]);

  const setLocale = useCallback((next: LocaleCode) => {
    setLocaleState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Storage blocked
    }
  }, []);

  // Cross-tab language sync
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return;
      const synced = normalizeLocale(e.newValue);
      if (synced) setLocaleState(synced);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const t = useCallback<TranslateFn>(
    (key, vars) => {
      const template = messages[key] ?? en[key];
      return interpolate(template, vars);
    },
    [messages],
  );

  const meta = useMemo(() => LOCALES.find((l) => l.code === locale) ?? LOCALES[0], [locale]);

  const value = useMemo<I18nContextValue>(
    () => ({ locale, meta, setLocale, t, ready }),
    [locale, meta, setLocale, t, ready],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
