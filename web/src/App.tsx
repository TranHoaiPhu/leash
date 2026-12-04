import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { erc20Abi, isAddress, parseUnits, type Address, type Hex, type WalletClient } from "viem";
import { invoiceBookAbi, mandateVaultAbi, payeeRegistryAbi } from "../../shared/abi.ts";
import { explainError } from "../../shared/errors.ts";
import { addrUrl, chain, deployment as dep, isAevum, publicClient as pc, txUrl } from "./config.ts";
import { fmt, forgetPayee, handleId, isSuspicious, loadFeed, loadMerchant, loadOwner, openInvoicesFor, short, type FeedItem, type OwnerState } from "./data.ts";
import { connect } from "./wallet.ts";

type Toast = { id: number; label: string; state: "pending" | "ok" | "err"; hash?: Hex; msg?: string };
type Tab = "owner" | "merchant" | "audit";
const usd = (s: string) => parseUnits(s || "0", 6);

export function App() {
  const [wallet, setWallet] = useState<WalletClient>();
  const [me, setMe] = useState<Address>();
  const [tab, setTab] = useState<Tab>("owner");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    const t = setInterval(refresh, 12_000);
    return () => clearInterval(t);
  }, [refresh]);

  /** Every write: simulate (plain-language revert reasons) → sign → wait → explorer link. */
  const send = useCallback(
    async (label: string, req: { address: Address; abi: any; functionName: string; args: any[] }) => {
      if (!wallet || !me) return alert("Connect your wallet first.");
      const id = Date.now() + Math.random();
      const upd = (p: Partial<Toast>) => setToasts((ts) => ts.map((t) => (t.id === id ? { ...t, ...p } : t)));
      setToasts((ts) => [{ id, label, state: "pending" } as Toast, ...ts].slice(0, 5));
      try {
        const { request } = await pc.simulateContract({ ...req, account: me } as any);
        const hash = await wallet.writeContract({ ...(request as any), account: me, chain });
        upd({ hash, msg: "Waiting for confirmation…" });
        const r = await pc.waitForTransactionReceipt({ hash, timeout: 120_000 });
        upd(r.status === "success" ? { state: "ok", msg: "Confirmed on-chain" } : { state: "err", msg: "Reverted" });
        refresh();
        return r.status === "success";
      } catch (e) {
        upd({ state: "err", msg: explainError(e) });
        return false;
      }
    },
    [wallet, me, refresh],
  );

  if (!dep)
    return (
      <div className="wrap">
        <header>
          <div className="brand">
            <span className="logo">🦮</span>
            <div>
              <h1>Leash</h1>
              <p className="tag">Spending mandates for AI agents · tUSD8 on QDay Aevum</p>
            </div>
          </div>
        </header>
        <section className="hero card">
          <h2>Let your agent pay bills — on a leash.</h2>
          <p>
            Give an AI agent a <b>session key</b> that can only spend from your vault within a <b>per-payment cap</b>, a <b>daily budget</b>, an <b>expiry</b> and a <b>payee allowlist</b>.
            Bigger payments wait for your approval. Every payee is checked against an on-chain <b>Confirmation-of-Payee</b> registry. One click revokes everything.
          </p>
          <ol className="steps">
            <li><b>Fund</b> the vault with tUSD8</li>
            <li><b>Grant</b> a mandate to your agent's key</li>
            <li><b>Watch</b> it pay; approve anything unusual</li>
          </ol>
        </section>
        <section className="card">
          <h3>Live Aevum demo</h3>
          <p>
            The contracts, tests and UI are in this repo. Settlement on QDay Aevum Testnet is waiting on faucet tQDAY for the deployer, so this preview shows the local end-to-end run (same flow the judges will see once the contracts are on chain 44005).
          </p>
          <p className="muted">Clone the repo and run <code>bash scripts/demo-local.sh</code> to reproduce it in about 15 seconds, or <code>bash scripts/dev-local.sh</code> and <code>VITE_CHAIN_ID=31337 npm -w web run dev</code> to click through the console yourself.</p>
        </section>
        <section className="card wide">
          <h3>Owner console — approval inbox, caps, revoke</h3>
          <img className="shot" src="./screenshots/02-owner.png" alt="Owner console with a pending 3 tUSD8 approval, mandate caps, and a prompt-injection invoice flagged in red" />
        </section>
        <section className="card wide">
          <h3>On-chain audit trail</h3>
          <img className="shot" src="./screenshots/04-audit.png" alt="Audit trail rebuilt from chain logs: payments, escalations, approvals, mandate grant" />
        </section>
        <section className="card wide">
          <h3>Mobile layout</h3>
          <img className="shot shot-narrow" src="./screenshots/05-mobile.png" alt="Leash owner console on a phone-sized screen" />
        </section>
      </div>
    );

  return (
    <div className="wrap">
      <header>
        <div className="brand">
          <span className="logo">🦮</span>
          <div>
            <h1>Leash</h1>
            <p className="tag">Spending mandates for AI agents · tUSD8 on QDay Aevum</p>
          </div>
        </div>
        <div className="right">
          <span className={`net ${isAevum ? "aevum" : "local"}`}>● {chain.name}</span>
          {me ? (
            <span className="addr">{short(me)}</span>
          ) : (
            <button
              className="primary"
              onClick={async () => {
                try {
                  const c = await connect();
                  setWallet(c.wallet);
                  setMe(c.address);
                } catch (e) {
                  alert(explainError(e));
                }
              }}
            >
              Connect wallet
            </button>
          )}
        </div>
      </header>

      <section className="hero card">
        <h2>Let your agent pay bills — on a leash.</h2>
        <p>
          Give an AI agent a <b>session key</b> that can only spend from your vault within a <b>per-payment cap</b>, a <b>daily budget</b>, an <b>expiry</b> and a <b>payee allowlist</b>.
          Bigger payments wait for your approval. Every payee is checked against an on-chain <b>Confirmation-of-Payee</b> registry. One click revokes everything.
        </p>
        <ol className="steps">
          <li><b>Fund</b> the vault with tUSD8</li>
          <li><b>Grant</b> a mandate to your agent's key</li>
          <li><b>Watch</b> it pay; approve anything unusual</li>
        </ol>
      </section>

      <nav className="tabs">
        {(["owner", "merchant", "audit"] as Tab[]).map((t) => (
          <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>
            {t === "owner" ? "👤 Owner console" : t === "merchant" ? "🏪 Merchant" : "🧾 Audit trail"}
          </button>
        ))}
      </nav>

      {tab === "owner" && <Owner me={me} send={send} tick={tick} />}
      {tab === "merchant" && <Merchant me={me} send={send} tick={tick} />}
      {tab === "audit" && <Audit tick={tick} />}

      <footer>
        Contracts: <Addr a={dep.vault} label="MandateVault" /> · <Addr a={dep.invoiceBook} label="InvoiceBook" /> · <Addr a={dep.registry} label="PayeeRegistry" /> · <Addr a={dep.token} label="tUSD8" />
      </footer>

      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.state}`}>
            <b>{t.state === "pending" ? "⏳" : t.state === "ok" ? "✅" : "⚠️"} {t.label}</b>
            {t.msg && <div>{t.msg}</div>}
            {t.hash && <TxLink hash={t.hash} />}
            {t.state !== "pending" && <button className="x" onClick={() => setToasts((ts) => ts.filter((x) => x.id !== t.id))}>×</button>}
          </div>
        ))}
      </div>
    </div>
  );
}

type Send = (label: string, req: { address: Address; abi: any; functionName: string; args: any[] }) => Promise<boolean | void>;

function Addr({ a, label }: { a: string; label?: string }) {
  const u = addrUrl(a);
  return u ? <a href={u} target="_blank" rel="noreferrer">{label ?? short(a)}</a> : <code title={a}>{label ?? short(a)}</code>;
}
function TxLink({ hash }: { hash: string }) {
  const u = txUrl(hash);
  return u ? <a href={u} target="_blank" rel="noreferrer">View on explorer ↗</a> : <code>{short(hash)}</code>;
}
function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
const NeedWallet = () => <p className="card muted">Connect your wallet to manage your vault. The audit trail is public and works without a wallet.</p>;

// ------------------------------------------------------------------ owner

function Owner({ me, send, tick }: { me?: Address; send: Send; tick: number }) {
  const [s, setS] = useState<OwnerState>();
  const [err, setErr] = useState<string>();
  useEffect(() => {
    if (!me) return;
    loadOwner(me).then(setS, (e) => setErr(explainError(e)));
  }, [me, tick]);
  if (!me) return <NeedWallet />;
  if (!s) return <p className="card muted">{err ?? "Loading your vault…"}</p>;
  const pending = s.requests.filter((r) => r.status === 1);
  return (
    <div className="grid">
      <Vault s={s} send={send} />
      <section className="card">
        <h3>🙋 Approval inbox {pending.length > 0 && <span className="badge warn">{pending.length}</span>}</h3>
        {pending.length === 0 && <p className="muted">Nothing waiting. Payments above a mandate's auto-pay threshold or over its budget land here.</p>}
        {pending.map((r) => (
          <div key={String(r.id)} className="req">
            <div>
              <b>{fmt(r.amount)} tUSD8</b> → <b>{r.payee.displayName}</b> <code>{r.payee.handle}</code> {r.payee.verified ? <span className="badge ok">verified payee</span> : <span className="badge danger">unverified</span>}
              <div className="muted">
                Request #{String(r.id)} · mandate #{String(r.mandateId)} · {r.reason === 0 ? "above auto-pay threshold" : "over period budget"}
                {r.invoice && ` · invoice #${r.invoiceId}`} · payee wallet <Addr a={r.payee.wallet} />
              </div>
              {r.memo && <div className={`memo ${isSuspicious(r.memo) ? "sus" : ""}`}>{isSuspicious(r.memo) && "⚠️ suspicious wording · "}Memo (untrusted): “{r.memo}”</div>}
            </div>
            <div className="row">
              <button className="primary" onClick={() => send(`Approve ${fmt(r.amount)} tUSD8 to ${r.payee.handle}`, { address: dep!.vault, abi: mandateVaultAbi, functionName: "approveRequest", args: [r.id] })}>Approve & pay</button>
              <button onClick={() => send(`Reject request #${r.id}`, { address: dep!.vault, abi: mandateVaultAbi, functionName: "rejectRequest", args: [r.id] })}>Reject</button>
            </div>
          </div>
        ))}
      </section>
      <section className="card wide">
        <h3>🔑 Agent mandates</h3>
        {s.mandates.length === 0 && <p className="muted">No mandates yet — create one below.</p>}
        <div className="mandates">
          {s.mandates.map((m) => {
            const used = m.periodBudget - m.remaining;
            const pct = Number((used * 100n) / (m.periodBudget || 1n));
            const status = m.revoked ? "revoked" : !m.active ? (s.frozen ? "frozen" : "expired") : "active";
            return (
              <div key={String(m.id)} className={`mandate ${status}`}>
                <div className="row between">
                  <b>#{String(m.id)} {m.label}</b>
                  <span className={`badge ${status === "active" ? "ok" : "danger"}`}>{status}</span>
                </div>
                <div className="muted">agent <Addr a={m.agent} /> · expires {new Date(Number(m.expiresAt) * 1000).toLocaleString()}</div>
                <div className="bar" title={`${fmt(used)} of ${fmt(m.periodBudget)} used this period`}>
                  <i style={{ width: `${Math.min(100, pct)}%` }} />
                </div>
                <div className="kv">
                  <span>Budget left</span><b>{fmt(m.remaining)} / {fmt(m.periodBudget)} per {Number(m.periodLength) / 3600}h</b>
                  <span>Auto-pay up to</span><b>{fmt(m.approvalThreshold)}</b>
                  <span>Hard cap / payment</span><b>{fmt(m.perTxCap)}</b>
                  <span>Payees</span><b>{m.restricted ? "allowlist only" : "any"}{m.verifiedPayeesOnly ? " · verified only" : ""}</b>
                  <span>Spent total</span><b>{fmt(m.totalSpent)} tUSD8</b>
                </div>
                {!m.revoked && (
                  <button className="danger" onClick={() => send(`Revoke mandate #${m.id}`, { address: dep!.vault, abi: mandateVaultAbi, functionName: "revokeMandate", args: [m.id] })}>
                    Revoke now
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <NewMandate me={me} send={send} />
      </section>
      <BillsToMe me={me} tick={tick} />
    </div>
  );
}

function Vault({ s, send }: { s: OwnerState; send: Send }) {
  const [amt, setAmt] = useState("5");
  const dep_ = dep!;
  return (
    <section className="card">
      <h3>🏦 Vault</h3>
      <div className="big">{fmt(s.available)} <small>tUSD8 available</small></div>
      <div className="muted">{fmt(s.reserved)} reserved for pending approvals · {fmt(s.walletBal)} in your wallet</div>
      <div className="row">
        <input value={amt} onChange={(e) => setAmt(e.target.value)} inputMode="decimal" aria-label="amount" />
        <button
          className="primary"
          onClick={async () => {
            const v = usd(amt);
            if (s.allowance < v && !(await send(`Allow vault to take ${amt} tUSD8`, { address: dep_.token, abi: erc20Abi, functionName: "approve", args: [dep_.vault, v] }))) return;
            await send(`Deposit ${amt} tUSD8`, { address: dep_.vault, abi: mandateVaultAbi, functionName: "deposit", args: [v] });
          }}
        >
          Deposit
        </button>
        <button onClick={() => send(`Withdraw ${amt} tUSD8`, { address: dep_.vault, abi: mandateVaultAbi, functionName: "withdraw", args: [usd(amt)] })}>Withdraw</button>
      </div>
      {isAevum && s.walletBal === 0n && (
        <p className="hint">
          Need test tokens? Claim tQDAY + tUSD8 at <a href="https://faucet.qday.info/en" target="_blank" rel="noreferrer">faucet.qday.info</a>.
        </p>
      )}
      <hr />
      <div className="row between">
        <div>
          <b>Emergency stop</b>
          <div className="muted">Freezes every agent acting for you, instantly.</div>
        </div>
        <button className={s.frozen ? "primary" : "danger"} onClick={() => send(s.frozen ? "Unfreeze agents" : "Freeze all agents", { address: dep_.vault, abi: mandateVaultAbi, functionName: "setFrozen", args: [!s.frozen] })}>
          {s.frozen ? "Unfreeze" : "❄️ Freeze all"}
        </button>
      </div>
    </section>
  );
}

function NewMandate({ me, send }: { me: Address; send: Send }) {
  const [f, setF] = useState({ agent: "", label: "Ops bill-pay agent", perTx: "4", budget: "6", hours: "24", threshold: "2", days: "30", verified: true, payees: "acme-cloud, gpu-minutes" });
  const set = (k: keyof typeof f) => (e: any) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const problems = useMemo(() => {
    const p: string[] = [];
    if (!isAddress(f.agent)) p.push("Agent must be a 0x address (the agent's session key — run `npm -w agent run keygen`).");
    else if (f.agent.toLowerCase() === me.toLowerCase()) p.push("Use a separate key for the agent, not your own wallet.");
    if (Number(f.threshold) > Number(f.perTx)) p.push("Auto-pay threshold must be ≤ the hard cap.");
    if (Number(f.budget) < Number(f.perTx)) p.push("Budget must be ≥ the hard cap.");
    if (Number(f.days) > 90 || Number(f.days) <= 0) p.push("Expiry must be 1–90 days.");
    return p;
  }, [f, me]);
  return (
    <details className="new">
      <summary>➕ Grant a new mandate</summary>
      <div className="form">
        <Field label="Agent session key" hint="Address only. The agent's key never holds funds."><input value={f.agent} onChange={set("agent")} placeholder="0x…" /></Field>
        <Field label="Label"><input value={f.label} onChange={set("label")} /></Field>
        <Field label="Auto-pay up to (tUSD8)" hint="Above this, you approve."><input value={f.threshold} onChange={set("threshold")} /></Field>
        <Field label="Hard cap per payment"><input value={f.perTx} onChange={set("perTx")} /></Field>
        <Field label="Budget per period"><input value={f.budget} onChange={set("budget")} /></Field>
        <Field label="Period (hours)"><input value={f.hours} onChange={set("hours")} /></Field>
        <Field label="Expires in (days, ≤ 90)"><input value={f.days} onChange={set("days")} /></Field>
        <Field label="Allowed payees" hint="Comma-separated handles. Empty = any registered payee."><input value={f.payees} onChange={set("payees")} /></Field>
        <label className="check"><input type="checkbox" checked={f.verified} onChange={set("verified")} /> Only verified payees</label>
      </div>
      {problems.map((p) => <p key={p} className="err">{p}</p>)}
      <button
        className="primary"
        disabled={problems.length > 0}
        onClick={async () => {
          const block = await pc.getBlock();
          const payees = f.payees.split(",").map((x) => x.trim()).filter(Boolean).map(handleId);
          await send(`Grant mandate "${f.label}"`, {
            address: dep!.vault,
            abi: mandateVaultAbi,
            functionName: "createMandate",
            args: [
              { agent: f.agent as Address, perTxCap: usd(f.perTx), periodBudget: usd(f.budget), periodLength: BigInt(Math.round(Number(f.hours) * 3600)), expiresAt: block.timestamp + BigInt(Math.round(Number(f.days) * 86400)), approvalThreshold: usd(f.threshold), verifiedPayeesOnly: f.verified, label: f.label },
              payees,
            ],
          });
        }}
      >
        Review & sign
      </button>
    </details>
  );
}

function BillsToMe({ me, tick }: { me: Address; tick: number }) {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof openInvoicesFor>>>([]);
  useEffect(() => {
    openInvoicesFor(me).then((r) => setRows(r.filter((x) => x.billTo.toLowerCase() === me.toLowerCase())), () => {});
  }, [me, tick]);
  return (
    <section className="card wide">
      <h3>📥 Invoices billed to you</h3>
      {rows.length === 0 && <p className="muted">No invoices yet.</p>}
      <table>
        <tbody>
          {rows.map((r) => (
            <tr key={String(r.id)}>
              <td>#{String(r.id)}</td>
              <td><code>{r.payee.handle}</code> {r.payee.verified ? "✓" : <span className="badge danger">unverified</span>}</td>
              <td className={`memo-cell ${isSuspicious(r.memo) ? "sus" : ""}`}>{isSuspicious(r.memo) ? "⚠️ " : ""}{r.memo}</td>
              <td>{fmt(r.amount)} tUSD8</td>
              <td><span className={`badge ${r.status === 2 ? "ok" : r.status === 1 ? "warn" : ""}`}>{["", "open", "paid", "cancelled"][r.status]}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

// ------------------------------------------------------------------ merchant

function Merchant({ me, send, tick }: { me?: Address; send: Send; tick: number }) {
  const [m, setM] = useState<Awaited<ReturnType<typeof loadMerchant>>>();
  const [reg, setReg] = useState({ handle: "", name: "", uri: "" });
  const [inv, setInv] = useState({ billTo: "", amount: "1.5", days: "14", memo: "" });
  useEffect(() => {
    if (me) loadMerchant(me).then(setM, () => {});
  }, [me, tick]);
  if (!me) return <NeedWallet />;
  if (!m) return <p className="card muted">Loading…</p>;
  if (!m.payee)
    return (
      <section className="card">
        <h3>Register as a payee</h3>
        <p className="muted">Your handle is how payers and agents confirm they are paying <i>you</i>. 3–32 chars: a–z, 0–9, dash. A verifier can then attest your identity.</p>
        <div className="form">
          <Field label="Handle"><input value={reg.handle} onChange={(e) => setReg({ ...reg, handle: e.target.value.toLowerCase() })} placeholder="acme-cloud" /></Field>
          <Field label="Display name"><input value={reg.name} onChange={(e) => setReg({ ...reg, name: e.target.value })} placeholder="Acme Cloud Ltd" /></Field>
          <Field label="Metadata URL (optional)"><input value={reg.uri} onChange={(e) => setReg({ ...reg, uri: e.target.value })} /></Field>
        </div>
        <button className="primary" onClick={() => { forgetPayee(handleId(reg.handle)); send(`Register "${reg.handle}"`, { address: dep!.registry, abi: payeeRegistryAbi, functionName: "register", args: [reg.handle, reg.name, reg.uri] }); }}>Register</button>
      </section>
    );
  return (
    <div className="grid">
      <section className="card">
        <h3>🏪 {m.payee.displayName}</h3>
        <p><code>{m.payee.handle}</code> {m.payee.verified ? <span className="badge ok">verified</span> : <span className="badge warn">awaiting verification</span>}</p>
        <p className="muted">Agents with a verified-only mandate can pay you once a verifier attests your handle.</p>
      </section>
      <section className="card">
        <h3>New invoice</h3>
        <div className="form">
          <Field label="Bill to (payer address)"><input value={inv.billTo} onChange={(e) => setInv({ ...inv, billTo: e.target.value })} placeholder="0x…" /></Field>
          <Field label="Amount (tUSD8)"><input value={inv.amount} onChange={(e) => setInv({ ...inv, amount: e.target.value })} /></Field>
          <Field label="Due in (days)"><input value={inv.days} onChange={(e) => setInv({ ...inv, days: e.target.value })} /></Field>
          <Field label="Memo" hint="Public on-chain. Agents treat it as untrusted text."><input value={inv.memo} onChange={(e) => setInv({ ...inv, memo: e.target.value })} /></Field>
        </div>
        <button
          className="primary"
          disabled={!isAddress(inv.billTo)}
          onClick={() => send(`Invoice ${inv.amount} tUSD8`, { address: dep!.invoiceBook, abi: invoiceBookAbi, functionName: "createInvoice", args: [inv.billTo, usd(inv.amount), BigInt(Math.floor(Date.now() / 1000) + Number(inv.days) * 86400), inv.memo] })}
        >
          Issue invoice
        </button>
      </section>
    </div>
  );
}

// ------------------------------------------------------------------ audit

function Audit({ tick }: { tick: number }) {
  const [items, setItems] = useState<FeedItem[]>();
  const [err, setErr] = useState<string>();
  useEffect(() => {
    loadFeed().then(setItems, (e) => setErr(explainError(e)));
  }, [tick]);
  return (
    <section className="card">
      <h3>🧾 On-chain audit trail</h3>
      <p className="muted">Read straight from {chain.name} event logs — every mandate, payment, escalation, approval and revocation.</p>
      {err && <p className="err">{err}</p>}
      {!items && !err && <p className="muted">Loading events…</p>}
      <ul className="feed">
        {items?.map((i) => (
          <li key={i.key} className={i.kind}>
            <div><b>{i.title}</b><div className="muted">{i.detail}</div></div>
            <div className="meta">block {String(i.block)} · <TxLink hash={i.tx} /></div>
          </li>
        ))}
      </ul>
    </section>
  );
}
