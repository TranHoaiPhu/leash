#!/usr/bin/env node
/**
 * Audits Leash web i18n dictionaries:
 * 1. Verifies every locale file contains every key in en.ts (no missing, extra, or empty keys).
 * 2. Verifies interpolation placeholders ({foo}) match en.ts in every locale.
 * 3. Scans web/src/**\/*.{ts,tsx} and fails if any key in en.ts is unused.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const webSrc = path.resolve(import.meta.dirname, "../src");
const localesDir = path.join(webSrc, "i18n/locales");

function parseLocaleFile(filePath) {
  const src = fs.readFileSync(filePath, "utf8");
  const entries = new Map();
  // Match lines of the form: "some.key": "value",
  const re = /^\s*"([a-zA-Z0-9._-]+)"\s*:\s*"((?:[^"\\]|\\.)*)"\s*,?\s*$/gm;
  let m;
  while ((m = re.exec(src)) !== null) {
    const key = m[1];
    const value = JSON.parse(`"${m[2]}"`);
    if (entries.has(key)) {
      throw new Error(`Duplicate key "${key}" in ${path.basename(filePath)}`);
    }
    entries.set(key, value);
  }
  return entries;
}

function extractPlaceholders(value) {
  return [...value.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
}

function walkSourceFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (full === localesDir) continue;
      walkSourceFiles(full, out);
    } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith(".test.ts")) {
      out.push(full);
    }
  }
  return out;
}

const enPath = path.join(localesDir, "en.ts");
const enMap = parseLocaleFile(enPath);
if (enMap.size === 0) {
  console.error("FAIL: No keys parsed from en.ts");
  process.exit(1);
}

const localeFiles = fs
  .readdirSync(localesDir)
  .filter((f) => f.endsWith(".ts"))
  .sort();

let errors = 0;

for (const file of localeFiles) {
  const map = parseLocaleFile(path.join(localesDir, file));
  const missing = [];
  const extra = [];
  const empty = [];
  const badVars = [];

  for (const [k, enVal] of enMap) {
    if (!map.has(k)) {
      missing.push(k);
    } else {
      const val = map.get(k);
      if (!val || !val.trim()) empty.push(k);
      if (extractPlaceholders(enVal) !== extractPlaceholders(val)) {
        badVars.push(`${k} (expected {${extractPlaceholders(enVal)}}, got {${extractPlaceholders(val)}})`);
      }
    }
  }
  for (const k of map.keys()) {
    if (!enMap.has(k)) extra.push(k);
  }

  if (missing.length || extra.length || empty.length || badVars.length) {
    errors++;
    console.error(`FAIL ${file}:`);
    if (missing.length) console.error(`  Missing (${missing.length}): ${missing.join(", ")}`);
    if (extra.length) console.error(`  Extra (${extra.length}): ${extra.join(", ")}`);
    if (empty.length) console.error(`  Empty (${empty.length}): ${empty.join(", ")}`);
    if (badVars.length) console.error(`  Placeholder mismatch (${badVars.length}): ${badVars.join("; ")}`);
  } else {
    console.log(`PASS ${file.padEnd(10)} (${map.size} keys)`);
  }
}

// Scan source files for key usage (string literal mentions of exact keys)
const sourceFiles = walkSourceFiles(webSrc);
const corpus = sourceFiles.map((f) => fs.readFileSync(f, "utf8")).join("\n");

const unused = [];
for (const key of enMap.keys()) {
  if (!corpus.includes(`"${key}"`) && !corpus.includes(`'${key}'`)) {
    unused.push(key);
  }
}

if (unused.length) {
  errors++;
  console.error(`\nFAIL: ${unused.length} unused i18n key(s) in en.ts:`);
  for (const k of unused) console.error(`  - ${k}`);
} else {
  console.log(`\nPASS usage check: all ${enMap.size} keys referenced across ${sourceFiles.length} source files.`);
}

if (errors > 0) {
  process.exit(1);
}
console.log(`PASS: ${localeFiles.length} locales × ${enMap.size} keys verified.`);
