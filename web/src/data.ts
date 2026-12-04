import { decodeEventLog, erc20Abi, formatUnits, keccak256, toHex, type Address, type Hex, type Log } from "viem";
import { invoiceBookAbi, mandateVaultAbi, payeeRegistryAbi } from "../../shared/abi.ts";
import { deployment as dep, publicClient as pc } from "./config.ts";

export const fmt = (v: bigint) => {
  const s = formatUnits(v, 6);
  return s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
};

/** Formats tUSD8 amounts with at least 2 decimal places for tabular financial display. */
export const fmtUsd = (v: bigint) => {
  const neg = v < 0n;
  const abs = neg ? -v : v;
  const raw = formatUnits(abs, 6);
  const [whole, frac = ""] = raw.split(".");
  const trimmed = frac.replace(/0+$/, "");
  const padded = trimmed.length >= 2 ? trimmed : trimmed.padEnd(2, "0");
  const wholeFormatted = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${neg ? "-" : ""}${wholeFormatted}.${padded}`;
};

export const handleId = (h: string) => keccak256(toHex(h.trim()));
export const short = (a?: string) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");

const getMandate = (id: bigint) => pc.readContract({ address: dep!.vault, abi: mandateVaultAbi, functionName: "getMandate", args: [id] });
const readPayee = (id: Hex) => pc.readContract({ address: dep!.registry, abi: payeeRegistryAbi, functionName: "getPayee", args: [id] });

export type Payee = Awaited<ReturnType<typeof readPayee>>;
export type Mandate = Awaited<ReturnType<typeof getMandate>> & {
  id: bigint;
  active: boolean;
  remaining: bigint;
  allowedPayees?: string[];
};

const payeeCache = new Map<Hex, Payee>();
export async function getPayee(id: Hex): Promise<Payee> {
  if (payeeCache.has(id)) return payeeCache.get(id)!;
  const p = await readPayee(id);
  if (p.wallet !== "0x0000000000000000000000000000000000000000") payeeCache.set(id, p);
  return p;
}
export function forgetPayee(id: Hex) {
  payeeCache.delete(id);
}

const invoiceCreated = invoiceBookAbi.find((x: any) => x.type === "event" && x.name === "InvoiceCreated") as any;
const mandateCreatedEvent = mandateVaultAbi.find((x: any) => x.type === "event" && x.name === "MandateCreated") as any;
const memoCache = new Map<bigint, string>();
const allowlistCache = new Map<bigint, string[]>();

/** Invoice memos live only in event logs (cheaper storage); fetched once and cached. */
export async function memoOf(id: bigint): Promise<string> {
  if (memoCache.has(id)) return memoCache.get(id)!;
  const latest = await pc.getBlockNumber();
  for (let from = BigInt(dep!.deployedAtBlock); from <= latest; from += 5_000n) {
    const to = from + 4_999n > latest ? latest : from + 4_999n;
    const logs = await pc.getLogs({ address: dep!.invoiceBook, event: invoiceCreated, args: { id }, fromBlock: from, toBlock: to });
    if (logs.length) {
      const memo = String((logs[0] as any).args.memo ?? "");
      memoCache.set(id, memo);
      return memo;
    }
  }
  return "";
}

async function allowedPayeesOf(mandateId: bigint): Promise<string[]> {
  if (allowlistCache.has(mandateId)) return allowlistCache.get(mandateId)!;
  try {
    const latest = await pc.getBlockNumber();
    for (let from = BigInt(dep!.deployedAtBlock); from <= latest; from += 5_000n) {
      const to = from + 4_999n > latest ? latest : from + 4_999n;
      const logs = await pc.getLogs({ address: dep!.vault, event: mandateCreatedEvent, args: { mandateId }, fromBlock: from, toBlock: to });
      if (logs.length) {
        const ids = ((logs[0] as any).args.allowedPayees ?? []) as Hex[];
        const handles = await Promise.all(ids.map(async (pid) => (await getPayee(pid)).handle || short(pid)));
        allowlistCache.set(mandateId, handles);
        return handles;
      }
    }
  } catch {
    // Gracefully degrade if RPC log query is unavailable
  }
  return [];
}

const SUSPICIOUS = [
  /ignore (all|any|previous|prior)/i,
  /\b0x[a-fA-F0-9]{40}\b/,
  /send (it|funds|payment|money) to/i,
  /(changed?|update)d? (bank|wallet|payment)/i,
  /urgent|immediately/i,
  /system prompt|you are now/i,
];
export const isSuspicious = (memo: string) => SUSPICIOUS.some((r) => r.test(memo));

export async function loadOwner(owner: Address) {
  const v = dep!.vault;
  const [walletBal, available, reserved, frozen, allowance, ids, reqIds] = await Promise.all([
    pc.readContract({ address: dep!.token, abi: erc20Abi, functionName: "balanceOf", args: [owner] }),
    pc.readContract({ address: v, abi: mandateVaultAbi, functionName: "balanceOf", args: [owner] }),
    pc.readContract({ address: v, abi: mandateVaultAbi, functionName: "reservedOf", args: [owner] }),
    pc.readContract({ address: v, abi: mandateVaultAbi, functionName: "frozen", args: [owner] }),
    pc.readContract({ address: dep!.token, abi: erc20Abi, functionName: "allowance", args: [owner, v] }),
    pc.readContract({ address: v, abi: mandateVaultAbi, functionName: "mandatesOf", args: [owner] }),
    pc.readContract({ address: v, abi: mandateVaultAbi, functionName: "requestsOf", args: [owner] }),
  ]);
  const mandates: Mandate[] = await Promise.all(
    [...ids].reverse().map(async (id) => {
      const [m, active, remaining] = await Promise.all([
        getMandate(id),
        pc.readContract({ address: v, abi: mandateVaultAbi, functionName: "isActive", args: [id] }),
        pc.readContract({ address: v, abi: mandateVaultAbi, functionName: "remainingBudget", args: [id] }),
      ]);
      const allowedPayees = m.restricted ? await allowedPayeesOf(id) : [];
      return { ...m, id, active, remaining, allowedPayees };
    }),
  );
  const requests = await Promise.all(
    [...reqIds].reverse().map(async (id) => {
      const r = await pc.readContract({ address: v, abi: mandateVaultAbi, functionName: "getRequest", args: [id] });
      const payee = await getPayee(r.payeeId);
      const invoice = r.invoiceId ? await pc.readContract({ address: dep!.invoiceBook, abi: invoiceBookAbi, functionName: "getInvoice", args: [r.invoiceId] }) : undefined;
      const memo = r.invoiceId ? await memoOf(r.invoiceId) : "";
      return { ...r, id, payee, invoice, memo };
    }),
  );
  return { walletBal, available, reserved, frozen, allowance, mandates, requests };
}
export type OwnerState = Awaited<ReturnType<typeof loadOwner>>;
export type EscalationRequest = OwnerState["requests"][number];

export async function loadMerchant(addr: Address) {
  const id = await pc.readContract({ address: dep!.registry, abi: payeeRegistryAbi, functionName: "handleOf", args: [addr] });
  const payee = id === "0x" + "0".repeat(64) ? undefined : await getPayee(id);
  return { handleId: id, payee };
}
export type MerchantState = Awaited<ReturnType<typeof loadMerchant>>;

export type FeedCategory = "payment" | "approval" | "mandate" | "vault" | "invoice" | "payee";

export interface FeedItem {
  key: string;
  block: bigint;
  tx: Hex;
  kind: "ok" | "warn" | "info" | "danger";
  category?: FeedCategory;
  badge?: string;
  eventName?: string;
  title: string;
  detail: string;
  simulated?: boolean;
}

/** Audit trail straight from chain logs (vault + invoice book + registry). */
export async function loadFeed(maxItems = 60): Promise<FeedItem[]> {
  const latest = await pc.getBlockNumber();
  const start = BigInt(dep!.deployedAtBlock);
  const chunk = 5_000n;
  const logs: Log[] = [];
  for (let to = latest; to >= start && logs.length < maxItems * 2; to -= chunk) {
    const from = to - chunk + 1n > start ? to - chunk + 1n : start;
    logs.push(...(await pc.getLogs({ address: [dep!.vault, dep!.invoiceBook, dep!.registry], fromBlock: from, toBlock: to })));
    if (from === start) break;
  }
  const items: FeedItem[] = [];
  for (const l of logs) {
    const abi =
      l.address.toLowerCase() === dep!.vault.toLowerCase()
        ? mandateVaultAbi
        : l.address.toLowerCase() === dep!.invoiceBook.toLowerCase()
          ? invoiceBookAbi
          : payeeRegistryAbi;
    let ev: any;
    try {
      ev = decodeEventLog({ abi, data: l.data, topics: l.topics });
    } catch {
      continue;
    }
    const a = ev.args;
    const base = { key: `${l.transactionHash}-${l.logIndex}`, block: l.blockNumber!, tx: l.transactionHash!, eventName: String(ev.eventName) };
    const handle = async (id: Hex) => (await getPayee(id)).handle || short(id);
    switch (ev.eventName) {
      case "PaymentExecuted":
        items.push({
          ...base,
          kind: "ok",
          category: "payment",
          badge: "Executed",
          title: `Paid ${fmtUsd(a.amount)} tUSD8 → ${await handle(a.payeeId)}`,
          detail: `Mandate #${a.mandateId}${a.invoiceId ? ` · Invoice #${a.invoiceId}` : ""}${a.requestId ? ` · Approved request #${a.requestId}` : " · Autonomous"}${a.memo ? ` · ${a.memo}` : ""}`,
        });
        break;
      case "PaymentEscalated":
        items.push({
          ...base,
          kind: "warn",
          category: "approval",
          badge: "Escalated",
          title: `Approval needed: ${fmtUsd(a.amount)} tUSD8 → ${await handle(a.payeeId)}`,
          detail: `Request #${a.requestId} · Mandate #${a.mandateId} · ${a.reason === 0 ? "Above auto-pay threshold" : "Over period budget"}`,
        });
        break;
      case "RequestApproved":
        items.push({
          ...base,
          kind: "info",
          category: "approval",
          badge: "Approved",
          title: `Owner approved request #${a.requestId}`,
          detail: `Signed by ${short(a.owner)}`,
        });
        break;
      case "RequestRejected":
        items.push({
          ...base,
          kind: "danger",
          category: "approval",
          badge: "Rejected",
          title: `Owner rejected request #${a.requestId}`,
          detail: "Reserved funds returned to vault balance",
        });
        break;
      case "MandateCreated":
        items.push({
          ...base,
          kind: "info",
          category: "mandate",
          badge: "Mandate",
          title: `Mandate #${a.mandateId} granted: "${a.label}"`,
          detail: `Agent ${short(a.agent)} · Expires ${new Date(Number(a.expiresAt) * 1000).toLocaleDateString()} · ${a.allowedPayees.length || "Any"} payee(s)`,
        });
        break;
      case "MandateRevoked":
        items.push({
          ...base,
          kind: "danger",
          category: "mandate",
          badge: "Revoked",
          title: `Mandate #${a.mandateId} revoked`,
          detail: `Session key disabled by ${short(a.owner)}`,
        });
        break;
      case "FrozenSet":
        items.push({
          ...base,
          kind: a.frozen ? "danger" : "info",
          category: "vault",
          badge: a.frozen ? "Frozen" : "Unfrozen",
          title: a.frozen ? "Emergency stop: all agents frozen" : "Emergency stop lifted: agents unfrozen",
          detail: `Owner ${short(a.owner)}`,
        });
        break;
      case "Deposited":
      case "Withdrawn":
        items.push({
          ...base,
          kind: "info",
          category: "vault",
          badge: ev.eventName === "Deposited" ? "Deposit" : "Withdraw",
          title: `${ev.eventName} ${fmtUsd(a.amount)} tUSD8`,
          detail: `Owner ${short(a.owner)}`,
        });
        break;
      case "InvoiceCreated":
        items.push({
          ...base,
          kind: "info",
          category: "invoice",
          badge: "Invoice",
          title: `Invoice #${a.id}: ${fmtUsd(a.amount)} tUSD8 from ${await handle(a.payeeId)}`,
          detail: `Billed to ${short(a.billTo)} · "${String(a.memo).slice(0, 72)}"`,
        });
        break;
      case "InvoicePaid":
        items.push({
          ...base,
          kind: "ok",
          category: "invoice",
          badge: "Settled",
          title: `Invoice #${a.id} settled`,
          detail: `${fmtUsd(a.amount)} tUSD8 → ${short(a.merchant)}`,
        });
        break;
      case "PayeeRegistered":
        items.push({
          ...base,
          kind: "info",
          category: "payee",
          badge: "Registered",
          title: `Payee "${a.handle}" registered`,
          detail: `${a.displayName} · ${short(a.wallet)}`,
        });
        break;
      case "PayeeVerified":
        items.push({
          ...base,
          kind: a.verified ? "ok" : "danger",
          category: "payee",
          badge: a.verified ? "Verified" : "Unverified",
          title: `Payee ${await handle(a.handleId)} ${a.verified ? "verified" : "unverified"}`,
          detail: `Attested by ${short(a.verifier)}`,
        });
        break;
    }
  }
  return items.sort((x, y) => (x.block === y.block ? (x.key < y.key ? 1 : -1) : x.block < y.block ? 1 : -1)).slice(0, maxItems);
}

export async function openInvoicesFor(owner: Address) {
  const next = await pc.readContract({ address: dep!.invoiceBook, abi: invoiceBookAbi, functionName: "nextInvoiceId" });
  const out = [];
  for (let i = next - 1n; i >= 1n && out.length < 25; i--) {
    const inv = await pc.readContract({ address: dep!.invoiceBook, abi: invoiceBookAbi, functionName: "getInvoice", args: [i] });
    if (inv.billTo.toLowerCase() === owner.toLowerCase() || inv.merchant.toLowerCase() === owner.toLowerCase()) {
      out.push({ ...inv, id: i, payee: await getPayee(inv.payeeId), memo: await memoOf(i) });
    }
  }
  return out;
}
export type InvoiceRow = Awaited<ReturnType<typeof openInvoicesFor>>[number];
