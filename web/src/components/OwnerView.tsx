import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  CheckCircle2,
  Inbox,
  KeyRound,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  X,
  XCircle,
} from "lucide-react";
import { erc20Abi, isAddress, parseUnits, type Address } from "viem";
import { mandateVaultAbi } from "../../../shared/abi.ts";
import { deployment as dep, isAevum, publicClient as pc } from "../config.ts";
import { fmtUsd, handleId, isSuspicious, short, type InvoiceRow, type OwnerState } from "../data.ts";
import { AddressChip, EmptyState, Field, SkeletonRows, StatusTag } from "./Primitives.tsx";

export type SendFn = (
  label: string,
  req: { address: Address; abi: any; functionName: string; args: any[]; meta?: Record<string, unknown> },
) => Promise<boolean | void>;

const usd = (s: string) => {
  const cleaned = s.trim();
  if (!cleaned || Number.isNaN(Number(cleaned)) || Number(cleaned) < 0) return 0n;
  try {
    return parseUnits(cleaned, 6);
  } catch {
    return 0n;
  }
};

function formatExpiry(sec: bigint): string {
  const d = new Date(Number(sec) * 1000);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export function OwnerView({
  me,
  state,
  invoices,
  loading,
  error,
  isDemo,
  isReadOnly,
  send,
  onOpenInvoices,
  onRefresh,
  onConnect,
}: {
  me: Address;
  state?: OwnerState;
  invoices: InvoiceRow[];
  loading: boolean;
  error?: string;
  isDemo: boolean;
  isReadOnly: boolean;
  send: SendFn;
  onOpenInvoices: () => void;
  onRefresh: () => void;
  onConnect: () => void;
}) {
  const [showNewMandate, setShowNewMandate] = useState(false);

  if (loading && !state) {
    return (
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Loading vault state</h2>
            <p className="panel-sub">Reading balances, mandates, and pending approvals from chain…</p>
          </div>
        </div>
        <SkeletonRows count={5} />
      </div>
    );
  }

  if (error && !state) {
    return (
      <div className="panel">
        <EmptyState
          icon={<AlertTriangle size={18} strokeWidth={1.8} />}
          title="Unable to load vault data"
          description={error}
          action={
            <button type="button" className="btn btn-secondary" onClick={onRefresh}>
              Retry
            </button>
          }
        />
      </div>
    );
  }

  if (!state) return null;

  const pending = state.requests.filter((r) => r.status === 1);
  const activeMandates = state.mandates.filter((m) => m.active && !m.revoked);
  const myInvoices = invoices.filter((x) => x.billTo.toLowerCase() === me.toLowerCase());
  const flaggedCount = myInvoices.filter((x) => isSuspicious(x.memo) || !x.payee.verified).length;
  const vaultAddr = dep?.vault ?? ("0x0000000000000000000000000000000000000000" as Address);

  return (
    <div className="console-stack">
      {/* Emergency frozen alert */}
      {state.frozen && (
        <div className="alert-banner alert-danger" role="alert">
          <div className="alert-banner-copy">
            <Snowflake size={16} strokeWidth={2} />
            <div>
              <strong>Emergency freeze active.</strong> MandateVault is rejecting every agent transaction for your address until unfrozen.
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={isReadOnly}
            onClick={() =>
              send("Unfreeze all agents", {
                address: vaultAddr,
                abi: mandateVaultAbi,
                functionName: "setFrozen",
                args: [false],
              })
            }
          >
            Unfreeze agents
          </button>
        </div>
      )}

      {/* 4-column Treasury KPI strip */}
      <section className="kpi-strip" aria-label="Vault summary">
        <div className="kpi-cell">
          <div className="kpi-label">Available in vault</div>
          <div className="kpi-value tabular">
            {fmtUsd(state.available)} <span className="kpi-unit">tUSD8</span>
          </div>
          <div className="kpi-meta">Spendable within active mandates</div>
        </div>
        <div className="kpi-cell">
          <div className="kpi-label">Reserved for approvals</div>
          <div className="kpi-value tabular">
            {fmtUsd(state.reserved)} <span className="kpi-unit">tUSD8</span>
          </div>
          <div className="kpi-meta">
            {pending.length === 0 ? "No funds locked" : `Locked by ${pending.length} pending request${pending.length > 1 ? "s" : ""}`}
          </div>
        </div>
        <div className="kpi-cell">
          <div className="kpi-label">Connected wallet</div>
          <div className="kpi-value tabular">
            {fmtUsd(state.walletBal)} <span className="kpi-unit">tUSD8</span>
          </div>
          <div className="kpi-meta mono">{short(me)}</div>
        </div>
        <div className="kpi-cell">
          <div className="kpi-label">Vault status</div>
          <div className="kpi-status-row">
            {state.frozen ? (
              <StatusTag tone="danger">Frozen</StatusTag>
            ) : activeMandates.length > 0 ? (
              <StatusTag tone="success">Active</StatusTag>
            ) : (
              <StatusTag tone="neutral">Idle</StatusTag>
            )}
          </div>
          <div className="kpi-meta">
            {activeMandates.length} active mandate{activeMandates.length === 1 ? "" : "s"} · {pending.length} pending
          </div>
        </div>
      </section>

      {/* Primary 2-column split: Vault Controls + Approval Inbox */}
      <div className="two-col">
        <VaultPanel state={state} isReadOnly={isReadOnly} isDemo={isDemo} send={send} onConnect={onConnect} />

        {/* Approval Inbox */}
        <section className="panel" aria-labelledby="approvals-heading">
          <div className="panel-head">
            <div>
              <h2 id="approvals-heading" className="panel-title">
                Approval inbox
                {pending.length > 0 ? (
                  <StatusTag tone="warning" dot={false}>
                    {pending.length} pending
                  </StatusTag>
                ) : (
                  <StatusTag tone="neutral" dot={false}>
                    0 pending
                  </StatusTag>
                )}
              </h2>
              <p className="panel-sub">Payments over auto-pay threshold or period budget pause here with funds reserved.</p>
            </div>
          </div>

          {pending.length === 0 ? (
            <EmptyState
              icon={<Inbox size={18} strokeWidth={1.7} />}
              title="No pending approvals"
              description="Autonomous payments under your threshold settle directly. Unusual bills or budget overflows queue here for your signature."
            />
          ) : (
            <div className="req-list">
              {pending.map((r) => {
                const sus = isSuspicious(r.memo);
                return (
                  <article key={String(r.id)} className="req-card">
                    <div className="req-top">
                      <div className="req-amount tabular">
                        {fmtUsd(r.amount)} <span>tUSD8</span>
                      </div>
                      <StatusTag tone="warning">
                        {r.reason === 0 ? "Above auto-pay threshold" : "Over period budget"}
                      </StatusTag>
                    </div>

                    <div className="req-payee-row">
                      <span className="req-payee-name">{r.payee.displayName || r.payee.handle}</span>
                      <span className="code-chip">{r.payee.handle}</span>
                      {r.payee.verified ? (
                        <StatusTag tone="success" dot={false}>
                          <ShieldCheck size={12} strokeWidth={2.2} />
                          Verified payee
                        </StatusTag>
                      ) : (
                        <StatusTag tone="danger" dot={false}>
                          <ShieldAlert size={12} strokeWidth={2.2} />
                          Unverified
                        </StatusTag>
                      )}
                    </div>

                    <div className="req-meta">
                      <span>Request #{String(r.id)}</span>
                      <span className="sep">·</span>
                      <span>Mandate #{String(r.mandateId)}</span>
                      {r.invoice && (
                        <>
                          <span className="sep">·</span>
                          <span>Invoice #{String(r.invoiceId)}</span>
                        </>
                      )}
                      <span className="sep">·</span>
                      <span className="req-wallet">
                        Payee wallet <AddressChip address={r.payee.wallet} simulated={isDemo} />
                      </span>
                    </div>

                    {r.memo && (
                      <div className={`memo-box ${sus ? "memo-box-danger" : ""}`}>
                        <div className="memo-box-head">
                          {sus ? (
                            <>
                              <AlertTriangle size={12} strokeWidth={2.2} />
                              <span>Flagged memo — prompt-injection pattern detected (untrusted)</span>
                            </>
                          ) : (
                            <span>Invoice memo · untrusted input</span>
                          )}
                        </div>
                        <p className="memo-box-text">“{r.memo}”</p>
                      </div>
                    )}

                    <div className="req-actions">
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={isReadOnly}
                        onClick={() =>
                          send(`Approve ${fmtUsd(r.amount)} tUSD8 to ${r.payee.handle}`, {
                            address: vaultAddr,
                            abi: mandateVaultAbi,
                            functionName: "approveRequest",
                            args: [r.id],
                          })
                        }
                      >
                        <CheckCircle2 size={14} strokeWidth={2} />
                        Approve &amp; pay
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={isReadOnly}
                        onClick={() =>
                          send(`Reject request #${r.id}`, {
                            address: vaultAddr,
                            abi: mandateVaultAbi,
                            functionName: "rejectRequest",
                            args: [r.id],
                          })
                        }
                      >
                        <XCircle size={14} strokeWidth={1.9} />
                        Reject &amp; refund
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Agent Mandates Section */}
      <section className="panel" aria-labelledby="mandates-heading">
        <div className="panel-head">
          <div>
            <h2 id="mandates-heading" className="panel-title">
              <KeyRound size={16} strokeWidth={1.9} className="panel-title-icon" />
              Agent mandates
              <StatusTag tone="neutral" dot={false}>
                {state.mandates.length}
              </StatusTag>
            </h2>
            <p className="panel-sub">Scoped session keys authorized to draw from your vault under strict on-chain rules.</p>
          </div>
          <button
            type="button"
            className={`btn ${showNewMandate ? "btn-secondary" : "btn-primary"} btn-sm`}
            onClick={() => setShowNewMandate((v) => !v)}
          >
            {showNewMandate ? (
              <>
                <X size={14} strokeWidth={2} />
                Close form
              </>
            ) : (
              <>
                <Plus size={14} strokeWidth={2} />
                Grant mandate
              </>
            )}
          </button>
        </div>

        {showNewMandate && (
          <NewMandateForm
            me={me}
            isDemo={isDemo}
            isReadOnly={isReadOnly}
            send={send}
            onCreated={() => setShowNewMandate(false)}
          />
        )}

        {state.mandates.length === 0 ? (
          <EmptyState
            icon={<KeyRound size={18} strokeWidth={1.7} />}
            title="No agent mandates yet"
            description="Grant a scoped session key with per-tx caps, a rolling budget, an expiry, and a verified payee allowlist."
            action={
              !showNewMandate ? (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowNewMandate(true)}>
                  <Plus size={14} strokeWidth={2} />
                  Grant first mandate
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="mandate-list">
            {state.mandates.map((m) => {
              const used = m.periodBudget > m.remaining ? m.periodBudget - m.remaining : 0n;
              const pct = Number((used * 100n) / (m.periodBudget || 1n));
              const status: "active" | "revoked" | "frozen" | "expired" = m.revoked
                ? "revoked"
                : !m.active
                  ? state.frozen
                    ? "frozen"
                    : "expired"
                  : "active";
              const statusLabel = status[0].toUpperCase() + status.slice(1);
              const barTone = pct >= 100 ? "bar-danger" : pct >= 78 ? "bar-warn" : "bar-ok";
              const periodHours = Number(m.periodLength) / 3600;

              return (
                <article key={String(m.id)} className={`mandate-card mandate-${status}`}>
                  <div className="mandate-head">
                    <div className="mandate-title-group">
                      <div className="mandate-title-line">
                        <span className="mandate-id mono">#{String(m.id)}</span>
                        <h3 className="mandate-name">{m.label}</h3>
                        <StatusTag tone={status === "active" ? "success" : status === "expired" ? "neutral" : "danger"}>
                          {statusLabel}
                        </StatusTag>
                      </div>
                      <div className="mandate-sub">
                        <span>Session key</span>
                        <AddressChip address={m.agent} simulated={isDemo} />
                        <span className="sep">·</span>
                        <span className="mono-soft">0 tUSD8 held</span>
                        <span className="sep">·</span>
                        <span>Expires {formatExpiry(m.expiresAt)}</span>
                      </div>
                    </div>

                    {!m.revoked && (
                      <button
                        type="button"
                        className="btn btn-danger-outline btn-sm"
                        disabled={isReadOnly}
                        onClick={() =>
                          send(`Revoke mandate #${m.id}`, {
                            address: vaultAddr,
                            abi: mandateVaultAbi,
                            functionName: "revokeMandate",
                            args: [m.id],
                          })
                        }
                      >
                        Revoke mandate
                      </button>
                    )}
                  </div>

                  {/* Rolling budget progress */}
                  <div className="budget-block">
                    <div className="budget-labels">
                      <span>Rolling {periodHours}h budget utilization</span>
                      <span className="tabular">
                        <strong>{fmtUsd(used)}</strong> / {fmtUsd(m.periodBudget)} tUSD8 used ·{" "}
                        <span className="text-muted">{fmtUsd(m.remaining)} remaining</span>
                      </span>
                    </div>
                    <div className="progress-track" role="progressbar" aria-valuenow={Math.min(100, pct)} aria-valuemin={0} aria-valuemax={100}>
                      <div className={`progress-fill ${barTone}`} style={{ width: `${Math.min(100, pct)}%` }} />
                    </div>
                  </div>

                  {/* Structured 5-column policy parameters */}
                  <dl className="policy-grid">
                    <div className="policy-item">
                      <dt>Auto-pay threshold</dt>
                      <dd className="tabular">≤ {fmtUsd(m.approvalThreshold)} tUSD8</dd>
                    </div>
                    <div className="policy-item">
                      <dt>Hard cap / payment</dt>
                      <dd className="tabular">{fmtUsd(m.perTxCap)} tUSD8</dd>
                    </div>
                    <div className="policy-item">
                      <dt>Period budget</dt>
                      <dd className="tabular">
                        {fmtUsd(m.periodBudget)} / {periodHours}h
                      </dd>
                    </div>
                    <div className="policy-item">
                      <dt>Allowed payees</dt>
                      <dd className="payee-scope-val">
                        {m.allowedPayees && m.allowedPayees.length > 0 ? (
                          <span className="chip-row">
                            {m.allowedPayees.map((h) => (
                              <span key={h} className="code-chip">
                                {h}
                              </span>
                            ))}
                          </span>
                        ) : (
                          <span>
                            {m.restricted ? "Allowlist only" : "Any payee"}
                            {m.verifiedPayeesOnly ? " · Verified" : ""}
                          </span>
                        )}
                      </dd>
                    </div>
                    <div className="policy-item">
                      <dt>Lifetime spent</dt>
                      <dd className="tabular">{fmtUsd(m.totalSpent)} tUSD8</dd>
                    </div>
                  </dl>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Incoming Invoices Table */}
      <section className="panel" aria-labelledby="owner-invoices-heading">
        <div className="panel-head">
          <div>
            <h2 id="owner-invoices-heading" className="panel-title">
              Invoices billed to you
              {flaggedCount > 0 && (
                <StatusTag tone="danger" dot={false}>
                  {flaggedCount} flagged
                </StatusTag>
              )}
            </h2>
            <p className="panel-sub">On-chain invoices in InvoiceBook. Memos are untrusted text scanned for prompt-injection payloads.</p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenInvoices}>
            Agent &amp; Invoices
            <ArrowRight size={13} strokeWidth={2} />
          </button>
        </div>

        {myInvoices.length === 0 ? (
          <EmptyState
            icon={<Inbox size={18} strokeWidth={1.7} />}
            title="No invoices billed to this address"
            description="Registered merchants issue tUSD8 invoices in InvoiceBook. Eligible bills are paid or escalated by your agent."
          />
        ) : (
          <>
            <div className="table-wrap desktop-only">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="col-id">ID</th>
                    <th>Payee</th>
                    <th>Memo (untrusted)</th>
                    <th className="col-num">Amount</th>
                    <th className="col-status">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {myInvoices.map((r) => {
                    const sus = isSuspicious(r.memo);
                    const statusLabel = ["None", "Open", "Paid", "Cancelled"][r.status] ?? "Unknown";
                    const statusTone = r.status === 2 ? "success" : r.status === 1 ? "warning" : "neutral";
                    return (
                      <tr key={String(r.id)} className={sus ? "row-flagged" : undefined}>
                        <td className="mono col-id">#{String(r.id)}</td>
                        <td>
                          <div className="payee-cell">
                            <span className="code-chip">{r.payee.handle}</span>
                            {r.payee.verified ? (
                              <span className="verified-inline" title="Verified in PayeeRegistry">
                                <ShieldCheck size={13} strokeWidth={2.2} />
                              </span>
                            ) : (
                              <StatusTag tone="danger" dot={false}>
                                Unverified
                              </StatusTag>
                            )}
                          </div>
                        </td>
                        <td className="memo-td">
                          {sus && (
                            <span className="inline-flag">
                              <AlertTriangle size={12} strokeWidth={2.2} />
                              Injection risk
                            </span>
                          )}
                          <span className={sus ? "memo-danger-text" : "cell-muted"} title={r.memo}>
                            {r.memo || "—"}
                          </span>
                        </td>
                        <td className="col-num mono tabular">{fmtUsd(r.amount)} tUSD8</td>
                        <td className="col-status">
                          <StatusTag tone={statusTone}>{statusLabel}</StatusTag>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked cards (<640px) */}
            <div className="mobile-cards mobile-only">
              {myInvoices.map((r) => {
                const sus = isSuspicious(r.memo);
                const statusLabel = ["None", "Open", "Paid", "Cancelled"][r.status] ?? "Unknown";
                const statusTone = r.status === 2 ? "success" : r.status === 1 ? "warning" : "neutral";
                return (
                  <div key={String(r.id)} className={`mobile-card ${sus ? "mobile-card-flagged" : ""}`}>
                    <div className="mobile-card-top">
                      <div className="payee-cell">
                        <span className="mono text-muted">#{String(r.id)}</span>
                        <span className="code-chip">{r.payee.handle}</span>
                        {r.payee.verified ? (
                          <span className="verified-inline">
                            <ShieldCheck size={13} strokeWidth={2.2} />
                          </span>
                        ) : (
                          <StatusTag tone="danger" dot={false}>
                            Unverified
                          </StatusTag>
                        )}
                      </div>
                      <StatusTag tone={statusTone}>{statusLabel}</StatusTag>
                    </div>
                    <div className="mobile-card-amt tabular">{fmtUsd(r.amount)} tUSD8</div>
                    {r.memo && (
                      <div className={`mobile-card-memo ${sus ? "memo-danger-text" : ""}`}>
                        {sus && (
                          <span className="inline-flag">
                            <AlertTriangle size={11} strokeWidth={2.2} />
                            Injection risk
                          </span>
                        )}
                        {r.memo}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function VaultPanel({
  state,
  isReadOnly,
  isDemo,
  send,
  onConnect,
}: {
  state: OwnerState;
  isReadOnly: boolean;
  isDemo: boolean;
  send: SendFn;
  onConnect: () => void;
}) {
  const [amt, setAmt] = useState("5");
  const vaultAddr = dep?.vault ?? ("0x0000000000000000000000000000000000000000" as Address);
  const tokenAddr = dep?.token ?? ("0x0000000000000000000000000000000000000000" as Address);
  const parsedAmt = usd(amt);
  const needsApprove = !isDemo && state.allowance < parsedAmt;

  return (
    <section className="panel" aria-labelledby="vault-heading">
      <div className="panel-head">
        <div>
          <h2 id="vault-heading" className="panel-title">
            Vault treasury
          </h2>
          <p className="panel-sub">Fund or withdraw spendable tUSD8. Reserved funds stay locked until resolved.</p>
        </div>
      </div>

      <div className="vault-form">
        <div className="input-group">
          <input
            type="text"
            inputMode="decimal"
            value={amt}
            onChange={(e) => setAmt(e.target.value)}
            aria-label="Amount in tUSD8"
            placeholder="0.00"
            className="input-with-unit tabular"
          />
          <span className="input-unit mono">tUSD8</span>
        </div>

        <div className="preset-row">
          {["5", "25", "100"].map((v) => (
            <button key={v} type="button" className="preset-btn mono" onClick={() => setAmt(v)}>
              {v}
            </button>
          ))}
          <button
            type="button"
            className="preset-btn mono"
            onClick={() => setAmt((Number(state.available) / 1_000_000).toString())}
          >
            Max withdraw
          </button>
        </div>

        <div className="vault-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={isReadOnly || parsedAmt <= 0n}
            onClick={async () => {
              const v = usd(amt);
              if (v <= 0n) return;
              if (
                !isDemo &&
                state.allowance < v &&
                !(await send(`Allow vault to transfer ${amt} tUSD8`, {
                  address: tokenAddr,
                  abi: erc20Abi,
                  functionName: "approve",
                  args: [vaultAddr, v],
                }))
              ) {
                return;
              }
              await send(`Deposit ${amt} tUSD8`, {
                address: vaultAddr,
                abi: mandateVaultAbi,
                functionName: "deposit",
                args: [v],
              });
            }}
          >
            <ArrowDownToLine size={14} strokeWidth={2} />
            {needsApprove ? "Approve & deposit" : "Deposit"}
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            disabled={isReadOnly || parsedAmt <= 0n || parsedAmt > state.available}
            onClick={() =>
              send(`Withdraw ${amt} tUSD8`, {
                address: vaultAddr,
                abi: mandateVaultAbi,
                functionName: "withdraw",
                args: [usd(amt)],
              })
            }
          >
            <ArrowUpFromLine size={14} strokeWidth={1.9} />
            Withdraw
          </button>
        </div>

        {isReadOnly && (
          <div className="inline-note">
            Read-only address view.{" "}
            <button type="button" className="link-btn" onClick={onConnect}>
              Connect wallet
            </button>{" "}
            to sign vault transactions.
          </div>
        )}

        {isAevum && !isDemo && state.walletBal === 0n && (
          <div className="inline-note inline-note-warn">
            Need test tokens? Claim tQDAY and tUSD8 at{" "}
            <a href="https://faucet.qday.info/en" target="_blank" rel="noreferrer">
              faucet.qday.info
            </a>
            .
          </div>
        )}
      </div>

      <div className="divider" />

      <div className="kill-row">
        <div>
          <div className="kill-title">Emergency stop</div>
          <div className="kill-desc">Immediately blocks every agent mandate on this vault in one transaction.</div>
        </div>
        <button
          type="button"
          className={`btn btn-sm ${state.frozen ? "btn-primary" : "btn-danger-outline"}`}
          disabled={isReadOnly}
          onClick={() =>
            send(state.frozen ? "Unfreeze agents" : "Freeze all agents", {
              address: vaultAddr,
              abi: mandateVaultAbi,
              functionName: "setFrozen",
              args: [!state.frozen],
            })
          }
        >
          <Snowflake size={13} strokeWidth={2} />
          {state.frozen ? "Unfreeze" : "Freeze all"}
        </button>
      </div>
    </section>
  );
}

function NewMandateForm({
  me,
  isDemo,
  isReadOnly,
  send,
  onCreated,
}: {
  me: Address;
  isDemo: boolean;
  isReadOnly: boolean;
  send: SendFn;
  onCreated: () => void;
}) {
  const [f, setF] = useState({
    agent: "",
    label: "Ops bill-pay agent",
    perTx: "4",
    budget: "6",
    hours: "24",
    threshold: "2",
    days: "30",
    verified: true,
    payees: "acme-cloud, gpu-minutes",
  });

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  const problems = useMemo(() => {
    const p: string[] = [];
    if (!isAddress(f.agent)) p.push("Enter a valid 0x agent session key address (generate via `npm -w agent run keygen`).");
    else if (f.agent.toLowerCase() === me.toLowerCase()) p.push("Use a dedicated session key for the agent, not your owner wallet.");
    if (Number(f.perTx) <= 0) p.push("Hard cap per payment must be greater than zero.");
    if (Number(f.threshold) < 0 || Number(f.threshold) > Number(f.perTx)) p.push("Auto-pay threshold must be between 0 and the hard cap.");
    if (Number(f.budget) < Number(f.perTx)) p.push("Period budget must be greater than or equal to the hard cap.");
    if (Number(f.hours) <= 0) p.push("Period length must be positive.");
    if (Number(f.days) > 90 || Number(f.days) <= 0) p.push("Expiry must be between 1 and 90 days.");
    return p;
  }, [f, me]);

  const parsedHandles = f.payees
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);

  const vaultAddr = dep?.vault ?? ("0x0000000000000000000000000000000000000000" as Address);

  return (
    <div className="mandate-drawer">
      <div className="mandate-drawer-head">
        <div>
          <h3 className="drawer-title">Configure new mandate</h3>
          <p className="drawer-sub">Define exact spending bounds enforced by MandateVault.sol. The agent key holds zero tUSD8.</p>
        </div>
        {isDemo && !f.agent && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setF({ ...f, agent: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8", label: "API compute runner" })}
          >
            Fill sample agent key
          </button>
        )}
      </div>

      <div className="form-grid">
        <Field label="Agent session key" hint="Public 0x address only; holds gas (tQDAY), never tUSD8.">
          <input value={f.agent} onChange={set("agent")} placeholder="0x…" className="mono" />
        </Field>
        <Field label="Mandate label" hint="Human-readable identifier logged on-chain.">
          <input value={f.label} onChange={set("label")} placeholder="Ops bill-pay agent" />
        </Field>
        <Field label="Allowed payee handles" hint="Comma-separated. Leave blank to allow any registered payee.">
          <input value={f.payees} onChange={set("payees")} placeholder="acme-cloud, gpu-minutes" className="mono" />
        </Field>
        <Field label="Auto-pay threshold (tUSD8)" hint="Payments above this pause for owner approval.">
          <input value={f.threshold} onChange={set("threshold")} inputMode="decimal" className="tabular" />
        </Field>
        <Field label="Hard cap / payment (tUSD8)" hint="Payments above this revert immediately.">
          <input value={f.perTx} onChange={set("perTx")} inputMode="decimal" className="tabular" />
        </Field>
        <Field label="Rolling budget (tUSD8)" hint="Maximum autonomous spend per period.">
          <input value={f.budget} onChange={set("budget")} inputMode="decimal" className="tabular" />
        </Field>
        <Field label="Period window (hours)">
          <input value={f.hours} onChange={set("hours")} inputMode="numeric" className="tabular" />
        </Field>
        <Field label="Expires in (days, max 90)">
          <input value={f.days} onChange={set("days")} inputMode="numeric" className="tabular" />
        </Field>
        <div className="field checkbox-field">
          <span className="field-label">Payee attestation</span>
          <label className="checkbox-wrap">
            <input type="checkbox" checked={f.verified} onChange={set("verified")} />
            <span>Require verified payees only</span>
          </label>
          <span className="field-hint">Blocks look-alike or unattested handles in PayeeRegistry.</span>
        </div>
      </div>

      {/* Live policy preview strip */}
      <div className="policy-preview">
        <span className="policy-preview-label">Policy summary</span>
        <p>
          Auto-pay up to <strong>{f.threshold || "0"} tUSD8</strong>, escalate up to{" "}
          <strong>{f.perTx || "0"} tUSD8</strong>, rolling cap{" "}
          <strong>
            {f.budget || "0"} tUSD8 / {f.hours || "24"}h
          </strong>
          , {parsedHandles.length > 0 ? `allowlist [${parsedHandles.join(", ")}]` : "any registered payee"}
          {f.verified ? " (verified only)" : ""}, expires in <strong>{f.days || "30"}d</strong>.
        </p>
      </div>

      {problems.length > 0 && (
        <ul className="validation-list" role="alert">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}

      <div className="drawer-footer">
        <button
          type="button"
          className="btn btn-primary"
          disabled={isReadOnly || problems.length > 0}
          onClick={async () => {
            const nowSec = isDemo ? BigInt(Math.floor(Date.now() / 1000)) : (await pc.getBlock()).timestamp;
            const payeeIds = parsedHandles.map(handleId);
            const ok = await send(`Grant mandate "${f.label}"`, {
              address: vaultAddr,
              abi: mandateVaultAbi,
              functionName: "createMandate",
              args: [
                {
                  agent: f.agent as Address,
                  perTxCap: usd(f.perTx),
                  periodBudget: usd(f.budget),
                  periodLength: BigInt(Math.round(Number(f.hours) * 3600)),
                  expiresAt: nowSec + BigInt(Math.round(Number(f.days) * 86400)),
                  approvalThreshold: usd(f.threshold),
                  verifiedPayeesOnly: f.verified,
                  label: f.label,
                },
                payeeIds,
                ...(isDemo ? [parsedHandles] : []),
              ],
            });
            if (ok) onCreated();
          }}
        >
          Review &amp; sign mandate
        </button>
      </div>
    </div>
  );
}
