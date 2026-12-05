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
import type { FeedCategory, FeedItem } from "@/data.ts";
import { cn } from "@/lib/utils.ts";

type AuditFilter = "all" | FeedCategory;

const FILTERS: [AuditFilter, string][] = [
  ["all", "All"],
  ["payment", "Payments"],
  ["approval", "Approvals"],
  ["mandate", "Mandates"],
  ["vault", "Vault"],
  ["invoice", "Invoices"],
  ["payee", "Payees"],
];

function inferCategory(item: FeedItem): FeedCategory {
  if (item.category) return item.category;
  if (item.title.startsWith("Paid ")) return "payment";
  if (item.title.includes("Approval") || item.title.includes("request")) return "approval";
  if (item.title.includes("Mandate")) return "mandate";
  if (item.title.includes("Invoice")) return "invoice";
  if (item.title.includes("Payee")) return "payee";
  return "vault";
}

function kindToTone(kind: FeedItem["kind"]): "paid" | "pending" | "blocked" | "rejected" {
  if (kind === "ok") return "paid";
  if (kind === "warn") return "pending";
  if (kind === "danger") return "blocked";
  return "rejected";
}

function EventIcon({ item }: { item: FeedItem }) {
  const cat = inferCategory(item);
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
  const [filter, setFilter] = useState<AuditFilter>("all");
  const [query, setQuery] = useState("");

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
    for (const item of items ?? []) map[inferCategory(item)] += 1;
    return map;
  }, [items]);

  const filtered = useMemo(() => {
    if (!items) return [];
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter !== "all" && inferCategory(item) !== filter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.detail.toLowerCase().includes(q) ||
        item.tx.toLowerCase().includes(q) ||
        String(item.block).includes(q)
      );
    });
  }, [items, filter, query]);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Audit categories">
          {FILTERS.map(([key, label]) => (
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
              <span>{label}</span>
              <span className="font-mono text-[11px] opacity-75 tabular">{counts[key]}</span>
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
              placeholder="Search tx, block, handle…"
              aria-label="Search audit log"
              className="h-9 pl-8 text-xs"
            />
          </div>

          <Button
            variant="secondary"
            size="icon"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh audit timeline"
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
            title="Could not load events"
            subtitle={error}
            action={
              <Button variant="secondary" size="sm" onClick={onRefresh}>
                Retry
              </Button>
            }
          />
        ) : !items ? (
          <SkeletonRows count={6} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<ScrollText className="h-5 w-5" />}
            title="No matching events"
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
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <ol className="relative space-y-4 before:absolute before:left-[17px] before:top-3 before:bottom-3 before:w-px before:bg-line">
            {filtered.map((item) => {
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
                        <span className="text-sm font-medium text-ink">{item.title}</span>
                        <Badge tone={tone}>{item.badge ?? item.eventName ?? "Event"}</Badge>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="font-mono text-xs text-muted tabular">
                          #{item.block.toString()}
                        </span>
                        <TxRef hash={item.tx} simulated={item.simulated || isDemo} />
                      </div>
                    </div>

                    {item.detail ? (
                      <p className="mt-1 text-xs text-secondary truncate">{item.detail}</p>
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
