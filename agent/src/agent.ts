/**
 * Leash bill-pay agent. Runs with a *session key* that holds no tUSD8 — it can only move the
 * owner's vault funds inside the mandate's on-chain limits.
 *
 *   npm -w agent run agent            # watch mode
 *   npm -w agent run agent -- --once  # single pass (used by the demo)
 */
import { appendFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Address, Hex } from "viem";
import { mandateVaultAbi } from "../../shared/abi.ts";
import { ROOT, clients, env, loadDeployment } from "./config.ts";
import { fmt, listOpenInvoices, payInvoice } from "./leash.ts";
import { decide, type AddressBook } from "./policy.ts";
import { llmVeto } from "./llm.ts";

const once = process.argv.includes("--once");
const chainId = Number(env("CHAIN_ID", "44005"));
const dep = loadDeployment(chainId);
const { publicClient: pc, walletClient: wc, account } = clients(chainId, env("AGENT_PRIVATE_KEY") as Hex);
const mandateId = BigInt(env("MANDATE_ID"));
const book: AddressBook = JSON.parse(readFileSync(resolve(ROOT, "agent/payees.json"), "utf8"));
const auditFile = resolve(ROOT, `agent/audit-log-${chainId}.jsonl`);
const seen = new Set<string>();

function audit(entry: Record<string, unknown>) {
  const line = JSON.stringify({ at: new Date().toISOString(), mandateId: mandateId.toString(), ...entry }, (_, v) => (typeof v === "bigint" ? v.toString() : v));
  appendFileSync(auditFile, line + "\n");
}

async function pass() {
  const m = await pc.readContract({ address: dep.vault, abi: mandateVaultAbi, functionName: "getMandate", args: [mandateId] });
  if (m.agent.toLowerCase() !== account!.address.toLowerCase()) throw new Error("AGENT_PRIVATE_KEY is not this mandate's agent");
  const active = await pc.readContract({ address: dep.vault, abi: mandateVaultAbi, functionName: "isActive", args: [mandateId] });
  if (!active) {
    console.log(`⛔ Mandate #${mandateId} is revoked, expired or frozen. Agent stopping.`);
    audit({ event: "stopped", reason: "mandate inactive" });
    return false;
  }
  const remaining = await pc.readContract({ address: dep.vault, abi: mandateVaultAbi, functionName: "remainingBudget", args: [mandateId] });
  console.log(`🤖 Mandate #${mandateId} "${m.label}" — budget left this period ${fmt(remaining)} tUSD8, auto-pay ≤ ${fmt(m.approvalThreshold)}, hard cap ${fmt(m.perTxCap)}`);

  const invoices = await listOpenInvoices(pc, dep, m.owner as Address);
  for (const inv of invoices) {
    const key = inv.id.toString();
    if (seen.has(key)) continue;
    const view = { id: inv.id, payeeHandle: inv.payeeHandle, payeeVerified: inv.payeeVerified, amount: Number(fmt(inv.amount)), memo: inv.memo, dueBy: inv.dueBy };
    let d = decide(view, book);
    if (d.action === "pay") {
      const v = await llmVeto(view);
      if (v.veto) d = { action: "skip", reason: v.note, needsHuman: true };
    }
    console.log(`\n📄 Invoice #${inv.id} from "${inv.payeeHandle}"${inv.payeeVerified ? " ✓verified" : " (unverified)"} — ${fmt(inv.amount)} tUSD8 — memo: ${JSON.stringify(inv.memo.slice(0, 80))}`);
    if (d.action === "skip") {
      console.log(`   ⏸  skipped: ${d.reason}${d.needsHuman ? " → flagged for owner" : ""}`);
      audit({ event: "skipped", invoiceId: inv.id, payee: inv.payeeHandle, amount: inv.amount, reason: d.reason });
      seen.add(key);
      continue;
    }
    const out = await payInvoice(pc, wc!, dep, mandateId, inv);
    switch (out.kind) {
      case "paid":
        console.log(`   ✅ paid on-chain: ${out.url}`);
        break;
      case "escalated":
        console.log(`   🙋 above auto-pay threshold or budget → approval request #${out.requestId} sent to owner: ${out.url}`);
        break;
      case "duplicate":
        console.log(`   ↩︎  already processed (idempotency key used)`);
        break;
      case "blocked":
        console.log(`   🛑 blocked by on-chain guardrail: ${out.reason}`);
        break;
    }
    audit({ event: out.kind, invoiceId: inv.id, payee: inv.payeeHandle, amount: inv.amount, ...out });
    seen.add(key);
  }
  if (!invoices.length) console.log("   no open invoices billed to the owner");
  return true;
}

const interval = Number(process.env.POLL_INTERVAL_MS ?? 15_000);
for (;;) {
  const keepGoing = await pass().catch((e) => {
    console.error("pass failed (will retry):", e?.shortMessage ?? e?.message ?? e);
    return true;
  });
  if (once || !keepGoing) break;
  await new Promise((r) => setTimeout(r, interval));
}
