#!/usr/bin/env node
/**
 * Computes WCAG 2.1 contrast ratios for every key token pair across all 7 Leash themes
 * by parsing web/src/index.css directly. Exits non-zero if any pair fails WCAG AA.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const cssPath = path.resolve(import.meta.dirname, "../src/index.css");
const css = fs.readFileSync(cssPath, "utf8");

function parseColor(raw) {
  const s = raw.trim();
  if (s.startsWith("#")) {
    let hex = s.slice(1);
    if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
    const n = parseInt(hex, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
  }
  const m = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
  if (m) {
    return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
  }
  throw new Error(`Unsupported color syntax: ${raw}`);
}

function composite(fg, bg) {
  const a = fg.a;
  return {
    r: Math.round(fg.r * a + bg.r * (1 - a)),
    g: Math.round(fg.g * a + bg.g * (1 - a)),
    b: Math.round(fg.b * a + bg.b * (1 - a)),
    a: 1,
  };
}

function relLuminance({ r, g, b }) {
  const toLin = (c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

function contrastRatio(c1, c2) {
  const l1 = relLuminance(c1);
  const l2 = relLuminance(c2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function extractVars(selectorPattern) {
  // Find block matching selectorPattern in CSS (outside @media forced-colors)
  const mainCss = css.split("@media (forced-colors: active)")[0];
  const re = new RegExp(`${selectorPattern}[^{]*\\{([\\s\\S]*?)\\}`, "m");
  const match = mainCss.match(re);
  if (!match) return {};
  const out = {};
  for (const line of match[1].split("\n")) {
    const m = line.match(/(--[a-z0-9-]+)\s*:\s*([^;]+);/i);
    if (m) out[m[1]] = m[2].trim();
  }
  return out;
}

const baseVars = extractVars(":root");
const themeDefs = [
  { id: "midnight", vars: { ...baseVars } },
  { id: "daylight", vars: { ...baseVars, ...extractVars(':root\\[data-theme="daylight"\\]') } },
  { id: "ocean", vars: { ...baseVars, ...extractVars(':root\\[data-theme="ocean"\\]') } },
  { id: "aurora", vars: { ...baseVars, ...extractVars(':root\\[data-theme="aurora"\\]') } },
  { id: "sunset", vars: { ...baseVars, ...extractVars(':root\\[data-theme="sunset"\\]') } },
  { id: "paper", vars: { ...baseVars, ...extractVars(':root\\[data-theme="paper"\\]') } },
  { id: "high-contrast", vars: { ...baseVars, ...extractVars(':root\\[data-theme="high-contrast"\\]') } },
];

const CHECKS = [
  { name: "Primary / Canvas", fg: "--fg-primary", bg: "--bg-canvas", min: 4.5 },
  { name: "Primary / Surface", fg: "--fg-primary", bg: "--bg-surface", min: 4.5 },
  { name: "Secondary / Surface", fg: "--fg-secondary", bg: "--bg-surface", min: 4.5 },
  { name: "Muted / Surface", fg: "--fg-muted", bg: "--bg-surface", min: 4.5 },
  { name: "Muted / Recessed", fg: "--fg-muted", bg: "--bg-recessed", min: 4.5 },
  { name: "AccentInk / Accent", fg: "--accent-ink", bg: "--accent", min: 4.5 },
  { name: "Accent / Surface", fg: "--accent", bg: "--bg-surface", min: 4.5 },
  { name: "Accent / AccentSoft", fg: "--accent", bg: "--accent-soft", under: "--bg-surface", min: 4.5 },
  { name: "OK / OKBg", fg: "--tone-ok-fg", bg: "--tone-ok-bg", under: "--bg-surface", min: 4.5 },
  { name: "Warn / WarnBg", fg: "--tone-warn-fg", bg: "--tone-warn-bg", under: "--bg-surface", min: 4.5 },
  { name: "Danger / DangerBg", fg: "--tone-danger-fg", bg: "--tone-danger-bg", under: "--bg-surface", min: 4.5 },
  { name: "Neutral / NeutralBg", fg: "--tone-neutral-fg", bg: "--tone-neutral-bg", under: "--bg-surface", min: 4.5 },
  { name: "Destructive CTA", fg: "--destructive-fg", bg: "--destructive-bg", min: 4.5 },
  { name: "Chart-1 / Surface", fg: "--chart-1", bg: "--bg-surface", min: 3.0 },
  { name: "Chart-2 / Surface", fg: "--chart-2", bg: "--bg-surface", min: 3.0 },
  { name: "Chart-3 / Surface", fg: "--chart-3", bg: "--bg-surface", min: 3.0 },
  { name: "Chart-4 / Surface", fg: "--chart-4", bg: "--bg-surface", min: 3.0 },
];

let failures = 0;

for (const theme of themeDefs) {
  console.log(`\nTheme: ${theme.id}`);
  for (const check of CHECKS) {
    const rawFg = theme.vars[check.fg];
    const rawBg = theme.vars[check.bg];
    if (!rawFg || !rawBg) {
      console.error(`  FAIL ${check.name}: missing token (${check.fg} or ${check.bg})`);
      failures++;
      continue;
    }
    let bgColor = parseColor(rawBg);
    if (bgColor.a < 1) {
      const under = parseColor(theme.vars[check.under ?? "--bg-canvas"]);
      bgColor = composite(bgColor, under);
    }
    let fgColor = parseColor(rawFg);
    if (fgColor.a < 1) fgColor = composite(fgColor, bgColor);

    const ratio = contrastRatio(fgColor, bgColor);
    const pass = ratio >= check.min;
    const status = pass ? "PASS" : "FAIL";
    if (!pass) failures++;
    console.log(`  ${status.padEnd(4)} ${check.name.padEnd(22)} ${ratio.toFixed(2)}:1 (min ${check.min}:1)`);
  }
}

console.log(`\nChecked ${themeDefs.length} themes × ${CHECKS.length} token pairs = ${themeDefs.length * CHECKS.length} checks.`);
if (failures > 0) {
  console.error(`FAIL: ${failures} contrast check(s) failed WCAG AA.`);
  process.exit(1);
}
console.log("PASS: All themes meet WCAG AA contrast requirements.");
