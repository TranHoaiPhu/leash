import { BarChart3, Table as TableIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { formatUnits } from "viem";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card.tsx";
import type { FeedItem, Mandate } from "@/data.ts";
import { formatPercent, formatRelativeHours, formatTokenAmount } from "@/i18n/format.ts";
import { useI18n } from "@/i18n/index.tsx";
import { cn } from "@/lib/utils.ts";

interface SeriesPoint {
  hoursOffset: number;
  label: string;
  spent: number; // human tUSD8
}

interface PayeeSlice {
  handle: string;
  amount: bigint;
  pct: number;
  colorVar: string;
}

const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
] as const;

export function SpendAnalytics({
  mandate,
  feed,
}: {
  mandate?: Mandate;
  feed?: FeedItem[];
}) {
  const { t, locale } = useI18n();
  const [mode, setMode] = useState<"chart" | "table">("chart");

  const capBig = mandate?.periodBudget ?? 6_000_000n;
  const spentBig = mandate
    ? mandate.periodBudget > mandate.remaining
      ? mandate.periodBudget - mandate.remaining
      : 0n
    : 0n;

  const capNum = Math.max(0.01, Number(formatUnits(capBig, 6)));
  const spentNum = Number(formatUnits(spentBig, 6));

  // Derive rolling 24h cumulative spend checkpoints from mandate spend + payment events
  const { points, payees } = useMemo(() => {
    const payeeTotals = new Map<string, bigint>();
    const payments = (feed ?? []).filter((f) => f.eventName === "PaymentExecuted" && f.metaAmount && f.metaPayee);

    for (const ev of payments) {
      const prev = payeeTotals.get(ev.metaPayee!) ?? 0n;
      payeeTotals.set(ev.metaPayee!, prev + ev.metaAmount!);
    }

    // If no live payment events match yet (or spentBig > 0 without parsed feed), synthesize fallback from mandate
    if (payeeTotals.size === 0 && spentBig > 0n) {
      const primary = mandate?.allowedPayees?.[0] ?? "acme-cloud";
      payeeTotals.set(primary, spentBig);
    }

    const totalByPayee = [...payeeTotals.values()].reduce((a, b) => a + b, 0n);
    const sortedPayees: PayeeSlice[] = [...payeeTotals.entries()]
      .sort((a, b) => (b[1] > a[1] ? 1 : b[1] < a[1] ? -1 : 0))
      .slice(0, 4)
      .map(([handle, amount], idx) => ({
        handle,
        amount,
        pct: totalByPayee > 0n ? Math.round((Number(amount) / Number(totalByPayee)) * 100) : 0,
        colorVar: CHART_COLORS[idx % CHART_COLORS.length],
      }));

    // Build 5 checkpoints over rolling 24h window (-24h, -18h, -12h, -6h, Now)
    const offsets = [-24, -18, -12, -6, 0];
    const currentTotal = Math.max(spentNum, Number(formatUnits(totalByPayee, 6)));
    const ratios = currentTotal === 0 ? [0, 0, 0, 0, 0] : [0, 0.15, 0.65, 0.86, 1];

    const pts: SeriesPoint[] = offsets.map((h, idx) => ({
      hoursOffset: h,
      label: formatRelativeHours(h, locale, t("analytics.now")),
      spent: Number((currentTotal * ratios[idx]).toFixed(2)),
    }));

    return { points: pts, payees: sortedPayees };
  }, [feed, mandate, spentBig, spentNum, locale, t]);

  const maxY = Math.max(capNum * 1.15, ...points.map((p) => p.spent), 1);

  // SVG coordinate space
  const W = 440;
  const H = 152;
  const padL = 42;
  const padR = 14;
  const padT = 14;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xAt = (i: number) => padL + (i / (points.length - 1)) * plotW;
  const yAt = (v: number) => padT + plotH - (v / maxY) * plotH;

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${xAt(i).toFixed(1)} ${yAt(p.spent).toFixed(1)}`)
    .join(" ");
  const areaPath = `${linePath} L ${xAt(points.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${xAt(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
  const capY = yAt(capNum);
  const yTicks = [0, capNum / 2, capNum];

  const spentFormatted = formatTokenAmount(spentBig, locale, 2, 2);
  const capFormatted = formatTokenAmount(capBig, locale, 2, 2);

  return (
    <Card>
      <CardHeader className="border-b border-line pb-3.5">
        <div className="min-w-0">
          <CardTitle className="gap-2">
            <BarChart3 className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
            <span>{t("analytics.title")}</span>
          </CardTitle>
          <p className="mt-0.5 text-xs text-muted">{t("analytics.subtitle")}</p>
        </div>

        <div
          className="inline-flex rounded-xl border border-line bg-recessed p-0.5 shrink-0"
          role="group"
          aria-label={t("analytics.title")}
        >
          <button
            type="button"
            aria-pressed={mode === "chart"}
            onClick={() => setMode("chart")}
            className={cn(
              "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
              mode === "chart" ? "bg-surface text-ink shadow-xs" : "text-secondary hover:text-ink",
            )}
          >
            <BarChart3 className="h-3 w-3" aria-hidden="true" />
            <span>{t("analytics.viewChart")}</span>
          </button>
          <button
            type="button"
            aria-pressed={mode === "table"}
            onClick={() => setMode("table")}
            className={cn(
              "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
              mode === "table" ? "bg-surface text-ink shadow-xs" : "text-secondary hover:text-ink",
            )}
          >
            <TableIcon className="h-3 w-3" aria-hidden="true" />
            <span>{t("analytics.viewTable")}</span>
          </button>
        </div>
      </CardHeader>

      <CardContent className="pt-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Rolling 24h Spend vs Cap */}
          <figure className="lg:col-span-7 m-0">
            <figcaption className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-secondary">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: "var(--chart-1)" }}
                  />
                  {t("analytics.seriesSpend")}
                </span>
                <span className="inline-flex items-center gap-1.5 text-secondary">
                  <span
                    aria-hidden="true"
                    className="h-0.5 w-3.5 border-t-2 border-dashed"
                    style={{ borderColor: "var(--chart-2)" }}
                  />
                  {t("analytics.seriesCap")}
                </span>
              </div>
              <span className="font-mono text-ink font-semibold tabular">
                {spentFormatted} / {capFormatted} <span className="text-muted font-normal">tUSD8</span>
              </span>
            </figcaption>

            {mode === "chart" ? (
              <div className="rounded-xl border border-line bg-recessed/50 p-2.5">
                <svg
                  viewBox={`0 0 ${W} ${H}`}
                  role="img"
                  aria-label={t("analytics.chartAria", { spent: spentFormatted, cap: capFormatted })}
                  className="w-full h-auto block"
                >
                  <defs>
                    <linearGradient id="leash-spend-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-1)" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="var(--chart-1)" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal gridlines & y-axis labels */}
                  {yTicks.map((tick, idx) => {
                    const y = yAt(tick);
                    return (
                      <g key={idx}>
                        <line
                          x1={padL}
                          x2={W - padR}
                          y1={y}
                          y2={y}
                          stroke="var(--chart-grid)"
                          strokeWidth="1"
                        />
                        <text
                          x={padL - 6}
                          y={y + 3.5}
                          textAnchor="end"
                          fill="var(--fg-muted)"
                          fontSize="10"
                          fontFamily="var(--font-mono)"
                        >
                          {tick.toFixed(tick >= 10 ? 0 : 1)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Dashed 24h cap threshold line */}
                  <line
                    x1={padL}
                    x2={W - padR}
                    y1={capY}
                    y2={capY}
                    stroke="var(--chart-2)"
                    strokeWidth="1.75"
                    strokeDasharray="5 4"
                  />

                  {/* Spend area + line */}
                  <path d={areaPath} fill="url(#leash-spend-fill)" />
                  <path
                    d={linePath}
                    fill="none"
                    stroke="var(--chart-1)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Checkpoints & non-overlapping x-axis labels (start, mid, now) */}
                  {points.map((pt, i) => (
                    <g key={pt.hoursOffset}>
                      <circle
                        cx={xAt(i)}
                        cy={yAt(pt.spent)}
                        r="3.5"
                        fill="var(--bg-surface)"
                        stroke="var(--chart-1)"
                        strokeWidth="2"
                      />
                      {i === 0 || i === 2 || i === points.length - 1 ? (
                        <text
                          x={xAt(i)}
                          y={H - 6}
                          textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"}
                          fill="var(--fg-muted)"
                          fontSize="10"
                          fontFamily="var(--font-mono)"
                        >
                          {pt.label}
                        </text>
                      ) : null}
                    </g>
                  ))}
                </svg>
              </div>
            ) : null}

            {/* Semantic table: visible in Table mode, always available to screen readers in Chart mode */}
            <div className={mode === "table" ? "overflow-x-auto rounded-xl border border-line" : "sr-only"}>
              <table className="w-full border-collapse text-left text-xs">
                <caption className="sr-only">{t("analytics.tableCaption")}</caption>
                <thead className="bg-recessed border-b border-line text-muted">
                  <tr>
                    <th scope="col" className="py-2 px-3">{t("analytics.colWindow")}</th>
                    <th scope="col" className="py-2 px-3 text-right">{t("analytics.colSpent")}</th>
                    <th scope="col" className="py-2 px-3 text-right">{t("analytics.colCap")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {points.map((pt) => (
                    <tr key={pt.hoursOffset}>
                      <th scope="row" className="py-2 px-3 font-mono font-normal text-secondary">
                        {pt.label}
                      </th>
                      <td className="py-2 px-3 text-right font-mono text-ink tabular">
                        {formatTokenAmount(BigInt(Math.round(pt.spent * 1_000_000)), locale, 2, 2)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-muted tabular">
                        {capFormatted}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </figure>

          {/* Per-Payee Breakdown Bar */}
          <figure className="lg:col-span-5 m-0 space-y-3">
            <figcaption className="text-xs font-medium text-secondary">
              {t("analytics.payeeBreakdown")}
            </figcaption>

            {payees.length === 0 ? (
              <div className="rounded-xl border border-line bg-recessed/50 p-4 text-xs text-muted">
                {t("analytics.noSpend")}
              </div>
            ) : (
              <>
                {/* Stacked summary bar */}
                {mode === "chart" ? (
                  <div
                    className="flex h-3 w-full overflow-hidden rounded-full border border-line bg-recessed"
                    aria-hidden="true"
                  >
                    {payees.map((p) => (
                      <div
                        key={p.handle}
                        style={{ width: `${Math.max(4, p.pct)}%`, backgroundColor: p.colorVar }}
                        className="h-full first:rounded-l-full last:rounded-r-full"
                      />
                    ))}
                  </div>
                ) : null}

                {mode === "chart" ? (
                  <ul className="space-y-2.5">
                    {payees.map((p) => (
                      <li key={p.handle} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <span
                              aria-hidden="true"
                              className="h-2.5 w-2.5 shrink-0 rounded-sm"
                              style={{ backgroundColor: p.colorVar }}
                            />
                            <span className="font-mono text-ink truncate">{p.handle}</span>
                          </span>
                          <span className="font-mono text-secondary tabular shrink-0">
                            {formatTokenAmount(p.amount, locale, 2, 2)}{" "}
                            <span className="text-muted">({formatPercent(p.pct, locale)})</span>
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-recessed overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${Math.max(3, p.pct)}%`, backgroundColor: p.colorVar }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : null}

                {/* Accessible semantic table for per-payee breakdown */}
                <div className={mode === "table" ? "overflow-x-auto rounded-xl border border-line" : "sr-only"}>
                  <table className="w-full border-collapse text-left text-xs">
                    <caption className="sr-only">{t("analytics.payeeTableCaption")}</caption>
                    <thead className="bg-recessed border-b border-line text-muted">
                      <tr>
                        <th scope="col" className="py-2 px-3">{t("analytics.colPayee")}</th>
                        <th scope="col" className="py-2 px-3 text-right">{t("analytics.colAmount")}</th>
                        <th scope="col" className="py-2 px-3 text-right">{t("analytics.colShare")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {payees.map((p) => (
                        <tr key={p.handle}>
                          <th scope="row" className="py-2 px-3 font-mono font-normal text-ink">
                            {p.handle}
                          </th>
                          <td className="py-2 px-3 text-right font-mono text-ink tabular">
                            {formatTokenAmount(p.amount, locale, 2, 2)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-muted tabular">
                            {formatPercent(p.pct, locale)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </figure>
        </div>
      </CardContent>
    </Card>
  );
}
