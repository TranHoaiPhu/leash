import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { generatePrivateKey } from "viem/accounts";
import type { Hex } from "viem";
import { ENV_FILE as FILE } from "./config.ts";

export function setEnv(name: string, value: string) {
  let s = existsSync(FILE) ? readFileSync(FILE, "utf8") : "";
  const re = new RegExp(`^${name}=.*$`, "m");
  s = re.test(s) ? s.replace(re, `${name}=${value}`) : `${s}${s && !s.endsWith("\n") ? "\n" : ""}${name}=${value}\n`;
  writeFileSync(FILE, s, { mode: 0o600 });
  process.env[name] = value;
}

/** Returns an existing key from env/.env or creates one. Keys are never printed. */
export function ensureKey(name: string): Hex {
  const v = process.env[name];
  if (v) return v as Hex;
  const pk = generatePrivateKey();
  setEnv(name, pk);
  return pk;
}
