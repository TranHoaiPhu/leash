import { ArrowRight, FileSearch, ShieldCheck, Terminal, Wallet } from "lucide-react";
import { MandateDiagram } from "./MandateDiagram.tsx";

const GUARDRAILS = [
  {
    control: "Hard cap & rolling budget",
    where: "MandateVault",
    mechanism: "Revert above per-tx cap; escalate above period budget",
    prevents: "Single-tx drain or runaway payment loops",
  },
  {
    control: "Auto-pay threshold",
    where: "MandateVault",
    mechanism: "Moves funds to reservedOf until owner signs approval",
    prevents: "Unusual renewals settling without human review",
  },
  {
    control: "Confirmation of Payee",
    where: "PayeeRegistry + InvoiceBook",
    mechanism: "Agent supplies expectedPayeeId; settlement re-checks handle → wallet",
    prevents: "Look-alike handles (acme-cl0ud) or wallet swaps",
  },
  {
    control: "Idempotency key (ref)",
    where: "MandateVault.refUsed",
    mechanism: "Single-use 32-byte ref per mandate + Open → Paid invoice lock",
    prevents: "Double payments on retries or chain reorgs",
  },
  {
    control: "Instant revoke & freeze",
    where: "revokeMandate / setFrozen",
    mechanism: "Revokes one session key or freezes every agent in the next block",
    prevents: "Compromised agent keys or prompt-injected runtimes",
  },
];

export function LandingView({
  onOpenConsole,
  onOpenAudit,
  onConnect,
  connected,
}: {
  onOpenConsole: () => void;
  onOpenAudit: () => void;
  onConnect: () => void;
  connected: boolean;
}) {
  return (
    <div className="landing">
      {/* Primary one-screen split hero */}
      <section className="hero-grid" aria-labelledby="hero-heading">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="eyebrow-dot" aria-hidden="true" />
            <span className="mono">QDay Aevum Testnet · Chain 44005 · tUSD8</span>
          </div>

          <h1 id="hero-heading" className="hero-title">
            Scoped spending mandates for AI agents.
          </h1>

          <p className="hero-lead">
            Giving an agent a hot wallet puts your treasury one prompt injection away from being drained. Requiring human sign-off on every bill defeats autonomy. Deposit{" "}
            <span className="mono-inline">tUSD8</span> into <span className="mono-inline">MandateVault</span> and grant a session key bounded by hard caps, rolling budgets, verified payees, and one-click revocation.
          </p>

          <div className="hero-actions">
            <button type="button" className="btn btn-primary btn-lg" onClick={onOpenConsole}>
              Open console
              <ArrowRight size={15} strokeWidth={2} />
            </button>
            {connected ? (
              <button type="button" className="btn btn-secondary btn-lg" onClick={onOpenAudit}>
                <FileSearch size={15} strokeWidth={1.8} />
                Inspect audit log
              </button>
            ) : (
              <button type="button" className="btn btn-secondary btn-lg" onClick={onConnect}>
                <Wallet size={15} strokeWidth={1.8} />
                Connect wallet
              </button>
            )}
          </div>

          <dl className="spec-strip">
            <div className="spec-cell">
              <dt>Agent balance</dt>
              <dd className="mono">0 tUSD8</dd>
            </div>
            <div className="spec-cell">
              <dt>Settlement</dt>
              <dd className="mono">tUSD8 · 6 dec</dd>
            </div>
            <div className="spec-cell">
              <dt>Max expiry</dt>
              <dd className="mono">90 days</dd>
            </div>
            <div className="spec-cell">
              <dt>Kill switch</dt>
              <dd className="mono">1-tx revoke</dd>
            </div>
          </dl>
        </div>

        <div className="hero-visual">
          <MandateDiagram />
        </div>
      </section>

      {/* Compact on-chain guardrail specification table */}
      <section className="panel spec-section" aria-labelledby="guardrails-heading">
        <div className="panel-head">
          <div>
            <h2 id="guardrails-heading" className="panel-title">
              <ShieldCheck size={16} strokeWidth={1.9} className="panel-title-icon" />
              On-chain enforcement matrix
            </h2>
            <p className="panel-sub">
              Off-chain memo scanners flag prompt injection early; smart contracts enforce every boundary even if the agent runtime is compromised.
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenConsole}>
            Try interactive console
            <ArrowRight size={13} strokeWidth={2} />
          </button>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Control</th>
                <th>Enforced by</th>
                <th>Contract behavior</th>
                <th>Failure mode prevented</th>
              </tr>
            </thead>
            <tbody>
              {GUARDRAILS.map((g) => (
                <tr key={g.control}>
                  <td className="cell-strong">{g.control}</td>
                  <td>
                    <span className="code-chip">{g.where}</span>
                  </td>
                  <td className="cell-muted">{g.mechanism}</td>
                  <td>{g.prevents}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="cli-strip">
          <div className="cli-strip-left">
            <Terminal size={14} strokeWidth={1.9} />
            <span>Reproduce the full local flow (invoices, HTTP 402 API, rogue-agent attack, revoke):</span>
          </div>
          <code className="cli-cmd">bash scripts/demo-local.sh</code>
        </div>
      </section>
    </div>
  );
}
