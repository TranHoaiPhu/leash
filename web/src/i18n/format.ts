import type { LocaleCode } from "./types.ts";

function bigintToDecimalString(value: bigint, decimals = 6): string {
  const neg = value < 0n;
  const abs = neg ? -value : value;
  const base = 10n ** BigInt(decimals);
  const whole = abs / base;
  const frac = (abs % base).toString().padStart(decimals, "0");
  return `${neg ? "-" : ""}${whole.toString()}.${frac}`;
}

const numberFormatterCache = new Map<string, Intl.NumberFormat>();
const dateFormatterCache = new Map<string, Intl.DateTimeFormat>();
const relFormatterCache = new Map<string, Intl.RelativeTimeFormat>();

function getNumberFormatter(locale: LocaleCode, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let fmt = numberFormatterCache.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat(locale, options);
    numberFormatterCache.set(key, fmt);
  }
  return fmt;
}

function getDateFormatter(locale: LocaleCode, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let fmt = dateFormatterCache.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(locale, options);
    dateFormatterCache.set(key, fmt);
  }
  return fmt;
}

function getRelativeFormatter(locale: LocaleCode, style: Intl.RelativeTimeFormatStyle = "short"): Intl.RelativeTimeFormat {
  const key = `${locale}|${style}`;
  let fmt = relFormatterCache.get(key);
  if (!fmt) {
    fmt = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style });
    relFormatterCache.set(key, fmt);
  }
  return fmt;
}

/** Formats 6-decimal tUSD8 bigint using active locale with at least 2 decimal places. */
export function formatTokenAmount(value: bigint, locale: LocaleCode, minFraction = 2, maxFraction = 6): string {
  const raw = bigintToDecimalString(value, 6);
  const num = Number(raw);
  if (!Number.isFinite(num)) return raw;
  const frac = (raw.split(".")[1] ?? "").replace(/0+$/, "");
  const decimals = Math.min(maxFraction, Math.max(minFraction, frac.length));
  return getNumberFormatter(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
}

/** Formats compact dollar figures ($1.50, $0, $4) with active locale. */
export function formatUsd(amount: number, locale: LocaleCode, fractionDigits?: number): string {
  const minD = fractionDigits ?? (Number.isInteger(amount) ? 0 : 2);
  const maxD = fractionDigits ?? 2;
  return getNumberFormatter(locale, {
    style: "currency",
    currency: "USD",
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: minD,
    maximumFractionDigits: maxD,
  }).format(amount);
}

export function formatInteger(value: number | bigint, locale: LocaleCode): string {
  return getNumberFormatter(locale, { maximumFractionDigits: 0 }).format(Number(value));
}

export function formatPercent(pct: number, locale: LocaleCode): string {
  return getNumberFormatter(locale, { style: "percent", maximumFractionDigits: 0 }).format(pct / 100);
}

export function formatDateUtc(sec: bigint | number, locale: LocaleCode): string {
  return getDateFormatter(locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Number(sec) * 1000));
}

/** Formats expiry countdown using Intl.RelativeTimeFormat. */
export function formatExpiryCountdown(sec: bigint, locale: LocaleCode, expiredLabel: string): string {
  const diffSec = Number(sec) - Math.floor(Date.now() / 1000);
  if (diffSec <= 0) return expiredLabel;
  const rtf = getRelativeFormatter(locale);
  const days = Math.ceil(diffSec / 86_400);
  if (days >= 1) return rtf.format(days, "day");
  const hours = Math.max(1, Math.ceil(diffSec / 3600));
  return rtf.format(hours, "hour");
}

/** Formats relative hour offsets (e.g. -24h, -12h) using active locale. */
export function formatRelativeHours(hoursOffset: number, locale: LocaleCode, nowLabel: string): string {
  if (hoursOffset === 0) return nowLabel;
  return getRelativeFormatter(locale, "narrow").format(hoursOffset, "hour");
}
