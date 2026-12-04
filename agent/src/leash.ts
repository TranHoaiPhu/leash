import {
  decodeEventLog,
  encodeAbiParameters,
  formatUnits,
  keccak256,
  parseAbiItem,
  type Address,
  type Hex,
  type PublicClient,
  type WalletClient,
  type Account,
  type Chain,
  type Transport,
  toHex,
} from "viem";
import { invoiceBookAbi, mandateVaultAbi, payeeRegistryAbi } from "../../shared/abi.ts";
import { explainError } from "../../shared/errors.ts";
import { explorerTx } from "../../shared/chains.ts";
import type { Deployment } from "./config.ts";

export const DECIMALS = 6;
export const fmt = (v: bigint) => formatUnits(v, DECIMALS);

type Wallet = WalletClient<Transport, Chain, Account>;

export const InvoiceStatus = ["None", "Open", "Paid", "Cancelled"] as const;

/** Deterministic idempotency key: retries of the same invoice can never pay twice. */
export function invoiceRef(chainId: number, invoiceId: bigint): Hex {
  return keccak256(encodeAbiParameters([{ type: "string" }, { type: "uint256" }, { type: "uint256" }], ["leash-invoice", BigInt(chainId), invoiceId]));
}

export const handleId = (h: string) => keccak256(toHex(h));

const invoiceCreated = parseAbiItem(
  "event InvoiceCreated(uint256 indexed id, bytes32 indexed payeeId, address indexed billTo, address merchant, uint256 amount, uint64 dueBy, string memo)",
);

export interface OpenInvoice {
  id: bigint;
  payeeId: Hex;
  payeeHandle: string;
  payeeName: string;
  payeeVerified: boolean;
  amount: bigint;
  memo: string;
  dueBy: number;
}

/** Reads InvoiceCreated logs billed to `owner` in chunks (public RPCs cap log ranges). */
export async function listOpenInvoices(pc: PublicClient, dep: Deployment, owner: Address, chunk = 5_000n): Promise<OpenInvoice[]> {
  const latest = await pc.getBlockNumber();
  const out: OpenInvoice[] = [];
  for (let from = BigInt(dep.deployedAtBlock); from <= latest; from += chunk) {
    const to = from + chunk - 1n > latest ? latest : from + chunk - 1n;
    const logs = await pc.getLogs({ address: dep.invoiceBook, event: invoiceCreated, args: { billTo: owner }, fromBlock: from, toBlock: to });
    for (const l of logs) {
      const inv = await pc.readContract({ address: dep.invoiceBook, abi: invoiceBookAbi, functionName: "getInvoice", args: [l.args.id!] });
      if (inv.status !== 1) continue;
      const p = await pc.readContract({ address: dep.registry, abi: payeeRegistryAbi, functionName: "getPayee", args: [inv.payeeId] });
      out.push({
        id: l.args.id!,
        payeeId: inv.payeeId,
        payeeHandle: p.handle,
        payeeName: p.displayName,
        payeeVerified: p.verified,
        amount: inv.amount,
        memo: l.args.memo ?? "",
        dueBy: Number(inv.dueBy),
      });
    }
  }
  return out;
}

export type PayOutcome =
  | { kind: "paid"; hash: Hex; url: string }
  | { kind: "escalated"; hash: Hex; url: string; requestId: bigint }
  | { kind: "duplicate" }
  | { kind: "blocked"; reason: string };

/**
 * Simulate → send → wait, with bounded retries. Safe to retry because `ref` is an
 * on-chain idempotency key: a second inclusion reverts with RefAlreadyUsed.
 */
