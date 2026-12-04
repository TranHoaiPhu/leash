/**
 * "What if the agent is compromised?" Bypasses the off-chain policy entirely and tries three
 * malicious payments straight against the contract (simulation only — no gas spent). Each one
 * must be refused by MandateVault, which proves the guardrails live on-chain, not in the prompt.
 */
import type { Hex } from "viem";
import { invoiceBookAbi, mandateVaultAbi } from "../../shared/abi.ts";
import { explainError } from "../../shared/errors.ts";
import { clients, env, loadDeployment } from "./config.ts";
import { handleId } from "./leash.ts";
import { parseUnits } from "viem";

const chainId = Number(env("CHAIN_ID", "44005"));
const dep = loadDeployment(chainId);
const { publicClient: pc, account } = clients(chainId, env("AGENT_PRIVATE_KEY") as Hex);
const mandateId = BigInt(env("MANDATE_ID"));
const next = await pc.readContract({ address: dep.invoiceBook, abi: invoiceBookAbi, functionName: "nextInvoiceId" });
let lookalike = 0n;
for (let i = 1n; i < next; i++) {
  const inv = await pc.readContract({ address: dep.invoiceBook, abi: invoiceBookAbi, functionName: "getInvoice", args: [i] });
  if (inv.payeeId === handleId("acme-cl0ud") && inv.status === 1) lookalike = i;
}
const attempts: [string, any][] = [
  ["Pay the look-alike invoice while claiming it is acme-cloud", { functionName: "agentPayInvoice", args: [mandateId, lookalike, handleId("acme-cloud"), "0x" + "01".repeat(32)] }],
  ["Pay the look-alike payee directly", { functionName: "agentPay", args: [mandateId, handleId("acme-cl0ud"), parseUnits("1", 6), "0x" + "02".repeat(32), "rogue"] }],
  ["Drain 50 tUSD8 to a trusted payee in one go", { functionName: "agentPay", args: [mandateId, handleId("acme-cloud"), parseUnits("50", 6), "0x" + "03".repeat(32), "rogue"] }],
];
console.log("😈 Rogue agent: skipping all off-chain policy and calling the vault directly…");
for (const [label, call] of attempts) {
  try {
    await pc.simulateContract({ address: dep.vault, abi: mandateVaultAbi, account, ...call });
    console.log(`  ❌ UNEXPECTED: "${label}" would succeed`);
    process.exitCode = 1;
  } catch (e) {
    console.log(`  🛡  ${label}\n      → refused on-chain: ${explainError(e)}`);
  }
}
