import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  Clock,
  Cpu,
  Inbox,
  KeyRound,
  PauseCircle,
  Plus,
  Receipt,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { erc20Abi, isAddress, parseUnits, type Address } from "viem";
import { mandateVaultAbi } from "../../../shared/abi.ts";
import { AddressChip, EmptyState, PayeeAvatarChip, SkeletonRows } from "./Primitives.tsx";
import { SpendAnalytics } from "./SpendAnalytics.tsx";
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
import { handleId, isSuspicious, short, type FeedItem, type Mandate, type OwnerState } from "@/data.ts";
import {
  formatDateUtc,
  formatExpiryCountdown,
  formatInteger,
  formatPercent,
  formatTokenAmount,
  formatUsd,
} from "@/i18n/format.ts";
import { useI18n } from "@/i18n/index.tsx";
import { POLICY_TEMPLATES, type PolicyTemplate, type PolicyTemplateId } from "@/lib/policyTemplates.ts";
import { cn } from "@/lib/utils.ts";

export type SendFn = (
  label: string,
  req: { address: Address; abi: any; functionName: string; args: any[]; meta?: Record<string, unknown> },
) => Promise<boolean | void>;

const TEMPLATE_ICONS: Record<PolicyTemplateId, typeof Receipt> = {
  saas: Receipt,
  gpu: Cpu,
  micro: Zap,
  strict: ShieldCheck,
};

const usd = (s: string) => {
  const cleaned = s.trim();
  if (!cleaned || Number.isNaN(Number(cleaned)) || Number(cleaned) < 0) return 0n;
  try {
    return parseUnits(cleaned, 6);
  } catch {
    return 0n;
  }
};

function BudgetRing({ pct, status }: { pct: number; status: "active" | "frozen" | "revoked" | "expired" }) {
  const { t, locale } = useI18n();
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
        <span className="font-mono text-base font-semibold text-ink tabular">
          {formatPercent(clamped, locale)}
        </span>
        <span className="text-[10px] uppercase tracking-wider text-muted">{t("owner.mandates.used")}</span>
      </div>
    </div>
  );
}

