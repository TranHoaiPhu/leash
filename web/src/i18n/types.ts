import type en from "./locales/en.ts";

export type LocaleCode =
  | "en"
  | "vi"
  | "zh-CN"
  | "ja"
  | "ko"
  | "es"
  | "fr"
  | "de"
  | "pt-BR"
  | "id";

export type MessageKey = keyof typeof en;
export type Messages = { readonly [K in MessageKey]: string };

export interface LocaleMeta {
  code: LocaleCode;
  shortCode: string;
  nativeName: string;
}

export const LOCALES: readonly LocaleMeta[] = [
  { code: "en", shortCode: "EN", nativeName: "English" },
  { code: "vi", shortCode: "VI", nativeName: "Tiếng Việt" },
  { code: "zh-CN", shortCode: "中文", nativeName: "简体中文" },
  { code: "ja", shortCode: "JA", nativeName: "日本語" },
  { code: "ko", shortCode: "KO", nativeName: "한국어" },
  { code: "es", shortCode: "ES", nativeName: "Español" },
  { code: "fr", shortCode: "FR", nativeName: "Français" },
  { code: "de", shortCode: "DE", nativeName: "Deutsch" },
  { code: "pt-BR", shortCode: "PT", nativeName: "Português" },
  { code: "id", shortCode: "ID", nativeName: "Bahasa Indonesia" },
] as const;

export function normalizeLocale(raw: string | null | undefined): LocaleCode | null {
  if (!raw) return null;
  const s = raw.trim().toLowerCase().replace(/_/g, "-");
  if (s.startsWith("vi")) return "vi";
  if (s.startsWith("zh")) return "zh-CN";
  if (s.startsWith("ja")) return "ja";
  if (s.startsWith("ko")) return "ko";
  if (s.startsWith("es")) return "es";
  if (s.startsWith("fr")) return "fr";
  if (s.startsWith("de")) return "de";
  if (s.startsWith("pt")) return "pt-BR";
  if (s.startsWith("id") || s === "in") return "id";
  if (s.startsWith("en")) return "en";
  return null;
}
