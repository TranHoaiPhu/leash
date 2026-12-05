import {
  AlertTriangle,
  Bot,
  Check,
  Plus,
  Receipt,
  Search,
  Store,
  X,
  Zap,
} from "lucide-react";
import { useMemo, useState } from "react";
import { isAddress, parseUnits, type Address } from "viem";
import { invoiceBookAbi, mandateVaultAbi, payeeRegistryAbi } from "../../../shared/abi.ts";
import type { SendFn } from "./OwnerView.tsx";
import { AddressChip, EmptyState, PayeeAvatarChip, SkeletonRows } from "./Primitives.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Input, Label } from "@/components/ui/input.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import { deployment as dep } from "@/config.ts";
import {
  forgetPayee,
  handleId,
  isSuspicious,
  type EscalationRequest,
  type InvoiceRow,
  type MerchantState,
  type OwnerState,
} from "@/data.ts";
import { formatInteger, formatTokenAmount } from "@/i18n/format.ts";
import { useI18n, type MessageKey } from "@/i18n/index.tsx";
import { cn } from "@/lib/utils.ts";

type InvoiceState = "pending" | "paid" | "blocked" | "rejected";
type FilterKey = "all" | InvoiceState;

const usd = (s: string) => {
  try {
    return parseUnits(s.trim() || "0", 6);
  } catch {
    return 0n;
  }
};