export function OwnerView({
  me,
  state,
  feed,
  loading,
  error,
  isDemo,
  isReadOnly,
  send,
  onRefresh,
}: {
  me: Address;
  state?: OwnerState;
  feed?: FeedItem[];
  loading: boolean;
  error?: string;
  isDemo: boolean;
  isReadOnly: boolean;
  send: SendFn;
  onRefresh: () => void;
}) {
  const { t, locale } = useI18n();
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<PolicyTemplate | null>(null);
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
          title={t("owner.vaultUnavailable")}
          subtitle={error}
          action={
            <Button variant="secondary" size="sm" onClick={onRefresh}>
              {t("owner.retry")}
            </Button>
          }
        />
      </Card>
    );
  }

  if (!state) return null;

  const pending = state.requests.filter((r) => r.status === 1);
  const activeMandates = state.mandates.filter((m) => m.active && !m.revoked);
  const primaryMandate = activeMandates[0] ?? state.mandates[0];
  const vaultAddr = dep?.vault ?? ("0x0000000000000000000000000000000000000000" as Address);

  const openWithTemplate = (tpl: PolicyTemplate | null) => {
    setSelectedTemplate(tpl);
    setCreateOpen(true);
  };

  return (
    <div className="space-y-5">
      {/* Emergency frozen banner */}
      {state.frozen ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--tone-danger-border)] bg-[var(--tone-danger-bg)] px-5 py-3.5"
        >
          <div className="flex items-center gap-2.5 text-sm font-medium text-[var(--tone-danger-fg)]">
            <Snowflake className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t("owner.frozenBanner")}</span>
          </div>
          <Button
            size="sm"
            disabled={isReadOnly}
            onClick={() =>
              send(t("owner.unfreezeAction"), {
                address: vaultAddr,
                abi: mandateVaultAbi,
                functionName: "setFrozen",
                args: [false],
              })
            }
          >
            {t("owner.unfreeze")}
          </Button>
        </div>
      ) : null}

      {/* Top Treasury KPI strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="card-surface rounded-2xl px-4 py-3.5 min-w-0">
          <div className="flex items-center justify-between gap-1 text-xs text-muted">
            <span className="truncate">{t("owner.kpi.available")}</span>
            <InfoHint text={t("owner.kpi.availableHint")} label={t("owner.kpi.availableHintAria")} />
          </div>
          <div className="mt-1.5 font-mono text-lg sm:text-xl font-semibold text-ink tabular truncate">
            {formatTokenAmount(state.available, locale)}
            <span className="ml-1 text-xs font-normal text-muted">tUSD8</span>
          </div>
        </div>

        <div className="card-surface rounded-2xl px-4 py-3.5 min-w-0">
          <div className="flex items-center justify-between gap-1 text-xs text-muted">
            <span className="truncate">{t("owner.kpi.reserved")}</span>
            <InfoHint text={t("owner.kpi.reservedHint")} label={t("owner.kpi.reservedHintAria")} />
          </div>
          <div className="mt-1.5 font-mono text-lg sm:text-xl font-semibold text-ink tabular truncate">
            {formatTokenAmount(state.reserved, locale)}
            <span className="ml-1 text-xs font-normal text-muted">tUSD8</span>
          </div>
        </div>

        <div className="card-surface rounded-2xl px-4 py-3.5 min-w-0">
          <div className="text-xs text-muted truncate">{t("owner.kpi.wallet")}</div>
          <div className="mt-1.5 font-mono text-lg sm:text-xl font-semibold text-ink tabular truncate">
            {formatTokenAmount(state.walletBal, locale)}
            <span className="ml-1 text-xs font-normal text-muted">tUSD8</span>
          </div>
        </div>

        <div className="card-surface rounded-2xl px-4 py-3.5 min-w-0">
          <div className="text-xs text-muted truncate">{t("owner.kpi.status")}</div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {state.frozen ? (
              <Badge tone="blocked" dot>
                {t("owner.status.frozen")}
              </Badge>
            ) : activeMandates.length > 0 ? (
              <Badge tone="paid" dot pulse>
                {t("owner.status.active")}
              </Badge>
            ) : (
              <Badge tone="rejected" dot>
                {t("owner.status.idle")}
              </Badge>
            )}
            <span className="font-mono text-xs text-muted tabular">
              {t("owner.liveCount", { count: formatInteger(activeMandates.length, locale) })}
            </span>
          </div>
        </div>
      </div>

      {/* Primary Action Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <Button size="lg" disabled={isReadOnly} onClick={() => openWithTemplate(null)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t("owner.action.createMandate")}
        </Button>
        <Button variant="secondary" size="lg" disabled={isReadOnly} onClick={() => setFundsOpen(true)}>
          <ArrowDownToLine className="h-4 w-4" aria-hidden="true" />
          {t("owner.action.topUp")}
        </Button>
        <Button
          variant={state.frozen ? "default" : "destructive-outline"}
          size="lg"
          disabled={isReadOnly}
          onClick={() => {
            if (state.frozen) {
              send(t("owner.unfreezeAction"), {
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
          {state.frozen ? t("owner.action.resumeAgents") : t("owner.action.pauseAll")}
        </Button>

        {isAevum && !isDemo && state.walletBal === 0n ? (
          <Button variant="ghost" size="sm" asChild className="ml-auto">
            <a href="https://faucet.qday.info/en" target="_blank" rel="noreferrer">
              {t("owner.action.claimFaucet")}
            </a>
          </Button>
        ) : null}
      </div>

      {/* Policy Templates Gallery (4 one-click cards opening prefilled Create Mandate) */}
      <section aria-labelledby="templates-heading" className="space-y-2.5">
        <h2 id="templates-heading" className="text-xs font-semibold uppercase tracking-wider text-muted">
          {t("templates.title")}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {POLICY_TEMPLATES.map((tpl) => {
            const Icon = TEMPLATE_ICONS[tpl.id];
            const name = t(tpl.nameKey);
            return (
              <button
                key={tpl.id}
                type="button"
                disabled={isReadOnly}
                aria-label={t("templates.applyAria", { name })}
                onClick={() => openWithTemplate(tpl)}
                className="card-surface rounded-2xl p-3.5 text-left transition-colors hover:border-accent-border hover:bg-elevated cursor-pointer disabled:opacity-50 disabled:pointer-events-none flex flex-col justify-between gap-3"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-line bg-recessed text-accent">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-semibold text-ink leading-snug">{name}</span>
                </div>

                <dl className="grid grid-cols-3 gap-1.5 rounded-xl border border-line bg-recessed px-2.5 py-2 text-center">
                  <div className="min-w-0">
                    <dt className="text-[10px] text-muted truncate">{t("templates.metricCap")}</dt>
                    <dd className="font-mono text-xs font-semibold text-ink tabular truncate">
                      {formatUsd(tpl.perTxNum, locale)}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[10px] text-muted truncate">{t("templates.metricBudget")}</dt>
                    <dd className="font-mono text-xs font-semibold text-ink tabular truncate">
                      {formatUsd(tpl.budgetNum, locale)}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[10px] text-muted truncate">{t("templates.metricAuto")}</dt>
                    <dd className="font-mono text-xs font-semibold text-accent tabular truncate">
                      {formatUsd(tpl.thresholdNum, locale)}
                    </dd>
                  </div>
                </dl>
              </button>
            );
          })}
        </div>
      </section>

      {/* Rolling 24h Spend Analytics + Per-Payee Breakdown */}
      <SpendAnalytics mandate={primaryMandate} feed={feed} />

      {/* Main 2-column grid: Big Mandate Card(s) + Escalated Approvals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Mandates column */}
        <section className="lg:col-span-7 space-y-4" aria-labelledby="mandates-title">
          <div className="flex items-center justify-between">
            <h2 id="mandates-title" className="text-sm font-semibold text-ink flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-accent" aria-hidden="true" />
              <span>{t("owner.mandates.title")}</span>
              <span className="font-mono text-xs font-normal text-muted tabular">
                ({formatInteger(state.mandates.length, locale)})
              </span>
            </h2>
          </div>

          {state.mandates.length === 0 ? (
            <Card>
              <EmptyState
                icon={<KeyRound className="h-5 w-5" />}
                title={t("owner.mandates.emptyTitle")}
                subtitle={t("owner.mandates.emptySubtitle")}
                action={
                  <Button size="sm" disabled={isReadOnly} onClick={() => openWithTemplate(null)}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    {t("owner.action.createMandate")}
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
              const statusLabel =
                status === "active"
                  ? t("owner.status.active")
                  : status === "revoked"
                    ? t("owner.status.revoked")
                    : status === "frozen"
                      ? t("owner.status.frozen")
                      : t("owner.status.expired");
              const tone =
                status === "active" ? "paid" : status === "expired" ? "rejected" : "blocked";
              const periodHours = Math.max(1, Math.round(Number(m.periodLength) / 3600));
              const displayLabel = m.labelKey ? t(m.labelKey) : m.label;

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
                          {displayLabel}
                        </h3>
                        <Badge tone={tone} dot pulse={status === "active"}>
                          {statusLabel}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <AddressChip address={m.agent} simulated={isDemo} />
                        <span className="font-mono text-xs text-muted">{t("owner.mandates.zeroHeld")}</span>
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
                        {t("owner.mandates.revoke")}
                      </Button>
                    ) : null}
                  </div>

                  {/* Budget Ring + Bar */}
                  <div className="mt-5 flex flex-col sm:flex-row sm:items-center gap-5">
                    <BudgetRing pct={pct} status={status} />

                    <div className="flex-1 min-w-0 space-y-3">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div>
                          <div className="text-xs text-muted">
                            {t("owner.mandates.rollingBudget", { hours: periodHours })}
                          </div>
                          <div className="font-mono text-xl font-semibold text-ink tabular">
                            {formatTokenAmount(used, locale)}
                            <span className="text-sm font-normal text-muted">
                              {" "}
                              / {formatTokenAmount(m.periodBudget, locale)} tUSD8
                            </span>
                          </div>
                        </div>
                        <span className="font-mono text-xs text-[var(--tone-ok-fg)] tabular">
                          {t("owner.mandates.left", { amount: formatTokenAmount(m.remaining, locale) })}
                        </span>
                      </div>

                      <div
                        className="h-2 w-full overflow-hidden rounded-full bg-recessed border border-line"
                        role="progressbar"
                        aria-label={t("owner.mandates.budgetAria", { id: m.id.toString() })}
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
                        <div className="rounded-xl border border-line bg-recessed px-3 py-2 min-w-0">
                          <div className="text-[11px] text-muted truncate">{t("owner.mandates.perTxCap")}</div>
                          <div className="font-mono text-sm font-semibold text-ink tabular truncate">
                            {formatTokenAmount(m.perTxCap, locale)}
                          </div>
                        </div>
                        <div className="rounded-xl border border-line bg-recessed px-3 py-2 min-w-0">
                          <div className="text-[11px] text-muted truncate">{t("owner.mandates.autoPay")}</div>
                          <div className="font-mono text-sm font-semibold text-ink tabular truncate">
                            ≤ {formatTokenAmount(m.approvalThreshold, locale)}
                          </div>
                        </div>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <div className="rounded-xl border border-line bg-recessed px-3 py-2 cursor-default min-w-0">
                              <div className="text-[11px] text-muted flex items-center gap-1 truncate">
                                <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                                <span className="truncate">{t("owner.mandates.expiry")}</span>
                              </div>
                              <div className="font-mono text-sm font-semibold text-ink tabular truncate">
                                {formatExpiryCountdown(m.expiresAt, locale, t("owner.status.expired"))}
                              </div>
                            </div>
                          </TooltipTrigger>
                          <TooltipContent>
                            {t("owner.mandates.expiresTooltip", { date: formatDateUtc(m.expiresAt, locale) })}
                          </TooltipContent>
                        </Tooltip>
                      </div>
                    </div>
                  </div>

                  {/* Allowlist avatar chips */}
                  <div className="mt-5 pt-4 border-t border-line flex flex-wrap items-center gap-2">
                    <span className="text-xs text-muted mr-1">{t("owner.mandates.payees")}</span>
                    {m.allowedPayees && m.allowedPayees.length > 0 ? (
                      m.allowedPayees.map((h) => <PayeeAvatarChip key={h} handle={h} verified />)
                    ) : (
                      <Badge tone="rejected">
                        {m.restricted
                          ? t("owner.mandates.allowlistOnly")
                          : m.verifiedPayeesOnly
                            ? t("owner.mandates.anyVerified")
                            : t("owner.mandates.anyPayee")}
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
                <span>{t("owner.approvals.title")}</span>
                <Badge tone={pending.length > 0 ? "pending" : "rejected"}>
                  {formatInteger(pending.length, locale)}
                </Badge>
              </CardTitle>
              <InfoHint text={t("owner.approvals.hint")} label={t("owner.approvals.hintAria")} />
            </CardHeader>

            <CardContent className="pt-4">
              {pending.length === 0 ? (
                <EmptyState
                  icon={<Inbox className="h-5 w-5" />}
                  title={t("owner.approvals.emptyTitle")}
                  subtitle={t("owner.approvals.emptySubtitle")}
                />
              ) : (
                <div className="space-y-3">
                  {pending.map((r) => {
                    const memoText = r.memoKey ? t(r.memoKey) : r.memo;
                    const sus = r.memoKey === "demo.memo.injection" || isSuspicious(r.memo);
                    return (
                      <article
                        key={String(r.id)}
                        className="rounded-xl border border-line bg-recessed/60 p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="font-mono text-xl font-semibold text-ink tabular">
                            {formatTokenAmount(r.amount, locale)}
                            <span className="ml-1 text-xs font-normal text-muted">tUSD8</span>
                          </div>
                          <Badge tone="pending">
                            {r.reason === 0 ? t("owner.approvals.overThreshold") : t("owner.approvals.overBudget")}
                          </Badge>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <PayeeAvatarChip handle={r.payee.handle} verified={r.payee.verified} />
                          <span className="font-mono text-xs text-muted">
                            {t("owner.approvals.reqShort", { id: r.id.toString() })}
                            {r.invoice ? ` · ${t("owner.approvals.invShort", { id: r.invoiceId.toString() })}` : ""}
                          </span>
                        </div>

                        {memoText ? (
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
                                {t("owner.approvals.injectionRisk")}
                              </span>
                            ) : null}
                            <span className="line-clamp-2">“{memoText}”</span>
                          </div>
                        ) : null}

                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <Button
                            size="sm"
                            disabled={isReadOnly}
                            onClick={() =>
                              send(
                                t("owner.approvals.approveAction", {
                                  amount: formatTokenAmount(r.amount, locale),
                                  payee: r.payee.handle,
                                }),
                                {
                                  address: vaultAddr,
                                  abi: mandateVaultAbi,
                                  functionName: "approveRequest",
                                  args: [r.id],
                                },
                              )
                            }
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            {t("owner.approvals.approve")}
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={isReadOnly}
                            onClick={() =>
                              send(t("owner.approvals.rejectAction", { id: r.id.toString() }), {
                                address: vaultAddr,
                                abi: mandateVaultAbi,
                                functionName: "rejectRequest",
                                args: [r.id],
                              })
                            }
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                            {t("owner.approvals.reject")}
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
        initialTemplate={selectedTemplate}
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
            <DialogTitle>{t("owner.freezeDialog.title")}</DialogTitle>
            <DialogDescription>{t("owner.freezeDialog.desc")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" autoFocus onClick={() => setConfirmFreeze(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              variant="destructive"
              disabled={isReadOnly}
              onClick={async () => {
                setConfirmFreeze(false);
                await send(t("owner.freezeDialog.action"), {
                  address: vaultAddr,
                  abi: mandateVaultAbi,
                  functionName: "setFrozen",
                  args: [true],
                });
              }}
            >
              <Snowflake className="h-4 w-4" aria-hidden="true" />
              {t("owner.freezeDialog.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Destructive confirmation: Revoke mandate */}
      <Dialog open={Boolean(revokeTarget)} onOpenChange={(o) => !o && setRevokeTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t("owner.revokeDialog.title", { id: revokeTarget ? revokeTarget.id.toString() : "" })}
            </DialogTitle>
            <DialogDescription>
              {revokeTarget
                ? t("owner.revokeDialog.desc", { agent: short(revokeTarget.agent) })
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" autoFocus onClick={() => setRevokeTarget(null)}>
              {t("common.cancel")}
            </Button>
            <Button
              variant="destructive"
              disabled={isReadOnly || !revokeTarget}
              onClick={async () => {
                if (!revokeTarget) return;
                const target = revokeTarget;
                setRevokeTarget(null);
                await send(t("owner.revokeDialog.action", { id: target.id.toString() }), {
                  address: vaultAddr,
                  abi: mandateVaultAbi,
                  functionName: "revokeMandate",
                  args: [target.id],
                });
              }}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {t("owner.revokeDialog.confirm")}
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
  const { t, locale } = useI18n();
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
          <DialogTitle>{t("owner.fundsDialog.title")}</DialogTitle>
          <DialogDescription>
            {t("owner.fundsDialog.desc", {
              available: formatTokenAmount(state.available, locale),
              wallet: formatTokenAmount(state.walletBal, locale),
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-recessed p-1 border border-line mb-4">
          {(["deposit", "withdraw"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={cn(
                "rounded-lg py-2 text-xs font-medium transition-colors cursor-pointer",
                mode === m ? "bg-surface text-ink shadow-xs" : "text-secondary hover:text-ink",
              )}
            >
              {m === "deposit" ? t("owner.fundsDialog.deposit") : t("owner.fundsDialog.withdraw")}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="vault-amount">{t("owner.fundsDialog.amountLabel")}</Label>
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
                {t("owner.fundsDialog.max")}
              </Button>
            ) : null}
          </div>
        </div>

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button
            disabled={isReadOnly || parsed <= 0n || (mode === "withdraw" && parsed > state.available)}
            onClick={async () => {
              if (mode === "deposit") {
                if (
                  !isDemo &&
                  state.allowance < parsed &&
                  !(await send(t("owner.fundsDialog.approveAction", { amount: amt }), {
                    address: tokenAddr,
                    abi: erc20Abi,
                    functionName: "approve",
                    args: [vaultAddr, parsed],
                  }))
                ) {
                  return;
                }
                const ok = await send(t("owner.fundsDialog.depositAction", { amount: amt }), {
                  address: vaultAddr,
                  abi: mandateVaultAbi,
                  functionName: "deposit",
                  args: [parsed],
                });
                if (ok) onOpenChange(false);
              } else {
                const ok = await send(t("owner.fundsDialog.withdrawAction", { amount: amt }), {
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
                {needsApprove ? t("owner.fundsDialog.approveAndDeposit") : t("owner.fundsDialog.deposit")}
              </>
            ) : (
              <>
                <ArrowUpFromLine className="h-4 w-4" aria-hidden="true" />
                {t("owner.fundsDialog.withdraw")}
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
  initialTemplate,
  me,
  isDemo,
  isReadOnly,
  send,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initialTemplate: PolicyTemplate | null;
  me: Address;
  isDemo: boolean;
  isReadOnly: boolean;
  send: SendFn;
}) {
  const { t, locale } = useI18n();
  const [activeTpl, setActiveTpl] = useState<PolicyTemplateId | null>(initialTemplate?.id ?? null);
  const [f, setF] = useState({
    agent: isDemo ? "0x70997970C51812dc3A010C7d01b50e0d17dc79C8" : "",
    label: t("demo.defaultCreateLabel"),
    perTx: "4",
    budget: "10",
    hours: "24",
    threshold: "2",
    days: "30",
    verified: true,
    payees: "acme-cloud, gpu-minutes",
  });

  const applyTemplate = (tpl: PolicyTemplate) => {
    setActiveTpl(tpl.id);
    setF((prev) => ({
      ...prev,
      label: t(tpl.nameKey),
      perTx: tpl.perTx,
      budget: tpl.budget,
      threshold: tpl.threshold,
      hours: tpl.hours,
      days: tpl.days,
      verified: tpl.verified,
      payees: tpl.payees,
    }));
  };

  useEffect(() => {
    if (open && initialTemplate) {
      applyTemplate(initialTemplate);
    } else if (open && !initialTemplate) {
      setActiveTpl(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialTemplate]);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  const problems = useMemo(() => {
    const p: string[] = [];
    if (!isAddress(f.agent)) p.push(t("owner.createDialog.errAgentAddr"));
    else if (f.agent.toLowerCase() === me.toLowerCase()) p.push(t("owner.createDialog.errSameOwner"));
    if (Number(f.perTx) <= 0) p.push(t("owner.createDialog.errCapZero"));
    if (Number(f.threshold) < 0 || Number(f.threshold) > Number(f.perTx))
      p.push(t("owner.createDialog.errThreshold"));
    if (Number(f.budget) < Number(f.perTx)) p.push(t("owner.createDialog.errBudget"));
    if (Number(f.days) <= 0 || Number(f.days) > 90) p.push(t("owner.createDialog.errExpiry"));
    return p;
  }, [f, me, t]);

  const parsedHandles = f.payees
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);

  const vaultAddr = dep?.vault ?? ("0x0000000000000000000000000000000000000000" as Address);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[38rem]">
        <DialogHeader>
          <DialogTitle>{t("owner.createDialog.title")}</DialogTitle>
          <DialogDescription>{t("owner.createDialog.desc")}</DialogDescription>
        </DialogHeader>

        {/* One-click policy template gallery inside Create Mandate */}
        <div className="mb-4 space-y-2">
          <div className="text-xs font-medium text-secondary">{t("templates.title")}</div>
          <div className="grid grid-cols-2 gap-2">
            {POLICY_TEMPLATES.map((tpl) => {
              const Icon = TEMPLATE_ICONS[tpl.id];
              const isSelected = activeTpl === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className={cn(
                    "rounded-xl border p-2.5 text-left transition-colors cursor-pointer space-y-1.5",
                    isSelected
                      ? "border-accent-border bg-accent-soft"
                      : "border-line bg-recessed hover:border-line-strong",
                  )}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                    <span className="text-xs font-semibold text-ink truncate">{t(tpl.nameKey)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-1 font-mono text-[11px] text-secondary tabular">
                    <span>{formatUsd(tpl.perTxNum, locale)}</span>
                    <span>/</span>
                    <span>{formatUsd(tpl.budgetNum, locale)}</span>
                    <span>/</span>
                    <span className="text-accent">{formatUsd(tpl.thresholdNum, locale)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="sm:col-span-2 space-y-1.5">
            <Label htmlFor="m-agent">{t("owner.createDialog.agentLabel")}</Label>
            <Input id="m-agent" value={f.agent} onChange={set("agent")} placeholder="0x…" className="font-mono" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="m-label">{t("owner.createDialog.labelField")}</Label>
            <Input id="m-label" value={f.label} onChange={set("label")} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="m-payees">{t("owner.createDialog.allowlistField")}</Label>
            <Input
              id="m-payees"
              value={f.payees}
              onChange={set("payees")}
              placeholder="acme-cloud, gpu-minutes"
              className="font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="m-threshold">{t("owner.createDialog.autoPayField")}</Label>
            <Input id="m-threshold" value={f.threshold} onChange={set("threshold")} inputMode="decimal" className="font-mono tabular" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="m-pertx">{t("owner.createDialog.perTxField")}</Label>
            <Input id="m-pertx" value={f.perTx} onChange={set("perTx")} inputMode="decimal" className="font-mono tabular" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="m-budget">{t("owner.createDialog.budgetField")}</Label>
            <Input id="m-budget" value={f.budget} onChange={set("budget")} inputMode="decimal" className="font-mono tabular" />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1.5">
              <Label htmlFor="m-hours">{t("owner.createDialog.windowField")}</Label>
              <Input id="m-hours" value={f.hours} onChange={set("hours")} inputMode="numeric" className="font-mono tabular" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="m-days">{t("owner.createDialog.expiryField")}</Label>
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
            <span>{t("owner.createDialog.verifiedOnly")}</span>
          </label>
        </div>

        {problems.length > 0 ? (
          <div role="alert" className="mt-3 rounded-xl border border-[var(--tone-danger-border)] bg-[var(--tone-danger-bg)] px-3.5 py-2.5 text-xs text-[var(--tone-danger-fg)]">
            {problems[0]}
          </div>
        ) : null}

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button
            disabled={isReadOnly || problems.length > 0}
            onClick={async () => {
              const nowSec = isDemo
                ? BigInt(Math.floor(Date.now() / 1000))
                : (await pc.getBlock()).timestamp;
              const ok = await send(t("owner.createDialog.grantAction", { label: f.label }), {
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
            {t("owner.createDialog.signMandate")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
