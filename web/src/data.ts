import { decodeEventLog, erc20Abi, formatUnits, keccak256, toHex, type Address, type Hex, type Log } from "viem";
import { invoiceBookAbi, mandateVaultAbi, payeeRegistryAbi } from "../../shared/abi.ts";
import { deployment as dep, publicClient as pc } from "./config.ts";
import { formatDateUtc, formatTokenAmount } from "./i18n/format.ts";
import type { LocaleCode, MessageKey, TranslateFn } from "./i18n/index.tsx";

export const fmt = (v: bigint) => {
  const s = formatUnits(v, 6);
  return s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
};

/** Fallback non-locale formatter for internal usage; UI uses formatTokenAmount(v, locale). */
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
  labelKey?: MessageKey;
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
      return { ...r, id, payee, invoice, memo, memoKey: undefined as MessageKey | undefined };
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

export type FeedPayload =
  | { type: "PaymentExecuted"; mandateId: bigint; invoiceId: bigint; requestId: bigint; amount: bigint; payee: string; memo?: string }
  | { type: "PaymentEscalated"; requestId: bigint; mandateId: bigint; amount: bigint; payee: string; reason: number }
  | { type: "RequestApproved"; requestId: bigint; owner: string }
  | { type: "RequestRejected"; requestId: bigint; amount?: bigint }
  | { type: "MandateCreated"; mandateId: bigint; label: string; labelKey?: MessageKey; agent: string; expiresAt: bigint; payeeCount: number; payeeHandles?: string[] }
  | { type: "MandateRevoked"; mandateId: bigint; owner: string }
  | { type: "FrozenSet"; frozen: boolean; owner: string }
  | { type: "Deposited"; amount: bigint; owner: string }
  | { type: "Withdrawn"; amount: bigint; owner: string }
  | { type: "InvoiceCreated"; invoiceId: bigint; amount: bigint; payee: string; billTo: string; memo: string; memoKey?: MessageKey }
  | { type: "InvoicePaid"; invoiceId: bigint; amount: bigint; merchant: string }
  | { type: "PayeeRegistered"; handle: string; displayName: string; wallet: string }
  | { type: "PayeeVerified"; handle: string; verified: boolean; verifier: string };

export interface FeedItem {
  key: string;
  block: bigint;
  tx: Hex;
  kind: "ok" | "warn" | "info" | "danger";
  category: FeedCategory;
  eventName: string;
  payload: FeedPayload;
  metaAmount?: bigint;
  metaPayee?: string;
  simulated?: boolean;
}

