/** Agent buys one pay-per-call inference from a 402-speaking API, settled through its mandate. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Hex } from "viem";
import { ROOT, clients, env, loadDeployment } from "./config.ts";
import { fetchWithMandate } from "./leash.ts";
import { startPaidApi } from "./paid-api.ts";

const chainId = Number(env("CHAIN_ID", "44005"));
const dep = loadDeployment(chainId);
const { publicClient: pc, walletClient: wc } = clients(chainId, env("AGENT_PRIVATE_KEY") as Hex);
const book = JSON.parse(readFileSync(resolve(ROOT, "agent/payees.json"), "utf8"));
const port = Number(process.env.PAID_API_PORT ?? 8402);
const server = await startPaidApi({ chainId, port, payeeHandle: "gpu-minutes", price: process.env.PAID_API_PRICE ?? "0.25" });
console.log(`🌐 Agent calls a paid API: GET http://localhost:${port}/v1/infer?q=summarise+invoices`);
try {
  const res = await fetchWithMandate(`http://localhost:${port}/v1/infer?q=summarise+invoices`, { pc, wc: wc!, dep, mandateId: BigInt(env("MANDATE_ID")), book });
  console.log(`  ← ${res.status}`, await res.json());
} finally {
  server.close();
}
