import {
  AlertTriangle,
  ArrowDownToLine,
  CheckCircle2,
  Clock,
  KeyRound,
  Receipt,
  RefreshCw,
  ScrollText,
  Search,
  ShieldOff,
  Store,
} from "lucide-react";
import { useMemo, useState } from "react";
import { EmptyState, SkeletonRows, TxRef } from "./Primitives.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import { Input } from "@/components/ui/input.tsx";
import { formatFeedItem, type FeedCategory, type FeedItem } from "@/data.ts";
import { formatInteger } from "@/i18n/format.ts";
import { useI18n, type MessageKey } from "@/i18n/index.tsx";
import { cn } from "@/lib/utils.ts";

type AuditFilter = "all" | FeedCategory;

const FILTERS: [AuditFilter, MessageKey][] = [
  ["all", "audit.filter.all"],
  ["payment", "audit.filter.payment"],
  ["approval", "audit.filter.approval"],
  ["mandate", "audit.filter.mandate"],
  ["vault", "audit.filter.vault"],
  ["invoice", "audit.filter.invoice"],
  ["payee", "audit.filter.payee"],
];

function kindToTone(kind: FeedItem["kind"]): "paid" | "pending" | "blocked" | "rejected" {
  if (kind === "ok") return "paid";
  if (kind === "warn") return "pending";
  if (kind === "danger") return "blocked";
  return "rejected";
}

function EventIcon({ item }: { item: FeedItem }) {
  const cat = item.category;
  if (item.kind === "danger") return <ShieldOff className="h-4 w-4" aria-hidden="true" />;
  if (item.kind === "warn") return <Clock className="h-4 w-4" aria-hidden="true" />;
  if (cat === "payment") return <CheckCircle2 className="h-4 w-4" aria-hidden="true" />;
  if (cat === "mandate") return <KeyRound className="h-4 w-4" aria-hidden="true" />;
  if (cat === "vault") return <ArrowDownToLine className="h-4 w-4" aria-hidden="true" />;
  if (cat === "invoice") return <Receipt className="h-4 w-4" aria-hidden="true" />;
  if (cat === "payee") return <Store className="h-4 w-4" aria-hidden="true" />;
  return <ScrollText className="h-4 w-4" aria-hidden="true" />;
}

export function AuditView({
  items,
  loading,
  error,
  isDemo,
  onRefresh,
}: {
  items?: FeedItem[];
  loading: boolean;
  error?: string;
  isDemo: boolean;
  onRefresh: () => void;
}) {
  const { t, locale } = useI18n();
  const [filter, setFilter] = useState<AuditFilter>("all");
  const [query, setQuery] = useState("");

  const formatted = useMemo(() => {
    if (!items) return undefined;
    return items.map((item) => ({ item, text: formatFeedItem(item, t, locale) }));
  }, [items, t, locale]);

  const counts = useMemo(() => {
    const map: Record<AuditFilter, number> = {
      all: items?.length ?? 0,
      payment: 0,
      approval: 0,
      mandate: 0,
      vault: 0,
      invoice: 0,
      payee: 0,
    };
    for (const item of items ?? []) map[item.category] += 1;
    return map;
  }, [items]);

  const filtered = useMemo(() => {
    if (!formatted) return [];
    const q = query.trim().toLowerCase();
    return formatted.filter(({ item, text }) => {
      if (filter !== "all" && item.category !== filter) return false;
      if (!q) return true;
      return (
        text.title.toLowerCase().includes(q) ||
        text.detail.toLowerCase().includes(q) ||
        item.tx.toLowerCase().includes(q) ||
        String(item.block).includes(q)
      );
    });
  }, [formatted, filter, query]);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label={t("audit.filterAria")}>
          {FILTERS.map(([key, labelKey]) => (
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

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-52 sm:flex-none">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("audit.searchPlaceholder")}
              aria-label={t("audit.searchAria")}
              className="h-9 pl-8 text-xs"
            />
          </div>

          <Button
            variant="secondary"
            size="icon"
            onClick={onRefresh}
            disabled={loading}
            aria-label={t("audit.refreshAria")}
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Vertical Timeline */}
      <Card className="p-5 sm:p-6">
        {error ? (
          <EmptyState
            icon={<AlertTriangle className="h-5 w-5" />}
            title={t("audit.errorTitle")}
            subtitle={error}
            action={
              <Button variant="secondary" size="sm" onClick={onRefresh}>
                {t("owner.retry")}
              </Button>
            }
          />
        ) : !formatted ? (
          <SkeletonRows count={6} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<ScrollText className="h-5 w-5" />}
            title={t("audit.emptyTitle")}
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
              ) : undefined
            }
          />
        ) : (
          <ol className="relative space-y-4 before:absolute before:left-[17px] before:top-3 before:bottom-3 before:w-px before:bg-line">
            {filtered.map(({ item, text }) => {
              const tone = kindToTone(item.kind);
              return (
                <li key={item.key} className="relative pl-12">
                  {/* Timeline icon node */}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute left-0 top-1 inline-flex h-9 w-9 items-center justify-center rounded-xl border",
                      tone === "paid" && "border-[var(--tone-ok-border)] bg-[var(--tone-ok-bg)] text-[var(--tone-ok-fg)]",
                      tone === "pending" && "border-[var(--tone-warn-border)] bg-[var(--tone-warn-bg)] text-[var(--tone-warn-fg)]",
                      tone === "blocked" && "border-[var(--tone-danger-border)] bg-[var(--tone-danger-bg)] text-[var(--tone-danger-fg)]",
                      tone === "rejected" && "border-line-strong bg-recessed text-secondary",
                    )}
                  >
                    <EventIcon item={item} />
                  </span>

                  <div className="rounded-xl border border-line bg-recessed/45 px-4 py-3 hover:border-line-strong transition-colors">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="text-sm font-medium text-ink">{text.title}</span>
                        <Badge tone={tone}>{text.badge || t("audit.badge.event")}</Badge>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="font-mono text-xs text-muted tabular">
                          #{item.block.toString()}
                        </span>
                        <TxRef hash={item.tx} simulated={item.simulated || isDemo} />
                      </div>
                    </div>

                    {text.detail ? (
                      <p className="mt-1 text-xs text-secondary truncate">{text.detail}</p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Card>
    </div>
  );
}
