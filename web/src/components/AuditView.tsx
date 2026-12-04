import { useMemo, useState } from "react";
import { AlertTriangle, RefreshCw, ScrollText, Search } from "lucide-react";
import { chain } from "../config.ts";
import type { FeedCategory, FeedItem } from "../data.ts";
import { EmptyState, SkeletonRows, StatusTag, TxRef, type Tone } from "./Primitives.tsx";

type AuditFilter = "all" | FeedCategory;

const FILTER_LABELS: [AuditFilter, string][] = [
  ["all", "All events"],
  ["payment", "Payments"],
  ["approval", "Approvals"],
  ["mandate", "Mandates"],
  ["vault", "Vault"],
  ["invoice", "Invoices"],
  ["payee", "Payees"],
];

function kindToTone(kind: FeedItem["kind"]): Tone {
  if (kind === "ok") return "success";
  if (kind === "warn") return "warning";
  if (kind === "danger") return "danger";
  return "info";
}

function inferCategory(item: FeedItem): FeedCategory {
  if (item.category) return item.category;
  if (item.title.startsWith("Paid ")) return "payment";
  if (item.title.includes("Approval") || item.title.includes("request")) return "approval";
  if (item.title.includes("Mandate")) return "mandate";
  if (item.title.includes("Invoice")) return "invoice";
  if (item.title.includes("Payee")) return "payee";
  return "vault";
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
    for (const item of items ?? []) {
      map[inferCategory(item)] += 1;
    }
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
        String(item.block).includes(q) ||
        (item.badge ?? "").toLowerCase().includes(q)
      );
    });
  }, [items, filter, query]);

  return (
    <section className="panel" aria-labelledby="audit-heading">
      <div className="panel-head">
        <div>
          <h2 id="audit-heading" className="panel-title">
            <ScrollText size={16} strokeWidth={1.9} className="panel-title-icon" />
            On-chain audit log
            {items && (
              <StatusTag tone="neutral" dot={false}>
                {items.length} events
              </StatusTag>
            )}
          </h2>
          <p className="panel-sub">
            {isDemo
              ? "Reconstructed from simulated MandateVault, InvoiceBook, and PayeeRegistry logs matching QDay Aevum (44005)."
              : `Read directly from ${chain.name} event logs — every grant, payment, escalation, approval, and revocation.`}
          </p>
        </div>

        <button type="button" className="btn btn-secondary btn-sm" onClick={onRefresh} disabled={loading}>
          <RefreshCw size={13} strokeWidth={2} className={loading ? "spin" : undefined} />
          Refresh
        </button>
      </div>

      <div className="toolbar">
        <div className="filter-pills" role="tablist" aria-label="Audit event categories">
          {FILTER_LABELS.map(([key, label]) => (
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
            placeholder="Search handle, mandate, block, tx…"
            aria-label="Search audit log"
          />
        </div>
      </div>

      {error && (
        <EmptyState
          icon={<AlertTriangle size={18} strokeWidth={1.8} />}
          title="Could not read event logs"
          description={error}
          action={
            <button type="button" className="btn btn-secondary btn-sm" onClick={onRefresh}>
              Retry
            </button>
          }
        />
      )}

      {!error && !items && <SkeletonRows count={6} />}

      {!error && items && filtered.length === 0 && (
        <EmptyState
          icon={<ScrollText size={18} strokeWidth={1.7} />}
          title="No audit events match this view"
          description="Try selecting a different category or clearing your search query."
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
      )}

      {!error && items && filtered.length > 0 && (
        <>
          <div className="table-wrap desktop-only">
            <table className="data-table audit-table">
              <thead>
                <tr>
                  <th className="col-badge">Event</th>
                  <th>Summary</th>
                  <th>Details</th>
                  <th className="col-num">Block</th>
                  <th className="col-tx">Transaction</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.key}>
                    <td className="col-badge">
                      <StatusTag tone={kindToTone(item.kind)}>{item.badge ?? item.eventName ?? "Event"}</StatusTag>
                    </td>
                    <td className="cell-strong">{item.title}</td>
                    <td className="cell-muted audit-detail">{item.detail}</td>
                    <td className="col-num mono tabular text-muted">#{item.block.toString()}</td>
                    <td className="col-tx">
                      <TxRef hash={item.tx} simulated={item.simulated || isDemo} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mobile-cards mobile-only">
            {filtered.map((item) => (
              <div key={item.key} className="mobile-card">
                <div className="mobile-card-top">
                  <StatusTag tone={kindToTone(item.kind)}>{item.badge ?? item.eventName ?? "Event"}</StatusTag>
                  <span className="mono text-muted">#{item.block.toString()}</span>
                </div>
                <div className="cell-strong">{item.title}</div>
                <div className="cell-muted">{item.detail}</div>
                <div className="mobile-card-foot">
                  <TxRef hash={item.tx} simulated={item.simulated || isDemo} />
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
