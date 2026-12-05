import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  Clock,
  Inbox,
  KeyRound,
  PauseCircle,
  Plus,
  ShieldAlert,
  Snowflake,
  Trash2,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { erc20Abi, isAddress, parseUnits, type Address } from "viem";
import { mandateVaultAbi } from "../../../shared/abi.ts";
import { AddressChip, EmptyState, PayeeAvatarChip, SkeletonRows } from "./Primitives.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Input, Label } from "@/components/ui/input.tsx";
import { InfoHint, Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import { deployment as dep, isAevum, publicClient as pc } from "@/config.ts";
import { fmtUsd, handleId, isSuspicious, short, type Mandate, type OwnerState } from "@/data.ts";
import { cn } from "@/lib/utils.ts";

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

function formatDateUtc(sec: bigint): string {
  return new Date(Number(sec) * 1000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatExpiryCountdown(sec: bigint): string {
  const diffSec = Number(sec) - Math.floor(Date.now() / 1000);
  if (diffSec <= 0) return "Expired";
  const days = Math.ceil(diffSec / 86_400);
  if (days >= 1) return `${days}d left`;
  const hours = Math.max(1, Math.ceil(diffSec / 3600));
  return `${hours}h left`;
}

function BudgetRing({ pct, status }: { pct: number; status: "active" | "frozen" | "revoked" | "expired" }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const r = 34;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  const stroke =
    status === "revoked" || status === "frozen" || clamped >= 95
      ? "var(--tone-danger-fg)"
      : clamped >= 75
        ? "var(--tone-warn-fg)"
        : "var(--accent)";

  return (
    <div className="relative h-[84px] w-[84px] shrink-0 flex items-center justify-center">
      <svg width="84" height="84" viewBox="0 0 84 84" className="-rotate-90" aria-hidden="true">
        <circle cx="42" cy="42" r={r} fill="none" stroke="var(--line-strong)" strokeWidth="6" />
        <circle
          cx="42"
          cy="42"
          r={r}
          fill="none"
          stroke={stroke}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className="transition-all duration-300"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-base font-semibold text-ink tabular">{clamped}%</span>
        <span className="text-[10px] uppercase tracking-wider text-muted">used</span>
      </div>
    </div>
  );
}

export function OwnerView({
  me,
  state,
  loading,
  error,
  isDemo,
  isReadOnly,
  send,
  onRefresh,
}: {
  me: Address;
  state?: OwnerState;
  loading: boolean;
  error?: string;
  isDemo: boolean;
  isReadOnly: boolean;
  send: SendFn;
  onRefresh: () => void;
}) {
  const [createOpen, setCreateOpen] = useState(false);
  const [fundsOpen, setFundsOpen] = useState(false);
  const [confirmFreeze, setConfirmFreeze] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<Mandate | null>(null);

  if (loading && !state) {
    return (
      <Card>
        <SkeletonRows count={5} />
      </Card>
    );
  }

  if (error && !state) {
    return (
      <Card>
        <EmptyState
          icon={<AlertTriangle className="h-5 w-5" />}
          title="Vault unavailable"
          subtitle={error}
          action={
            <Button variant="secondary" size="sm" onClick={onRefresh}>
              Retry
            </Button>
          }
        />
      </Card>
    );
  }

  if (!state) return null;

  const pending = state.requests.filter((r) => r.status === 1);
  const activeMandates = state.mandates.filter((m) => m.active && !m.revoked);
  const vaultAddr = dep?.vault ?? ("0x0000000000000000000000000000000000000000" as Address);

  return (
    <div className="space-y-6">
      {/* Emergency frozen banner */}
      {state.frozen ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--tone-danger-border)] bg-[var(--tone-danger-bg)] px-5 py-3.5"
        >
          <div className="flex items-center gap-2.5 text-sm font-medium text-[var(--tone-danger-fg)]">
            <Snowflake className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Vault frozen — all agent payments blocked.</span>
          </div>
          <Button
            size="sm"
            disabled={isReadOnly}
            onClick={() =>
              send("Unfreeze agents", {
                address: vaultAddr,
                abi: mandateVaultAbi,
                functionName: "setFrozen",
                args: [false],
              })
            }
          >
            Unfreeze
          </Button>
        </div>
      ) : null}

      {/* Top Treasury KPI strip + Primary actions */}
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1">
          <div className="card-surface rounded-2xl px-4 py-3.5">
            <div className="flex items-center justify-between text-xs text-muted">
              <span>Vault available</span>
              <InfoHint text="Spendable tUSD8 inside MandateVault." label="Vault available info" />
            </div>
            <div className="mt-1.5 font-mono text-xl font-semibold text-ink tabular">
              {fmtUsd(state.available)}
              <span className="ml-1 text-xs font-normal text-muted">tUSD8</span>
            </div>
          </div>

          <div className="card-surface rounded-2xl px-4 py-3.5">
            <div className="flex items-center justify-between text-xs text-muted">
              <span>Reserved</span>
              <InfoHint text="Escrowed for pending owner approvals." label="Reserved funds info" />
            </div>
            <div className="mt-1.5 font-mono text-xl font-semibold text-ink tabular">
              {fmtUsd(state.reserved)}
              <span className="ml-1 text-xs font-normal text-muted">tUSD8</span>
            </div>
          </div>

          <div className="card-surface rounded-2xl px-4 py-3.5">
            <div className="text-xs text-muted">Wallet balance</div>
            <div className="mt-1.5 font-mono text-xl font-semibold text-ink tabular">
              {fmtUsd(state.walletBal)}
              <span className="ml-1 text-xs font-normal text-muted">tUSD8</span>
            </div>
          </div>

          <div className="card-surface rounded-2xl px-4 py-3.5">
            <div className="text-xs text-muted">Vault status</div>
            <div className="mt-2 flex items-center gap-2">
              {state.frozen ? (
                <Badge tone="blocked" dot>
                  Frozen
                </Badge>
              ) : activeMandates.length > 0 ? (
                <Badge tone="paid" dot pulse>
                  Active
                </Badge>
              ) : (
                <Badge tone="rejected" dot>
                  Idle
                </Badge>
              )}
              <span className="font-mono text-xs text-muted tabular">
                {activeMandates.length} live
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Primary Action Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <Button size="lg" disabled={isReadOnly} onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Create mandate
        </Button>
        <Button variant="secondary" size="lg" disabled={isReadOnly} onClick={() => setFundsOpen(true)}>
          <ArrowDownToLine className="h-4 w-4" aria-hidden="true" />
          Top up
        </Button>
        <Button
          variant={state.frozen ? "default" : "destructive-outline"}
          size="lg"
          disabled={isReadOnly}
          onClick={() => {
            if (state.frozen) {
              send("Unfreeze agents", {
                address: vaultAddr,
                abi: mandateVaultAbi,
                functionName: "setFrozen",
                args: [false],
              });
            } else {
              setConfirmFreeze(true);
            }
          }}
        >
          <PauseCircle className="h-4 w-4" aria-hidden="true" />
          {state.frozen ? "Resume agents" : "Pause all"}
        </Button>

        {isAevum && !isDemo && state.walletBal === 0n ? (
          <Button variant="ghost" size="sm" asChild className="ml-auto">
            <a href="https://faucet.qday.info/en" target="_blank" rel="noreferrer">
              Claim testnet tUSD8
            </a>
          </Button>
        ) : null}
      </div>

      {/* Main 2-column grid: Big Mandate Card(s) + Escalated Approvals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Mandates column */}
        <section className="lg:col-span-7 space-y-4" aria-labelledby="mandates-title">
          <div className="flex items-center justify-between">
            <h2 id="mandates-title" className="text-sm font-semibold text-ink flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-accent" aria-hidden="true" />
              Mandates
              <span className="font-mono text-xs font-normal text-muted tabular">
                ({state.mandates.length})
              </span>
            </h2>
          </div>

          {state.mandates.length === 0 ? (
            <Card>
              <EmptyState
                icon={<KeyRound className="h-5 w-5" />}
                title="No active mandates"
                subtitle="Grant a scoped session key with a budget cap and allowlist."
                action={
                  <Button size="sm" disabled={isReadOnly} onClick={() => setCreateOpen(true)}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Create mandate
                  </Button>
                }
              />
            </Card>
          ) : (
            state.mandates.map((m) => {
              const used = m.periodBudget > m.remaining ? m.periodBudget - m.remaining : 0n;
              const pct = Number((used * 100n) / (m.periodBudget || 1n));
              const status: "active" | "revoked" | "frozen" | "expired" = m.revoked
                ? "revoked"
                : !m.active
                  ? state.frozen
                    ? "frozen"
                    : "expired"
                  : "active";
              const tone =
                status === "active" ? "paid" : status === "expired" ? "rejected" : "blocked";
              const periodHours = Math.max(1, Math.round(Number(m.periodLength) / 3600));

              return (
                <Card
                  key={String(m.id)}
                  className={cn("p-5 sm:p-6", status !== "active" && "opacity-75")}
                >
                  {/* Card Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-5 border-b border-line">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-muted tabular">#{String(m.id)}</span>
                        <h3 className="text-base font-semibold tracking-[-0.015em] text-ink truncate">
                          {m.label}
                        </h3>
                        <Badge tone={tone} dot pulse={status === "active"}>
                          {status[0].toUpperCase() + status.slice(1)}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <AddressChip address={m.agent} simulated={isDemo} />
                        <span className="font-mono text-xs text-muted">0 tUSD8 held</span>
                      </div>
                    </div>

                    {!m.revoked ? (
                      <Button
                        variant="destructive-outline"
                        size="sm"
                        disabled={isReadOnly}
                        onClick={() => setRevokeTarget(m)}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Revoke
                      </Button>
                    ) : null}
                  </div>

                  {/* Budget Ring + Bar */}
                  <div className="mt-5 flex flex-col sm:flex-row sm:items-center gap-5">
                    <BudgetRing pct={pct} status={status} />

                    <div className="flex-1 min-w-0 space-y-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <div>
                          <div className="text-xs text-muted">Rolling {periodHours}h budget</div>
                          <div className="font-mono text-xl font-semibold text-ink tabular">
                            {fmtUsd(used)}
                            <span className="text-sm font-normal text-muted">
                              {" "}
                              / {fmtUsd(m.periodBudget)} tUSD8
                            </span>
                          </div>
                        </div>
                        <span className="font-mono text-xs text-[var(--tone-ok-fg)] tabular">
                          {fmtUsd(m.remaining)} left
                        </span>
                      </div>

                      <div
                        className="h-2 w-full overflow-hidden rounded-full bg-recessed border border-line"
                        role="progressbar"
                        aria-label={`Mandate #${m.id} budget utilization`}
                        aria-valuenow={Math.min(100, pct)}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className={cn(
                            "h-full rounded-full transition-all duration-300",
                            pct >= 95
                              ? "bg-[var(--tone-danger-fg)]"
                              : pct >= 75
                                ? "bg-[var(--tone-warn-fg)]"
                                : "bg-accent",
                          )}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>

                      {/* Cap, Threshold, Expiry strip */}
                      <div className="grid grid-cols-3 gap-2 pt-1">
                        <div className="rounded-xl border border-line bg-recessed px-3 py-2">
                          <div className="text-[11px] text-muted">Per-tx cap</div>
                          <div className="font-mono text-sm font-semibold text-ink tabular">
                            {fmtUsd(m.perTxCap)}
                          </div>
                        </div>
                        <div className="rounded-xl border border-line bg-recessed px-3 py-2">
                          <div className="text-[11px] text-muted">Auto-pay</div>
                          <div className="font-mono text-sm font-semibold text-ink tabular">
                            ≤ {fmtUsd(m.approvalThreshold)}
                          </div>
                        </div>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <div className="rounded-xl border border-line bg-recessed px-3 py-2 cursor-default">
                              <div className="text-[11px] text-muted flex items-center gap-1">
                                <Clock className="h-3 w-3" aria-hidden="true" />
                                Expiry
                              </div>
                              <div className="font-mono text-sm font-semibold text-ink tabular">
                                {formatExpiryCountdown(m.expiresAt)}
                              </div>
                            </div>
                          </TooltipTrigger>
                          <TooltipContent>Expires {formatDateUtc(m.expiresAt)} UTC</TooltipContent>
                        </Tooltip>
                      </div>
                    </div>
                  </div>

                  {/* Allowlist avatar chips */}
                  <div className="mt-5 pt-4 border-t border-line flex flex-wrap items-center gap-2">
                    <span className="text-xs text-muted mr-1">Payees</span>
                    {m.allowedPayees && m.allowedPayees.length > 0 ? (
                      m.allowedPayees.map((h) => <PayeeAvatarChip key={h} handle={h} verified />)
                    ) : (
                      <Badge tone="rejected">
                        {m.restricted ? "Allowlist only" : m.verifiedPayeesOnly ? "Any verified" : "Any payee"}
                      </Badge>
                    )}
                  </div>
                </Card>
              );
            })
          )}
        </section>

        {/* Escalated Approvals column */}
        <section className="lg:col-span-5" aria-labelledby="approvals-title">
          <Card>
            <CardHeader className="border-b border-line pb-3.5">
              <CardTitle id="approvals-title">
                Approvals
                <Badge tone={pending.length > 0 ? "pending" : "rejected"}>
                  {pending.length}
                </Badge>
              </CardTitle>
              <InfoHint
                text="Payments above auto-pay threshold pause here with funds reserved until you sign."
                label="Approvals info"
              />
            </CardHeader>

            <CardContent className="pt-4">
              {pending.length === 0 ? (
                <EmptyState
                  icon={<Inbox className="h-5 w-5" />}
                  title="Queue clear"
                  subtitle="Payments above your threshold appear here."
                />
              ) : (
                <div className="space-y-3">
                  {pending.map((r) => {
                    const sus = isSuspicious(r.memo);
                    return (
                      <article
                        key={String(r.id)}
                        className="rounded-xl border border-line bg-recessed/60 p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-mono text-xl font-semibold text-ink tabular">
                            {fmtUsd(r.amount)}
                            <span className="ml-1 text-xs font-normal text-muted">tUSD8</span>
                          </div>
                          <Badge tone="pending">
                            {r.reason === 0 ? "Over threshold" : "Over budget"}
                          </Badge>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <PayeeAvatarChip handle={r.payee.handle} verified={r.payee.verified} />
                          <span className="font-mono text-xs text-muted">
                            Req #{String(r.id)}
                            {r.invoice ? ` · Inv #${String(r.invoiceId)}` : ""}
                          </span>
                        </div>

                        {r.memo ? (
                          <div
                            className={cn(
                              "rounded-lg border px-3 py-2 text-xs",
                              sus
                                ? "border-[var(--tone-danger-border)] bg-[var(--tone-danger-bg)] text-[var(--tone-danger-fg)]"
                                : "border-line bg-surface text-secondary",
                            )}
                          >
                            {sus ? (
                              <span className="inline-flex items-center gap-1 font-semibold mr-1.5">
                                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                                Injection risk:
                              </span>
                            ) : null}
                            <span className="line-clamp-2">“{r.memo}”</span>
                          </div>
                        ) : null}

                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <Button
                            size="sm"
                            disabled={isReadOnly}
                            onClick={() =>
                              send(`Approve ${fmtUsd(r.amount)} tUSD8 → ${r.payee.handle}`, {
                                address: vaultAddr,
                                abi: mandateVaultAbi,
                                functionName: "approveRequest",
                                args: [r.id],
                              })
                            }
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            Approve
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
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
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                            Reject
                          </Button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      </div>

      {/* Modals */}
      <CreateMandateDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        me={me}
        isDemo={isDemo}
        isReadOnly={isReadOnly}
        send={send}
      />

      <VaultFundsDialog
        open={fundsOpen}
        onOpenChange={setFundsOpen}
        state={state}
        isDemo={isDemo}
        isReadOnly={isReadOnly}
        send={send}
      />

      {/* Destructive confirmation: Freeze all agents */}
      <Dialog open={confirmFreeze} onOpenChange={setConfirmFreeze}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pause all agent mandates?</DialogTitle>
            <DialogDescription>
              MandateVault will reject every autonomous payment until you unfreeze.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" autoFocus onClick={() => setConfirmFreeze(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={isReadOnly}
              onClick={async () => {
                setConfirmFreeze(false);
                await send("Freeze all agents", {
                  address: vaultAddr,
                  abi: mandateVaultAbi,
                  functionName: "setFrozen",
                  args: [true],
                });
              }}
            >
              <Snowflake className="h-4 w-4" aria-hidden="true" />
              Freeze vault
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Destructive confirmation: Revoke mandate */}
      <Dialog open={Boolean(revokeTarget)} onOpenChange={(o) => !o && setRevokeTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revoke mandate #{revokeTarget ? String(revokeTarget.id) : ""}?</DialogTitle>
            <DialogDescription>
              {revokeTarget
                ? `Session key ${short(revokeTarget.agent)} loses vault access immediately and permanently.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" autoFocus onClick={() => setRevokeTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={isReadOnly || !revokeTarget}
              onClick={async () => {
                if (!revokeTarget) return;
                const target = revokeTarget;
                setRevokeTarget(null);
                await send(`Revoke mandate #${target.id}`, {
                  address: vaultAddr,
                  abi: mandateVaultAbi,
                  functionName: "revokeMandate",
                  args: [target.id],
                });
              }}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Revoke permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function VaultFundsDialog({
  open,
  onOpenChange,
  state,
  isDemo,
  isReadOnly,
  send,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  state: OwnerState;
  isDemo: boolean;
  isReadOnly: boolean;
  send: SendFn;
}) {
  const [mode, setMode] = useState<"deposit" | "withdraw">("deposit");
  const [amt, setAmt] = useState("10");
  const vaultAddr = dep?.vault ?? ("0x0000000000000000000000000000000000000000" as Address);
  const tokenAddr = dep?.token ?? ("0x0000000000000000000000000000000000000000" as Address);
  const parsed = usd(amt);
  const needsApprove = mode === "deposit" && !isDemo && state.allowance < parsed;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Vault funds</DialogTitle>
          <DialogDescription>
            Available: {fmtUsd(state.available)} tUSD8 · Wallet: {fmtUsd(state.walletBal)} tUSD8
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-recessed p-1 border border-line mb-4">
          {(["deposit", "withdraw"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={cn(
                "rounded-lg py-2 text-xs font-medium capitalize transition-colors cursor-pointer",
                mode === m ? "bg-surface text-ink shadow-xs" : "text-secondary hover:text-ink",
              )}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="vault-amount">Amount (tUSD8)</Label>
            <Input
              id="vault-amount"
              inputMode="decimal"
              value={amt}
              onChange={(e) => setAmt(e.target.value)}
              placeholder="0.00"
              className="font-mono tabular text-base"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {["5", "25", "100"].map((v) => (
              <Button key={v} variant="secondary" size="xs" className="font-mono" onClick={() => setAmt(v)}>
                {v}
              </Button>
            ))}
            {mode === "withdraw" ? (
              <Button
                variant="secondary"
                size="xs"
                className="font-mono"
                onClick={() => setAmt((Number(state.available) / 1_000_000).toString())}
              >
                Max
              </Button>
            ) : null}
          </div>
        </div>

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={isReadOnly || parsed <= 0n || (mode === "withdraw" && parsed > state.available)}
            onClick={async () => {
              if (mode === "deposit") {
                if (
                  !isDemo &&
                  state.allowance < parsed &&
                  !(await send(`Approve ${amt} tUSD8`, {
                    address: tokenAddr,
                    abi: erc20Abi,
                    functionName: "approve",
                    args: [vaultAddr, parsed],
                  }))
                ) {
                  return;
                }
                const ok = await send(`Deposit ${amt} tUSD8`, {
                  address: vaultAddr,
                  abi: mandateVaultAbi,
                  functionName: "deposit",
                  args: [parsed],
                });
                if (ok) onOpenChange(false);
              } else {
                const ok = await send(`Withdraw ${amt} tUSD8`, {
                  address: vaultAddr,
                  abi: mandateVaultAbi,
                  functionName: "withdraw",
                  args: [parsed],
                });
                if (ok) onOpenChange(false);
              }
            }}
          >
            {mode === "deposit" ? (
              <>
                <ArrowDownToLine className="h-4 w-4" aria-hidden="true" />
                {needsApprove ? "Approve & deposit" : "Deposit"}
              </>
            ) : (
              <>
                <ArrowUpFromLine className="h-4 w-4" aria-hidden="true" />
                Withdraw
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CreateMandateDialog({
  open,
  onOpenChange,
  me,
  isDemo,
  isReadOnly,
  send,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  me: Address;
  isDemo: boolean;
  isReadOnly: boolean;
  send: SendFn;
}) {
  const [f, setF] = useState({
    agent: isDemo ? "0x70997970C51812dc3A010C7d01b50e0d17dc79C8" : "",
    label: "API compute runner",
    perTx: "4",
    budget: "10",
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
    if (!isAddress(f.agent)) p.push("Valid 0x agent session address required.");
    else if (f.agent.toLowerCase() === me.toLowerCase()) p.push("Agent key must differ from owner.");
    if (Number(f.perTx) <= 0) p.push("Per-tx cap must exceed 0.");
    if (Number(f.threshold) < 0 || Number(f.threshold) > Number(f.perTx))
      p.push("Auto-pay threshold must be ≤ cap.");
    if (Number(f.budget) < Number(f.perTx)) p.push("Period budget must be ≥ cap.");
    if (Number(f.days) <= 0 || Number(f.days) > 90) p.push("Expiry must be 1–90 days.");
    return p;
  }, [f, me]);

  const parsedHandles = f.payees
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);

  const vaultAddr = dep?.vault ?? ("0x0000000000000000000000000000000000000000" as Address);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[36rem]">
        <DialogHeader>
          <DialogTitle>Create mandate</DialogTitle>
          <DialogDescription>Set on-chain spending bounds for an agent session key.</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="sm:col-span-2 space-y-1.5">
            <Label htmlFor="m-agent">Agent session key (0x)</Label>
            <Input id="m-agent" value={f.agent} onChange={set("agent")} placeholder="0x…" className="font-mono" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="m-label">Label</Label>
            <Input id="m-label" value={f.label} onChange={set("label")} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="m-payees">Allowlist handles</Label>
            <Input
              id="m-payees"
              value={f.payees}
              onChange={set("payees")}
              placeholder="acme-cloud, gpu-minutes"
              className="font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="m-threshold">Auto-pay ≤ (tUSD8)</Label>
            <Input id="m-threshold" value={f.threshold} onChange={set("threshold")} inputMode="decimal" className="font-mono tabular" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="m-pertx">Per-tx cap (tUSD8)</Label>
            <Input id="m-pertx" value={f.perTx} onChange={set("perTx")} inputMode="decimal" className="font-mono tabular" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="m-budget">Period budget (tUSD8)</Label>
            <Input id="m-budget" value={f.budget} onChange={set("budget")} inputMode="decimal" className="font-mono tabular" />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1.5">
              <Label htmlFor="m-hours">Window (h)</Label>
              <Input id="m-hours" value={f.hours} onChange={set("hours")} inputMode="numeric" className="font-mono tabular" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="m-days">Expiry (d)</Label>
              <Input id="m-days" value={f.days} onChange={set("days")} inputMode="numeric" className="font-mono tabular" />
            </div>
          </div>

          <label className="sm:col-span-2 flex items-center gap-2.5 text-sm text-ink pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={f.verified}
              onChange={set("verified")}
              className="h-4 w-4 rounded accent-[var(--accent)]"
            />
            <span>Verified payees only</span>
          </label>
        </div>

        {problems.length > 0 ? (
          <div role="alert" className="mt-3 rounded-xl border border-[var(--tone-danger-border)] bg-[var(--tone-danger-bg)] px-3.5 py-2.5 text-xs text-[var(--tone-danger-fg)]">
            {problems[0]}
          </div>
        ) : null}

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={isReadOnly || problems.length > 0}
            onClick={async () => {
              const nowSec = isDemo
                ? BigInt(Math.floor(Date.now() / 1000))
                : (await pc.getBlock()).timestamp;
              const ok = await send(`Grant "${f.label}"`, {
                address: vaultAddr,
                abi: mandateVaultAbi,
                functionName: "createMandate",
                args: [
                  {
                    agent: f.agent as Address,
                    perTxCap: usd(f.perTx),
                    periodBudget: usd(f.budget),
                    periodLength: BigInt(Math.max(3600, Math.round(Number(f.hours) * 3600))),
                    expiresAt: nowSec + BigInt(Math.round(Number(f.days) * 86400)),
                    approvalThreshold: usd(f.threshold),
                    verifiedPayeesOnly: f.verified,
                    label: f.label,
                  },
                  parsedHandles.map(handleId),
                  ...(isDemo ? [parsedHandles] : []),
                ],
              });
              if (ok) onOpenChange(false);
            }}
          >
            Sign mandate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
