#!/usr/bin/env node
/**
 * Counts visible words inside <main> on the Leash landing page (excluding nav/footer).
 * Usage: node web/scripts/count-words.mjs [url]
 * If no URL is passed, launches `vite preview` briefly and audits via headless Chrome.
 */
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import process from "node:process";

const MAX_WORDS = 170;
const CHROME =
  ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find((p) =>
    fs.existsSync(p),
  ) ?? "google-chrome";

async function waitForUrl(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function extractMainWords(html) {
  const match = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
  if (!match) throw new Error("No <main> element found in rendered DOM.");
  const cleaned = match[1]
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<(caption|span|div)[^>]*class="[^"]*sr-only[^"]*"[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const words = cleaned.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w));
  return { count: words.length, words, text: cleaned };
}

async function main() {
  let targetUrl = process.argv[2];
  let server;
  if (!targetUrl) {
    const port = 4187;
    targetUrl = `http://127.0.0.1:${port}/`;
    server = spawn("npm", ["-w", "web", "run", "preview", "--", "--port", String(port), "--host", "127.0.0.1", "--strictPort"], {
      stdio: "ignore",
    });
    await waitForUrl(targetUrl);
  }

  try {
    const dom = execFileSync(
      CHROME,
      ["--headless=new", "--disable-gpu", "--no-sandbox", "--virtual-time-budget=2500", "--dump-dom", targetUrl],
      { encoding: "utf8", maxBuffer: 10 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] },
    );
    const { count, text } = extractMainWords(dom);
    console.log(`Landing <main> visible word count: ${count} / ${MAX_WORDS}`);
    console.log(`Captured text: ${text}`);
    if (count > MAX_WORDS) {
      console.error(`FAIL: exceeds strict ${MAX_WORDS}-word budget by ${count - MAX_WORDS} words.`);
      process.exitCode = 1;
    }
  } finally {
    if (server) server.kill("SIGTERM");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
