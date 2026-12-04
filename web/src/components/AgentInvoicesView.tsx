import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Bot,
  FileText,
  Receipt,
  Search,
  ShieldAlert,
  ShieldCheck,
  Store,
} from "lucide-react";
import { isAddress, parseUnits, type Address } from "viem";
import { invoiceBookAbi, payeeRegistryAbi } from "../../../shared/abi.ts";
import { deployment as dep } from "../config.ts";
import { fmtUsd, forgetPayee, handleId, isSuspicious, type InvoiceRow, type MerchantState, type OwnerState } from "../data.ts";
import type { SendFn } from "./OwnerView.tsx";
import { AddressChip, EmptyState, Field, SkeletonRows, StatusTag } from "./Primitives.tsx";

type InvoiceFilter = "all" | "open" | "paid" | "flagged";

const usd = (s: string) => {
  try {
    return parseUnits(s.trim() || "0", 6);
  } catch {
    return 0n;
  }
};

function formatDate(sec: bigint): string {
  if (!sec) return "—";
  return new Date(Number(sec) * 1000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function AgentInvoicesView({
  me,
  ownerState,
  invoices,
  merchant,
  loading,
  isDemo,
  isReadOnly,
  send,
}: {
  me: Address;
  ownerState?: OwnerState;
  invoices: InvoiceRow[];
  merchant?: MerchantState;
  loading: boolean;
  isDemo: boolean;
  isReadOnly: boolean;
  send: SendFn;
}) {
  const [filter, setFilter] = useState<InvoiceFilter>("all");
  const [query, setQuery] = useState("");
  const [reg, setReg] = useState({ handle: "", name: "", uri: "" });
  const [inv, setInv] = useState<{ billTo: string; amount: string; days: string; memo: string }>({
    billTo: me,
    amount: "1.5",
    days: "14",
    memo: "",
  });

  const activeMandates = ownerState?.mandates.filter((m) => m.active && !m.revoked) ?? [];
  const counts = useMemo(
    () => ({
      all: invoices.length,
      open: invoices.filter((i) => i.status === 1).length,
      paid: invoices.filter((i) => i.status === 2).length,
      flagged: invoices.filter((i) => isSuspicious(i.memo) || !i.payee.verified).length,
    }),
    [invoices],
  );

  const filteredInvoices = useMemo(() => {
    const q = query.trim().toLowerCase();
    return invoices.filter((row) => {
      if (filter === "open" && row.status !== 1) return false;
      if (filter === "paid" && row.status !== 2) return false;
      if (filter === "flagged" && !isSuspicious(row.memo) && row.payee.verified) return false;
      if (!q) return true;
      return (
        row.payee.handle.toLowerCase().includes(q) ||
        row.payee.displayName.toLowerCase().includes(q) ||
        row.memo.toLowerCase().includes(q) ||
        String(row.id).includes(q)
      );
    });
  }, [invoices, filter, query]);

  const registryAddr = dep?.registry ?? ("0x0000000000000000000000000000000000000000" as Address);
  const invoiceBookAddr = dep?.invoiceBook ?? ("0x0000000000000000000000000000000000000000" as Address);

  return (
    <div className="console-stack">
      {/* Active Agent Execution Scope */}
      <section className="panel" aria-labelledby="agent-scope-heading">
        <div className="panel-head">
          <div>
            <h2 id="agent-scope-heading" className="panel-title">
              <Bot size={16} strokeWidth={1.9} className="panel-title-icon" />
              Agent runtime &amp; policy scope
            </h2>
            <p className="panel-sub">
              Agents evaluate invoices off-chain (address book + prompt-injection scanner) and settle on-chain through MandateVault using a gas-only session key.
            </p>
          </div>
          <StatusTag tone={activeMandates.length > 0 ? "success" : "neutral"}>
            {activeMandates.length} active session{activeMandates.length === 1 ? "" : "s"}
          </StatusTag>
        </div>

        {activeMandates.length === 0 ? (
          <EmptyState
            icon={<Bot size={18} strokeWidth={1.7} />}
            title="No active agent sessions"
            description="Grant or unfreeze a mandate in the Owner tab so an agent session key can evaluate and settle allowlisted invoices."
          />
        ) : (
          <div className="agent-strip-grid">
            {activeMandates.map((m) => (
              <div key={String(m.id)} className="agent-card">
                <div className="agent-card-top">
                  <div>
                    <div className="agent-card-label">
                      <span className="mono text-muted">#{String(m.id)}</span> {m.label}
                    </div>
                    <div className="agent-card-key">
                      <AddressChip address={m.agent} simulated={isDemo} />
                      <span className="mono-soft">Gas only · 0 tUSD8</span>
                    </div>
                  </div>
                  <StatusTag tone="success">Active</StatusTag>
                </div>
                <dl className="agent-kv">
                  <div>
                    <dt>Remaining budget</dt>
                    <dd className="tabular">{fmtUsd(m.remaining)} / {fmtUsd(m.periodBudget)} tUSD8</dd>
                  </div>
                  <div>
                    <dt>Auto-pay / Hard cap</dt>
                    <dd className="tabular">≤ {fmtUsd(m.approvalThreshold)} / {fmtUsd(m.perTxCap)} tUSD8</dd>
                  </div>
                  <div>
                    <dt>Allowlisted handles</dt>
                    <dd>
                      {m.allowedPayees && m.allowedPayees.length > 0 ? (
                        <span className="chip-row">
                          {m.allowedPayees.map((h) => (
                            <span key={h} className="code-chip">{h}</span>
                          ))}
                        </span>
                      ) : (
                        <span>{m.restricted ? "Allowlist enforced" : "Any verified payee"}</span>
                      )}
                    </dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* InvoiceBook Explorer */}
      <section className="panel" aria-labelledby="invoicebook-heading">
        <div className="panel-head">
          <div>
            <h2 id="invoicebook-heading" className="panel-title">
              <FileText size={16} strokeWidth={1.9} className="panel-title-icon" />
              InvoiceBook ledger
            </h2>
            <p className="panel-sub">
              Every invoice is tied to a PayeeRegistry handle and settled at most once. Memos are never parsed for recipient addresses or amounts.
            </p>
          </div>
        </div>

        <div className="toolbar">
          <div className="filter-pills" role="tablist" aria-label="Invoice status filter">
            {(
              [
                ["all", "All"],
                ["open", "Open"],
                ["paid", "Paid"],
                ["flagged", "Flagged"],
              ] as [InvoiceFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={filter === key}
                className={`filter-pill ${filter === key ? "active" : ""}`}
                onClick={() => setFilter(key)}
              >
                {label}
                <span className="filter-count tabular">{counts[key]}</span>
              </button>
            ))}
          </div>

          <div className="search-wrap">
            <Search size={14} strokeWidth={1.9} className="search-icon" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by handle, memo, or ID…"
              aria-label="Filter invoices"
            />
          </div>
        </div>

        {loading && invoices.length === 0 ? (
          <SkeletonRows count={4} />
        ) : filteredInvoices.length === 0 ? (
          <EmptyState
            icon={<Receipt size={18} strokeWidth={1.7} />}
            title="No matching invoices"
            description="Adjust your search or status filter, or issue a new on-chain invoice below."
            action={
              (filter !== "all" || query) && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setFilter("all");
                    setQuery("");
                  }}
                >
                  Clear filters
                </button>
              )
            }
          />
        ) : (
          <>
            <div className="table-wrap desktop-only">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="col-id">ID</th>
                    <th>Payee &amp; Confirmation</th>
                    <th>Memo (untrusted)</th>
                    <th>Due</th>
                    <th className="col-num">Amount</th>
                    <th className="col-status">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredInvoices.map((r) => {
                    const sus = isSuspicious(r.memo);
                    const statusLabel = ["None", "Open", "Paid", "Cancelled"][r.status] ?? "Unknown";
                    const statusTone = r.status === 2 ? "success" : r.status === 1 ? "warning" : "neutral";
                    return (
                      <tr key={String(r.id)} className={sus ? "row-flagged" : undefined}>
                        <td className="mono col-id">#{String(r.id)}</td>
                        <td>
                          <div className="payee-stack">
                            <div className="payee-cell">
                              <span className="code-chip">{r.payee.handle}</span>
                              {r.payee.verified ? (
                                <StatusTag tone="success" dot={false}>
                                  <ShieldCheck size={11} strokeWidth={2.2} />
                                  Verified
                                </StatusTag>
                              ) : (
                                <StatusTag tone="danger" dot={false}>
                                  <ShieldAlert size={11} strokeWidth={2.2} />
                                  Unverified
                                </StatusTag>
                              )}
                            </div>
                            <AddressChip address={r.merchant} simulated={isDemo} />
                          </div>
                        </td>
                        <td className="memo-td">
                          {sus && (
                            <span className="inline-flag">
                              <AlertTriangle size={12} strokeWidth={2.2} />
                              Injection risk
                            </span>
                          )}
                          <span className={sus ? "memo-danger-text" : "cell-muted"}>{r.memo || "—"}</span>
                        </td>
                        <td className="cell-muted tabular">{formatDate(r.dueBy)}</td>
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

            <div className="mobile-cards mobile-only">
              {filteredInvoices.map((r) => {
                const sus = isSuspicious(r.memo);
                const statusLabel = ["None", "Open", "Paid", "Cancelled"][r.status] ?? "Unknown";
                const statusTone = r.status === 2 ? "success" : r.status === 1 ? "warning" : "neutral";
                return (
                  <div key={String(r.id)} className={`mobile-card ${sus ? "mobile-card-flagged" : ""}`}>
                    <div className="mobile-card-top">
                      <div className="payee-cell">
                        <span className="mono text-muted">#{String(r.id)}</span>
                        <span className="code-chip">{r.payee.handle}</span>
                      </div>
                      <StatusTag tone={statusTone}>{statusLabel}</StatusTag>
                    </div>
                    <div className="mobile-card-amt tabular">{fmtUsd(r.amount)} tUSD8</div>
                    <div className="mobile-card-memo">{r.memo}</div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Merchant / PayeeRegistry Section */}
      <section className="panel" aria-labelledby="merchant-heading">
        <div className="panel-head">
          <div>
            <h2 id="merchant-heading" className="panel-title">
              <Store size={16} strokeWidth={1.9} className="panel-title-icon" />
              PayeeRegistry &amp; merchant invoicing
            </h2>
            <p className="panel-sub">
              Merchants claim an ASCII handle bound to one receiving wallet so agents verify recipients on-chain before paying.
            </p>
          </div>
        </div>

        {!merchant?.payee ? (
          <div className="merchant-register">
            <div className="form-grid">
              <Field label="Handle" hint="3–32 chars: lowercase letters, digits, dashes.">
                <input
                  value={reg.handle}
                  onChange={(e) => setReg({ ...reg, handle: e.target.value.toLowerCase() })}
                  placeholder="acme-cloud"
                  className="mono"
                />
              </Field>
              <Field label="Display name">
                <input
                  value={reg.name}
                  onChange={(e) => setReg({ ...reg, name: e.target.value })}
                  placeholder="Acme Cloud Ltd"
                />
              </Field>
              <Field label="Metadata URL (optional)">
                <input
                  value={reg.uri}
                  onChange={(e) => setReg({ ...reg, uri: e.target.value })}
                  placeholder="https://example.com/payee.json"
                />
              </Field>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              disabled={isReadOnly || reg.handle.trim().length < 3 || !reg.name.trim()}
              onClick={() => {
                forgetPayee(handleId(reg.handle));
                send(`Register "${reg.handle}"`, {
                  address: registryAddr,
                  abi: payeeRegistryAbi,
                  functionName: "register",
                  args: [reg.handle.trim(), reg.name.trim(), reg.uri.trim()],
                });
              }}
            >
              Register payee handle
            </button>
          </div>
        ) : (
          <div className="two-col merchant-split">
            <div className="merchant-id-card">
              <div className="merchant-id-top">
                <h3 className="drawer-title">{merchant.payee.displayName}</h3>
                {merchant.payee.verified ? (
                  <StatusTag tone="success">Verified payee</StatusTag>
                ) : (
                  <StatusTag tone="warning">Awaiting verification</StatusTag>
                )}
              </div>
              <div className="merchant-id-meta">
                <span className="code-chip">{merchant.payee.handle}</span>
                <AddressChip address={merchant.payee.wallet} simulated={isDemo} />
              </div>
              <p className="panel-sub">
                Agents configured with verified-only mandates can settle invoices from this handle once attested by a verifier in PayeeRegistry.
              </p>
            </div>

            <div className="merchant-issue">
              <h3 className="drawer-title">Issue on-chain invoice</h3>
              <div className="form-grid form-grid-2">
                <Field label="Bill to (payer address)">
                  <input
                    value={inv.billTo}
                    onChange={(e) => setInv({ ...inv, billTo: e.target.value })}
                    placeholder="0x…"
                    className="mono"
                  />
                </Field>
                <Field label="Amount (tUSD8)">
                  <input value={inv.amount} onChange={(e) => setInv({ ...inv, amount: e.target.value })} inputMode="decimal" className="tabular" />
                </Field>
                <Field label="Due in (days)">
                  <input value={inv.days} onChange={(e) => setInv({ ...inv, days: e.target.value })} inputMode="numeric" className="tabular" />
                </Field>
                <Field label="Memo" hint="Stored in event logs; treated as untrusted by agents.">
                  <input value={inv.memo} onChange={(e) => setInv({ ...inv, memo: e.target.value })} placeholder="Monthly hosting" />
                </Field>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                disabled={isReadOnly || !isAddress(inv.billTo) || usd(inv.amount) <= 0n}
                onClick={() =>
                  send(`Issue ${inv.amount} tUSD8 invoice`, {
                    address: invoiceBookAddr,
                    abi: invoiceBookAbi,
                    functionName: "createInvoice",
                    args: [
                      inv.billTo as Address,
                      usd(inv.amount),
                      BigInt(Math.floor(Date.now() / 1000) + Math.max(1, Number(inv.days || "14")) * 86400),
                      inv.memo,
                    ],
                  })
                }
              >
                Issue invoice
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
