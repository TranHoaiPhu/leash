/**
 * Owner console (CLI twin of the web app's controls).
 *   owner status | approve <requestId> | reject <requestId> | approve-all | revoke [mandateId] | freeze | unfreeze
 */
import type { Hex } from "viem";
import { mandateVaultAbi, payeeRegistryAbi } from "../../shared/abi.ts";
import { explorerTx } from "../../shared/chains.ts";
import { explainError } from "../../shared/errors.ts";
import { clients, env, loadDeployment } from "./config.ts";
import { fmt } from "./leash.ts";

const chainId = Number(env("CHAIN_ID", "44005"));
const dep = loadDeployment(chainId);
const c = clients(chainId, env("DEPLOYER_PRIVATE_KEY") as Hex);
const pc = c.publicClient;
const me = c.account!.address;
const [cmd = "status", arg] = process.argv.slice(2);
const REASONS = ["over auto-pay threshold", "over period budget"];
const STATUS = ["-", "PENDING", "approved", "rejected"];

async function tx(label: string, functionName: string, args: any[]) {
  try {
    const { request } = await pc.simulateContract({ address: dep.vault, abi: mandateVaultAbi, account: c.account!, functionName: functionName as any, args: args as any });
    const hash = await c.walletClient!.writeContract(request as any);
    await pc.waitForTransactionReceipt({ hash });
    console.log(`✓ ${label}: ${explorerTx(chainId, hash)}`);
  } catch (e) {
    console.log(`✗ ${label}: ${explainError(e)}`);
  }
}

async function status() {
  const [bal, res, frozen] = await Promise.all([
    pc.readContract({ address: dep.vault, abi: mandateVaultAbi, functionName: "balanceOf", args: [me] }),
    pc.readContract({ address: dep.vault, abi: mandateVaultAbi, functionName: "reservedOf", args: [me] }),
    pc.readContract({ address: dep.vault, abi: mandateVaultAbi, functionName: "frozen", args: [me] }),
  ]);
  console.log(`👤 Owner ${me}\n   vault: ${fmt(bal)} tUSD8 available, ${fmt(res)} reserved for approvals${frozen ? "  ❄️ FROZEN" : ""}`);
  for (const id of await pc.readContract({ address: dep.vault, abi: mandateVaultAbi, functionName: "mandatesOf", args: [me] })) {
    const m = await pc.readContract({ address: dep.vault, abi: mandateVaultAbi, functionName: "getMandate", args: [id] });
    const active = await pc.readContract({ address: dep.vault, abi: mandateVaultAbi, functionName: "isActive", args: [id] });
    console.log(`   mandate #${id} "${m.label}" agent ${m.agent} ${active ? "ACTIVE" : m.revoked ? "REVOKED" : "inactive"} — spent ${fmt(m.totalSpent)} total`);
  }
  const reqs = await pc.readContract({ address: dep.vault, abi: mandateVaultAbi, functionName: "requestsOf", args: [me] });
  for (const id of reqs) {
    const r = await pc.readContract({ address: dep.vault, abi: mandateVaultAbi, functionName: "getRequest", args: [id] });
    const p = await pc.readContract({ address: dep.registry, abi: payeeRegistryAbi, functionName: "getPayee", args: [r.payeeId] });
    console.log(`   request #${id}: ${fmt(r.amount)} tUSD8 → "${p.handle}"${r.invoiceId ? ` (invoice #${r.invoiceId})` : ""} — ${REASONS[r.reason]} — ${STATUS[r.status]}`);
  }
  return reqs;
}

switch (cmd) {
  case "status":
    await status();
    break;
  case "approve":
  case "reject":
    await tx(`${cmd} request #${arg}`, cmd === "approve" ? "approveRequest" : "rejectRequest", [BigInt(arg!)]);
    break;
  case "approve-all":
    for (const id of await pc.readContract({ address: dep.vault, abi: mandateVaultAbi, functionName: "requestsOf", args: [me] })) {
      const r = await pc.readContract({ address: dep.vault, abi: mandateVaultAbi, functionName: "getRequest", args: [id] });
      if (r.status === 1) await tx(`approve request #${id} (${fmt(r.amount)} tUSD8)`, "approveRequest", [id]);
    }
    break;
  case "revoke":
    await tx(`revoke mandate #${arg ?? env("MANDATE_ID")}`, "revokeMandate", [BigInt(arg ?? env("MANDATE_ID"))]);
    break;
  case "freeze":
  case "unfreeze":
    await tx(cmd, "setFrozen", [cmd === "freeze"]);
    break;
  default:
    console.log("usage: owner status | approve <id> | reject <id> | approve-all | revoke [mandateId] | freeze | unfreeze");
}