function deriveInvoiceView(
  row: InvoiceRow,
  requestsByInvoice: Map<bigint, EscalationRequest>,
): {
  state: InvoiceState;
  labelKey: MessageKey;
  reasonKey?: MessageKey;
  request?: EscalationRequest;
} {
  const req = requestsByInvoice.get(row.id);
  const sus = row.memoKey === "demo.memo.injection" || isSuspicious(row.memo);

  if (row.status === 2) return { state: "paid", labelKey: "agent.status.paid", request: req };
  if (row.status === 3 || req?.status === 3) {
    return { state: "rejected", labelKey: "agent.status.rejected", request: req };
  }
  if (sus) {
    return { state: "blocked", labelKey: "agent.status.blocked", reasonKey: "agent.reason.injection", request: req };
  }
  if (!row.payee.verified) {
    return { state: "blocked", labelKey: "agent.status.blocked", reasonKey: "agent.reason.lookalike", request: req };
  }
  return { state: "pending", labelKey: "agent.status.pending", request: req };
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
  const { t, locale } = useI18n();
  const [filter, setFilter] = useState<FilterKey>("all");
  const [query, setQuery] = useState("");
  const [issueOpen, setIssueOpen] = useState(false);
  const [registryOpen, setRegistryOpen] = useState(false);

  const vaultAddr = dep?.vault ?? ("0x0000000000000000000000000000000000000000" as Address);
  const activeMandates = ownerState?.mandates.filter((m) => m.active && !m.revoked) ?? [];

  const requestsByInvoice = useMemo(() => {
    const map = new Map<bigint, EscalationRequest>();
    for (const r of ownerState?.requests ?? []) {
      if (r.invoiceId && !map.has(r.invoiceId)) map.set(r.invoiceId, r);
    }
    return map;
  }, [ownerState?.requests]);

  const enriched = useMemo(
    () =>
      invoices.map((row) => ({
        row,
        memoText: row.memoKey ? t(row.memoKey) : row.memo,
        meta: deriveInvoiceView(row, requestsByInvoice),
      })),
    [invoices, requestsByInvoice, t],
  );

  const counts = useMemo(() => {
    const c: Record<FilterKey, number> = { all: enriched.length, pending: 0, paid: 0, blocked: 0, rejected: 0 };
    for (const item of enriched) c[item.meta.state] += 1;
    return c;
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enriched.filter(({ row, memoText, meta }) => {
      if (filter !== "all" && meta.state !== filter) return false;
      if (!q) return true;
      return (
        row.payee.handle.toLowerCase().includes(q) ||
        memoText.toLowerCase().includes(q) ||
        String(row.id).includes(q)
      );
    });
  }, [enriched, filter, query]);

  const filterTabs: [FilterKey, MessageKey][] = [
    ["all", "agent.filter.all"],
    ["pending", "agent.filter.pending"],
    ["paid", "agent.filter.paid"],
    ["blocked", "agent.filter.blocked"],
    ["rejected", "agent.filter.rejected"],
  ];

  return (
    <div className="space-y-5">
      {/* Compact active session strip */}
      {activeMandates.length > 0 ? (
        <div className="card-surface rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent border border-accent-border">
              <Bot className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold text-ink truncate">
              {activeMandates[0].labelKey ? t(activeMandates[0].labelKey) : activeMandates[0].label}
            </span>
            <AddressChip address={activeMandates[0].agent} simulated={isDemo} />
            <Badge tone="paid" dot pulse>
              {formatInteger(0, locale)} tUSD8
            </Badge>
          </div>
          <div className="flex items-center gap-3 font-mono text-xs text-secondary tabular">
            <span>{t("agent.remaining", { amount: formatTokenAmount(activeMandates[0].remaining, locale) })}</span>
          </div>
        </div>
      ) : null}

      {/* Toolbar: Filters + Search + Merchant Dialog CTAs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label={t("agent.filterAria")}>
          {filterTabs.map(([key, labelKey]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              onClick={() => setFilter(key)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                filter === key
                  ? "border-accent-border bg-accent-soft text-accent"
                  : "border-line bg-surface text-secondary hover:text-ink hover:bg-recessed",
              )}
            >
              <span>{t(labelKey)}</span>
              <span className="font-mono text-[11px] opacity-75 tabular">{formatInteger(counts[key], locale)}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative w-full sm:w-52">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("agent.searchPlaceholder")}
              aria-label={t("agent.searchAria")}
              className="h-9 pl-8 text-xs"
            />
          </div>

          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" className="flex-1 sm:flex-none" onClick={() => setRegistryOpen(true)}>
              <Store className="h-3.5 w-3.5" aria-hidden="true" />
              {t("agent.payeeBtn")}
            </Button>
            <Button size="sm" className="flex-1 sm:flex-none" disabled={isReadOnly} onClick={() => setIssueOpen(true)}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {t("agent.issueBtn")}
            </Button>
          </div>
        </div>
      </div>

      {/* Invoices Table (Desktop) + Stacked Cards (Mobile) */}
      <Card className="overflow-hidden">
        {loading && invoices.length === 0 ? (
          <SkeletonRows count={4} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Receipt className="h-5 w-5" />}
            title={t("agent.emptyTitle")}
            subtitle={filter !== "all" || query ? t("agent.emptyFiltered") : t("agent.emptyDefault")}
            action={
              filter !== "all" || query ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setFilter("all");
                    setQuery("");
                  }}
                >
                  {t("agent.clearFilters")}
                </Button>
              ) : (
                <Button size="sm" disabled={isReadOnly} onClick={() => setIssueOpen(true)}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {t("agent.issueBtn")}
                </Button>
              )
            }
          />
        ) : (
          <>
            {/* Desktop semantic data table */}
            <div
              tabIndex={0}
              role="region"
              aria-label={t("agent.tableAria")}
              className="hidden md:block overflow-x-auto"
            >
              <table className="w-full border-collapse text-left text-sm">
                <caption className="sr-only">{t("agent.tableCaption")}</caption>
                <thead className="sticky top-0 z-10 bg-recessed border-b border-line text-xs font-medium text-muted">
                  <tr>
                    <th scope="col" className="py-3 pl-5 pr-3 w-16">
                      {t("agent.col.id")}
                    </th>
                    <th scope="col" className="py-3 px-3">
                      {t("agent.col.payee")}
                    </th>
                    <th scope="col" className="py-3 px-3">
                      {t("agent.col.memo")}
                    </th>
                    <th scope="col" className="py-3 px-3 text-right">
                      {t("agent.col.amount")}
                    </th>
                    <th scope="col" className="py-3 px-3">
                      {t("agent.col.status")}
                    </th>
                    <th scope="col" className="py-3 pl-3 pr-5 text-right">
                      {t("agent.col.actions")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.map(({ row, memoText, meta }) => {
                    const pendingReq = meta.request?.status === 1 ? meta.request : undefined;
                    const sus = row.memoKey === "demo.memo.injection" || isSuspicious(row.memo);
                    return (
                      <tr
                        key={String(row.id)}
                        className={cn(
                          "transition-colors hover:bg-recessed/50",
                          meta.state === "blocked" && "bg-[var(--tone-danger-bg)]/35",
                        )}
                      >
                        <th scope="row" className="py-3.5 pl-5 pr-3 font-mono text-xs font-medium text-muted tabular">
                          #{String(row.id)}
                        </th>
                        <td className="py-3.5 px-3">
                          <PayeeAvatarChip handle={row.payee.handle} verified={row.payee.verified} />
                        </td>
                        <td className="py-3.5 px-3 max-w-[260px]">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <div className="flex items-center gap-1.5 min-w-0 cursor-default">
                                {sus ? (
                                  <AlertTriangle
                                    className="h-3.5 w-3.5 shrink-0 text-[var(--tone-danger-fg)]"
                                    aria-label={t("agent.injectionIconAria")}
                                  />
                                ) : null}
                                <span
                                  className={cn(
                                    "truncate text-xs",
                                    sus ? "text-[var(--tone-danger-fg)] font-medium" : "text-secondary",
                                  )}
                                >
                                  {memoText || "—"}
                                </span>
                              </div>
                            </TooltipTrigger>
                            {memoText ? <TooltipContent>{memoText}</TooltipContent> : null}
                          </Tooltip>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono text-sm font-semibold text-ink tabular whitespace-nowrap">
                          {formatTokenAmount(row.amount, locale)}
                          <span className="ml-1 text-[11px] font-normal text-muted">tUSD8</span>
                        </td>
                        <td className="py-3.5 px-3">
                          {meta.reasonKey ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="inline-flex cursor-default">
                                  <Badge tone={meta.state} dot>
                                    {t(meta.labelKey)}
                                  </Badge>
                                </span>
                              </TooltipTrigger>
                              <TooltipContent>{t(meta.reasonKey)}</TooltipContent>
                            </Tooltip>
                          ) : (
                            <Badge tone={meta.state} dot>
                              {t(meta.labelKey)}
                            </Badge>
                          )}
                        </td>
                        <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                          {pendingReq ? (
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                size="xs"
                                disabled={isReadOnly}
                                onClick={() =>
                                  send(
                                    t("owner.approvals.approveAction", {
                                      amount: formatTokenAmount(pendingReq.amount, locale),
                                      payee: row.payee.handle,
                                    }),
                                    {
                                      address: vaultAddr,
                                      abi: mandateVaultAbi,
                                      functionName: "approveRequest",
                                      args: [pendingReq.id],
                                    },
                                  )
                                }
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                {t("owner.approvals.approve")}
                              </Button>
                              <Button
                                variant="secondary"
                                size="xs"
                                disabled={isReadOnly}
                                onClick={() =>
                                  send(t("owner.approvals.rejectAction", { id: pendingReq.id.toString() }), {
                                    address: vaultAddr,
                                    abi: mandateVaultAbi,
                                    functionName: "rejectRequest",
                                    args: [pendingReq.id],
                                  })
                                }
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                                {t("owner.approvals.reject")}
                              </Button>
                            </div>
                          ) : isDemo && meta.state === "pending" ? (
                            <Button
                              size="xs"
                              disabled={isReadOnly}
                              onClick={() =>
                                send(
                                  t("agent.payAction", {
                                    id: row.id.toString(),
                                    amount: formatTokenAmount(row.amount, locale),
                                  }),
                                  {
                                    address: vaultAddr,
                                    abi: mandateVaultAbi,
                                    functionName: "agentPayInvoice",
                                    args: [row.id],
                                  },
                                )
                              }
                            >
                              <Zap className="h-3 w-3" aria-hidden="true" />
                              {t("agent.pay")}
                            </Button>
                          ) : (
                            <span className="font-mono text-xs text-muted">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked cards (< 768px) */}
            <div className="md:hidden divide-y divide-line">
              {filtered.map(({ row, memoText, meta }) => {
                const pendingReq = meta.request?.status === 1 ? meta.request : undefined;
                const sus = row.memoKey === "demo.memo.injection" || isSuspicious(row.memo);
                return (
                  <article
                    key={String(row.id)}
                    className={cn(
                      "p-4 space-y-3",
                      meta.state === "blocked" && "bg-[var(--tone-danger-bg)]/30",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-xs text-muted tabular">#{String(row.id)}</span>
                        <PayeeAvatarChip handle={row.payee.handle} verified={row.payee.verified} />
                      </div>
                      <Badge tone={meta.state} dot>
                        {t(meta.labelKey)}
                      </Badge>
                    </div>

                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs text-muted">
                        {meta.reasonKey ? t(meta.reasonKey) : t("agent.invoiceAmount")}
                      </span>
                      <span className="font-mono text-lg font-semibold text-ink tabular">
                        {formatTokenAmount(row.amount, locale)}{" "}
                        <span className="text-xs font-normal text-muted">tUSD8</span>
                      </span>
                    </div>

                    {memoText ? (
                      <p
                        className={cn(
                          "text-xs truncate",
                          sus ? "text-[var(--tone-danger-fg)] font-medium" : "text-secondary",
                        )}
                      >
                        {memoText}
                      </p>
                    ) : null}

                    {pendingReq ? (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <Button
                          size="sm"
                          disabled={isReadOnly}
                          onClick={() =>
                            send(
                              t("owner.approvals.approveAction", {
                                amount: formatTokenAmount(pendingReq.amount, locale),
                                payee: row.payee.handle,
                              }),
                              {
                                address: vaultAddr,
                                abi: mandateVaultAbi,
                                functionName: "approveRequest",
                                args: [pendingReq.id],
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
                            send(t("owner.approvals.rejectAction", { id: pendingReq.id.toString() }), {
                              address: vaultAddr,
                              abi: mandateVaultAbi,
                              functionName: "rejectRequest",
                              args: [pendingReq.id],
                            })
                          }
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          {t("owner.approvals.reject")}
                        </Button>
                      </div>
                    ) : isDemo && meta.state === "pending" ? (
                      <Button
                        size="sm"
                        className="w-full"
                        disabled={isReadOnly}
                        onClick={() =>
                          send(
                            t("agent.payAction", {
                              id: row.id.toString(),
                              amount: formatTokenAmount(row.amount, locale),
                            }),
                            {
                              address: vaultAddr,
                              abi: mandateVaultAbi,
                              functionName: "agentPayInvoice",
                              args: [row.id],
                            },
                          )
                        }
                      >
                        <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                        {t("agent.pay")}
                      </Button>
                    ) : null}
                  </article>
                );
              })}
            </div>
          </>
        )}
      </Card>

      {/* Dialogs for InvoiceBook & PayeeRegistry */}
      <IssueInvoiceDialog
        open={issueOpen}
        onOpenChange={setIssueOpen}
        me={me}
        isReadOnly={isReadOnly}
        send={send}
      />

      <PayeeRegistryDialog
        open={registryOpen}
        onOpenChange={setRegistryOpen}
        merchant={merchant}
        isDemo={isDemo}
        isReadOnly={isReadOnly}
        send={send}
      />
    </div>
  );
}

function IssueInvoiceDialog({
  open,
  onOpenChange,
  me,
  isReadOnly,
  send,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  me: Address;
  isReadOnly: boolean;
  send: SendFn;
}) {
  const { t } = useI18n();
  const [inv, setInv] = useState({
    billTo: me as string,
    amount: "1.25",
    days: "14",
    memo: t("agent.issueDialog.defaultMemo"),
  });
  const invoiceBookAddr = dep?.invoiceBook ?? ("0x0000000000000000000000000000000000000000" as Address);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("agent.issueDialog.title")}</DialogTitle>
          <DialogDescription>{t("agent.issueDialog.desc")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="inv-billto">{t("agent.issueDialog.billTo")}</Label>
            <Input
              id="inv-billto"
              value={inv.billTo}
              onChange={(e) => setInv({ ...inv, billTo: e.target.value })}
              className="font-mono"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="inv-amt">{t("owner.fundsDialog.amountLabel")}</Label>
              <Input
                id="inv-amt"
                inputMode="decimal"
                value={inv.amount}
                onChange={(e) => setInv({ ...inv, amount: e.target.value })}
                className="font-mono tabular"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inv-days">{t("agent.issueDialog.dueDays")}</Label>
              <Input
                id="inv-days"
                inputMode="numeric"
                value={inv.days}
                onChange={(e) => setInv({ ...inv, days: e.target.value })}
                className="font-mono tabular"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="inv-memo">{t("agent.col.memo")}</Label>
            <Input
              id="inv-memo"
              value={inv.memo}
              onChange={(e) => setInv({ ...inv, memo: e.target.value })}
              placeholder={t("agent.issueDialog.memoPlaceholder")}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button
            disabled={isReadOnly || !isAddress(inv.billTo) || usd(inv.amount) <= 0n}
            onClick={async () => {
              const ok = await send(t("agent.issueDialog.action", { amount: inv.amount }), {
                address: invoiceBookAddr,
                abi: invoiceBookAbi,
                functionName: "createInvoice",
                args: [
                  inv.billTo as Address,
                  usd(inv.amount),
                  BigInt(Math.floor(Date.now() / 1000) + Math.max(1, Number(inv.days || "14")) * 86400),
                  inv.memo,
                ],
              });
              if (ok) onOpenChange(false);
            }}
          >
            {t("agent.issueBtn")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PayeeRegistryDialog({
  open,
  onOpenChange,
  merchant,
  isDemo,
  isReadOnly,
  send,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  merchant?: MerchantState;
  isDemo: boolean;
  isReadOnly: boolean;
  send: SendFn;
}) {
  const { t } = useI18n();
  const [reg, setReg] = useState({ handle: "", name: "", uri: "" });
  const registryAddr = dep?.registry ?? ("0x0000000000000000000000000000000000000000" as Address);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("agent.payeeDialog.title")}</DialogTitle>
          <DialogDescription>{t("agent.payeeDialog.desc")}</DialogDescription>
        </DialogHeader>

        {merchant?.payee ? (
          <div className="rounded-xl border border-line bg-recessed p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-ink">{merchant.payee.displayName}</span>
              <Badge tone={merchant.payee.verified ? "paid" : "pending"} dot>
                {merchant.payee.verified ? t("agent.payeeDialog.verified") : t("agent.filter.pending")}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <PayeeAvatarChip handle={merchant.payee.handle} verified={merchant.payee.verified} />
              <AddressChip address={merchant.payee.wallet} simulated={isDemo} />
            </div>
          </div>
        ) : (
          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="reg-handle">{t("agent.payeeDialog.handle")}</Label>
              <Input
                id="reg-handle"
                value={reg.handle}
                onChange={(e) => setReg({ ...reg, handle: e.target.value.toLowerCase() })}
                placeholder="acme-cloud"
                className="font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reg-name">{t("agent.payeeDialog.displayName")}</Label>
              <Input
                id="reg-name"
                value={reg.name}
                onChange={(e) => setReg({ ...reg, name: e.target.value })}
                placeholder="Acme Cloud Ltd"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reg-uri">{t("agent.payeeDialog.metadataUrl")}</Label>
              <Input
                id="reg-uri"
                value={reg.uri}
                onChange={(e) => setReg({ ...reg, uri: e.target.value })}
                placeholder="https://example.com/payee.json"
              />
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {t("common.close")}
          </Button>
          {!merchant?.payee ? (
            <Button
              disabled={isReadOnly || reg.handle.trim().length < 3 || !reg.name.trim()}
              onClick={async () => {
                forgetPayee(handleId(reg.handle));
                const ok = await send(t("agent.payeeDialog.registerAction", { handle: reg.handle }), {
                  address: registryAddr,
                  abi: payeeRegistryAbi,
                  functionName: "register",
                  args: [reg.handle.trim(), reg.name.trim(), reg.uri.trim()],
                });
                if (ok) onOpenChange(false);
              }}
            >
              {t("agent.payeeDialog.registerBtn")}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
