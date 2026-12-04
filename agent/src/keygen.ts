/** Generates a fresh session key for the agent and stores it in .env (never printed). */
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { ENV_FILE } from "./config.ts";

const name = process.argv[2] ?? "AGENT_PRIVATE_KEY";
const file = ENV_FILE;
const current = existsSync(file) ? readFileSync(file, "utf8") : "";
if (new RegExp(`^${name}=`, "m").test(current)) {
  console.log(`${name} already set in .env — not overwriting.`);
} else {
  const pk = generatePrivateKey();
  appendFileSync(file, `${current && !current.endsWith("\n") ? "\n" : ""}${name}=${pk}\n`);
  console.log(`${name} written to .env. Address: ${privateKeyToAccount(pk).address}`);
}