async function sendVaultCall(
  pc: PublicClient,
  wc: Wallet,
  dep: Deployment,
  mandateId: bigint,
  ref: Hex,
  call: { functionName: "agentPayInvoice"; args: readonly [bigint, bigint, Hex, Hex] } | { functionName: "agentPay"; args: readonly [bigint, Hex, bigint, Hex, string] },
  attempts = 3,
): Promise<PayOutcome> {
  for (let i = 1; i <= attempts; i++) {
    const used = await pc.readContract({ address: dep.vault, abi: mandateVaultAbi, functionName: "refUsed", args: [mandateId, ref] });
    if (used) return { kind: "duplicate" };
    let request;
    try {
      ({ request } = await pc.simulateContract({ address: dep.vault, abi: mandateVaultAbi, account: wc.account, ...(call as any) }));
    } catch (e) {
      return { kind: "blocked", reason: explainError(e) }; // policy violation: never retry
    }
    try {
      const hash = await wc.writeContract(request as any);
      const rcpt = await pc.waitForTransactionReceipt({ hash, timeout: 90_000, confirmations: 1 });
      if (rcpt.status !== "success") return { kind: "blocked", reason: `transaction reverted (${hash})` };
      for (const log of rcpt.logs) {
        if (log.address.toLowerCase() !== dep.vault.toLowerCase()) continue;
        try {
          const ev = decodeEventLog({ abi: mandateVaultAbi, data: log.data, topics: log.topics });
          if (ev.eventName === "PaymentEscalated")
            return { kind: "escalated", hash, url: explorerTx(dep.chainId, hash), requestId: ev.args.requestId };
          if (ev.eventName === "PaymentExecuted") return { kind: "paid", hash, url: explorerTx(dep.chainId, hash) };
        } catch {}
      }
      return { kind: "paid", hash, url: explorerTx(dep.chainId, hash) };
    } catch (e) {
      if (i === attempts) return { kind: "blocked", reason: `gave up after ${attempts} attempts: ${explainError(e)}` };
      await new Promise((r) => setTimeout(r, 1_500 * i)); // backoff, then re-check refUsed before resending
    }
  }
  return { kind: "blocked", reason: "unreachable" };
}

export function payInvoice(pc: PublicClient, wc: Wallet, dep: Deployment, mandateId: bigint, inv: { id: bigint; payeeId: Hex }) {
  const ref = invoiceRef(dep.chainId, inv.id);
  return sendVaultCall(pc, wc, dep, mandateId, ref, { functionName: "agentPayInvoice", args: [mandateId, inv.id, inv.payeeId, ref] });
}

export function payDirect(pc: PublicClient, wc: Wallet, dep: Deployment, mandateId: bigint, payeeId: Hex, amount: bigint, ref: Hex, memo: string) {
  return sendVaultCall(pc, wc, dep, mandateId, ref, { functionName: "agentPay", args: [mandateId, payeeId, amount, ref, memo] });
}

/** HTTP-402 payment requirement issued by a Leash-aware API (x402-style, settled through a mandate). */
export interface PaymentRequired {
  scheme: "leash-mandate-v1";
  chainId: number;
  vault: Address;
  payeeHandle: string;
  payeeId: Hex;
  amount: string; // base units
  ref: Hex; // single-use nonce bound to this request
  expiresAt: number;
  resource: string;
}

/** Fetch a paid resource: on 402, pay through the mandate (subject to all on-chain caps) and retry. */
export async function fetchWithMandate(
  url: string,
  ctx: { pc: PublicClient; wc: Wallet; dep: Deployment; mandateId: bigint; book: Record<string, { maxAmount: number }> },
  log: (s: string) => void = console.log,
) {
  const first = await fetch(url);
  if (first.status !== 402) return first;
  const req = (await first.json()) as PaymentRequired;
  log(`  ← 402 Payment Required: ${fmt(BigInt(req.amount))} tUSD8 to "${req.payeeHandle}"`);
  if (req.chainId !== ctx.dep.chainId || req.vault.toLowerCase() !== ctx.dep.vault.toLowerCase()) throw new Error("402 asks for a different chain/vault — refusing");
  const entry = ctx.book[req.payeeHandle];
  if (!entry) throw new Error(`402 payee "${req.payeeHandle}" not in my address book — refusing`);
  if (Number(fmt(BigInt(req.amount))) > entry.maxAmount) throw new Error("402 price above my limit — refusing");
  if (handleId(req.payeeHandle) !== req.payeeId) throw new Error("402 payeeId does not match handle — refusing");
  const out = await payDirect(ctx.pc, ctx.wc, ctx.dep, ctx.mandateId, req.payeeId, BigInt(req.amount), req.ref, `x402:${req.resource}`);
  if (out.kind !== "paid") throw new Error(`payment not settled: ${JSON.stringify(out, (_, v) => (typeof v === "bigint" ? v.toString() : v))}`);
  log(`  → paid ${out.url}`);
  return fetch(url, { headers: { "x-payment-tx": out.hash, "x-payment-ref": req.ref } });
}