export function formatFeedItem(
  item: FeedItem,
  t: TranslateFn,
  locale: LocaleCode,
): { badge: string; title: string; detail: string } {
  const p = item.payload;
  switch (p.type) {
    case "PaymentExecuted": {
      const parts = [t("audit.detail.mandate", { id: p.mandateId.toString() })];
      if (p.invoiceId) parts.push(t("audit.detail.invoice", { id: p.invoiceId.toString() }));
      parts.push(
        p.requestId
          ? t("audit.detail.approvedReq", { id: p.requestId.toString() })
          : t("audit.detail.autonomous"),
      );
      if (p.memo) parts.push(p.memo);
      return {
        badge: t("audit.badge.executed"),
        title: t("audit.ev.paid", { amount: formatTokenAmount(p.amount, locale), payee: p.payee }),
        detail: parts.join(" · "),
      };
    }
    case "PaymentEscalated":
      return {
        badge: t("audit.badge.escalated"),
        title: t("audit.ev.escalated", { amount: formatTokenAmount(p.amount, locale), payee: p.payee }),
        detail: [
          t("audit.detail.request", { id: p.requestId.toString() }),
          t("audit.detail.mandate", { id: p.mandateId.toString() }),
          p.reason === 0 ? t("audit.detail.aboveThreshold") : t("audit.detail.overBudget"),
        ].join(" · "),
      };
    case "RequestApproved":
      return {
        badge: t("audit.badge.approved"),
        title: t("audit.ev.approved", { id: p.requestId.toString() }),
        detail: t("audit.detail.signedBy", { addr: short(p.owner) }),
      };
    case "RequestRejected":
      return {
        badge: t("audit.badge.rejected"),
        title: t("audit.ev.rejected", { id: p.requestId.toString() }),
        detail: p.amount
          ? t("audit.detail.returnedToVault", { amount: formatTokenAmount(p.amount, locale) })
          : t("audit.detail.returnedGeneric"),
      };
    case "MandateCreated": {
      const label = p.labelKey ? t(p.labelKey) : p.label;
      const payeeText =
        p.payeeHandles && p.payeeHandles.length
          ? `${t("audit.detail.payeeCount", { count: p.payeeHandles.length })} (${p.payeeHandles.join(", ")})`
          : p.payeeCount > 0
            ? t("audit.detail.payeeCount", { count: p.payeeCount })
            : t("audit.detail.anyPayee");
      return {
        badge: t("audit.badge.mandate"),
        title: t("audit.ev.mandateGranted", { id: p.mandateId.toString(), label }),
        detail: t("audit.detail.mandateMeta", {
          agent: short(p.agent),
          date: formatDateUtc(p.expiresAt, locale),
          payees: payeeText,
        }),
      };
    }
    case "MandateRevoked":
      return {
        badge: t("audit.badge.revoked"),
        title: t("audit.ev.mandateRevoked", { id: p.mandateId.toString() }),
        detail: t("audit.detail.sessionDisabled", { owner: short(p.owner) }),
      };
    case "FrozenSet":
      return {
        badge: p.frozen ? t("audit.badge.frozen") : t("audit.badge.unfrozen"),
        title: p.frozen ? t("audit.ev.frozen") : t("audit.ev.unfrozen"),
        detail: t("audit.detail.owner", { addr: short(p.owner) }),
      };
    case "Deposited":
      return {
        badge: t("audit.badge.deposit"),
        title: t("audit.ev.deposited", { amount: formatTokenAmount(p.amount, locale) }),
        detail: t("audit.detail.owner", { addr: short(p.owner) }),
      };
    case "Withdrawn":
      return {
        badge: t("audit.badge.withdraw"),
        title: t("audit.ev.withdrawn", { amount: formatTokenAmount(p.amount, locale) }),
        detail: t("audit.detail.owner", { addr: short(p.owner) }),
      };
    case "InvoiceCreated": {
      const memoText = p.memoKey ? t(p.memoKey) : p.memo;
      return {
        badge: t("audit.badge.invoice"),
        title: t("audit.ev.invoiceCreated", {
          id: p.invoiceId.toString(),
          amount: formatTokenAmount(p.amount, locale),
          payee: p.payee,
        }),
        detail: t("audit.detail.billedTo", { addr: short(p.billTo), memo: memoText.slice(0, 72) }),
      };
    }
    case "InvoicePaid":
      return {
        badge: t("audit.badge.settled"),
        title: t("audit.ev.invoiceSettled", { id: p.invoiceId.toString() }),
        detail: `${formatTokenAmount(p.amount, locale)} tUSD8 → ${short(p.merchant)}`,
      };
    case "PayeeRegistered":
      return {
        badge: t("audit.badge.registered"),
        title: t("audit.ev.payeeRegistered", { handle: p.handle }),
        detail: `${p.displayName} · ${short(p.wallet)}`,
      };
    case "PayeeVerified":
      return {
        badge: p.verified ? t("audit.badge.verified") : t("audit.badge.unverified"),
        title: p.verified
          ? t("audit.ev.payeeVerified", { handle: p.handle })
          : t("audit.ev.payeeUnverified", { handle: p.handle }),
        detail: t("audit.detail.attestedBy", { addr: short(p.verifier) }),
      };
  }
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
      case "PaymentExecuted": {
        const payee = await handle(a.payeeId);
        items.push({
          ...base,
          kind: "ok",
          category: "payment",
          metaAmount: BigInt(a.amount),
          metaPayee: payee,
          payload: {
            type: "PaymentExecuted",
            mandateId: BigInt(a.mandateId),
            invoiceId: BigInt(a.invoiceId ?? 0),
            requestId: BigInt(a.requestId ?? 0),
            amount: BigInt(a.amount),
            payee,
            memo: a.memo ? String(a.memo) : undefined,
          },
        });
        break;
      }
      case "PaymentEscalated":
        items.push({
          ...base,
          kind: "warn",
          category: "approval",
          payload: {
            type: "PaymentEscalated",
            requestId: BigInt(a.requestId),
            mandateId: BigInt(a.mandateId),
            amount: BigInt(a.amount),
            payee: await handle(a.payeeId),
            reason: Number(a.reason),
          },
        });
        break;
      case "RequestApproved":
        items.push({
          ...base,
          kind: "info",
          category: "approval",
          payload: { type: "RequestApproved", requestId: BigInt(a.requestId), owner: String(a.owner) },
        });
        break;
      case "RequestRejected":
        items.push({
          ...base,
          kind: "danger",
          category: "approval",
          payload: { type: "RequestRejected", requestId: BigInt(a.requestId) },
        });
        break;
      case "MandateCreated":
        items.push({
          ...base,
          kind: "info",
          category: "mandate",
          payload: {
            type: "MandateCreated",
            mandateId: BigInt(a.mandateId),
            label: String(a.label),
            agent: String(a.agent),
            expiresAt: BigInt(a.expiresAt),
            payeeCount: (a.allowedPayees ?? []).length,
          },
        });
        break;
      case "MandateRevoked":
        items.push({
          ...base,
          kind: "danger",
          category: "mandate",
          payload: { type: "MandateRevoked", mandateId: BigInt(a.mandateId), owner: String(a.owner) },
        });
        break;
      case "FrozenSet":
        items.push({
          ...base,
          kind: a.frozen ? "danger" : "info",
          category: "vault",
          payload: { type: "FrozenSet", frozen: Boolean(a.frozen), owner: String(a.owner) },
        });
        break;
      case "Deposited":
        items.push({
          ...base,
          kind: "info",
          category: "vault",
          payload: { type: "Deposited", amount: BigInt(a.amount), owner: String(a.owner) },
        });
        break;
      case "Withdrawn":
        items.push({
          ...base,
          kind: "info",
          category: "vault",
          payload: { type: "Withdrawn", amount: BigInt(a.amount), owner: String(a.owner) },
        });
        break;
      case "InvoiceCreated":
        items.push({
          ...base,
          kind: "info",
          category: "invoice",
          payload: {
            type: "InvoiceCreated",
            invoiceId: BigInt(a.id),
            amount: BigInt(a.amount),
            payee: await handle(a.payeeId),
            billTo: String(a.billTo),
            memo: String(a.memo ?? ""),
          },
        });
        break;
      case "InvoicePaid":
        items.push({
          ...base,
          kind: "ok",
          category: "invoice",
          payload: {
            type: "InvoicePaid",
            invoiceId: BigInt(a.id),
            amount: BigInt(a.amount),
            merchant: String(a.merchant),
          },
        });
        break;
      case "PayeeRegistered":
        items.push({
          ...base,
          kind: "info",
          category: "payee",
          payload: {
            type: "PayeeRegistered",
            handle: String(a.handle),
            displayName: String(a.displayName),
            wallet: String(a.wallet),
          },
        });
        break;
      case "PayeeVerified":
        items.push({
          ...base,
          kind: a.verified ? "ok" : "danger",
          category: "payee",
          payload: {
            type: "PayeeVerified",
            handle: await handle(a.handleId),
            verified: Boolean(a.verified),
            verifier: String(a.verifier),
          },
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
      out.push({
        ...inv,
        id: i,
        payee: await getPayee(inv.payeeId),
        memo: await memoOf(i),
        memoKey: undefined as MessageKey | undefined,
      });
    }
  }
  return out;
}
export type InvoiceRow = Awaited<ReturnType<typeof openInvoicesFor>>[number];
