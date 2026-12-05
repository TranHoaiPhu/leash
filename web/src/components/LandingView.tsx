import {
  ArrowRight,
  Check,
  KeyRound,
  Play,
  Power,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { HeroMandateVisual } from "./HeroMandateVisual.tsx";
import { HowItWorksFlow } from "./HowItWorksFlow.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { formatInteger, formatPercent, formatUsd } from "@/i18n/format.ts";
import { useI18n, type MessageKey } from "@/i18n/index.tsx";

const DEMO_URL = "https://github.com/TranHoaiPhu/leash#demo-video-and-live-preview";

const WHY_ROWS: readonly MessageKey[] = [
  "why.rowCap",
  "why.rowAllowlist",
  "why.rowLeakedKey",
  "why.rowKillSwitch",
] as const;

export function LandingView({
  onLaunchApp,
  onRunAttacks,
  onPrefetchConsole,
}: {
  onLaunchApp: () => void;
  onRunAttacks: () => void;
  onPrefetchConsole: () => void;
}) {
  const { t, locale } = useI18n();

  const stats = [
    { value: formatInteger(0, locale), label: t("stats.keysShared") },
    { value: formatPercent(100, locale), label: t("stats.onChainAudit") },
    { value: t("stats.oneTx"), label: t("stats.instantRevoke") },
  ];

  const cap2 = formatUsd(2, locale, 0);
  const cap4 = formatUsd(4, locale, 0);
  const zeroUsd = formatUsd(0, locale, 0);

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8">
      {/* Asymmetric Hero: copy left, live mandate visual right */}
      <section className="overflow-x-clip pt-12 pb-16 sm:pt-16 lg:pt-28 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-5 flex flex-col items-start min-w-0">
            <Badge tone="accent" dot pulse>
              {t("hero.badge")}
            </Badge>

            <h1
              id="main-heading"
              tabIndex={-1}
              className="mt-6 text-[clamp(2.1rem,4.3vw,3.5rem)] font-semibold leading-[1.06] tracking-[-0.035em] text-ink text-balance"
            >
              {t("hero.headline")}
            </h1>

            <p className="mt-5 max-w-[44ch] text-base sm:text-[17px] leading-[1.55] text-secondary">
              {t("hero.subline")}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button
                size="lg"
                onClick={onLaunchApp}
                onMouseEnter={onPrefetchConsole}
                onFocus={onPrefetchConsole}
              >
                {t("nav.launchApp")}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button variant="secondary" size="lg" asChild>
                <a href={DEMO_URL} target="_blank" rel="noreferrer">
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("hero.watchDemo")}
                </a>
              </Button>
            </div>
          </div>

          <div className="lg:col-span-7 min-w-0">
            <HeroMandateVisual />
          </div>
        </div>
      </section>

      {/* Protocol invariant stat strip */}
      <section className="border-y border-line py-9 sm:py-11 mb-4" aria-label={t("stats.aria")}>
        <dl className="grid grid-cols-3 gap-4 sm:gap-8">
          {stats.map((s) => (
            <div key={s.label} className="flex flex-col gap-1 min-w-0">
              <dt className="order-2 text-xs sm:text-sm text-secondary">{s.label}</dt>
              <dd className="order-1 font-mono text-2xl sm:text-4xl font-semibold tracking-[-0.03em] text-ink tabular">
                {s.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* 4-step animated flow diagram */}
      <HowItWorksFlow />

      {/* Asymmetric Feature Bento Grid (1 double-width flagship + 3 companion cards) */}
      <section id="guardrails" className="scroll-reveal pb-20 lg:pb-24">
        <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-ink mb-10">
          {t("bento.title")}
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          {/* Flagship double-width card */}
          <article className="md:col-span-8 card-surface rounded-2xl p-6 flex flex-col justify-between gap-6">
            <div>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent border border-accent-border">
                <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-lg font-semibold tracking-[-0.02em] text-ink">
                {t("bento.bounded.title")}
              </h3>
              <p className="mt-1.5 text-sm text-secondary">
                {t("bento.bounded.desc")}
              </p>
            </div>

            {/* Threshold bar visual */}
            <div className="rounded-xl border border-line bg-recessed p-3.5">
              <div className="grid grid-cols-3 gap-2">
                <div className="flex flex-col gap-1.5">
                  <div className="h-2 rounded-full bg-accent" />
                  <span className="font-mono text-[11px] text-[var(--tone-ok-fg)] tabular">≤ {cap2}</span>
                </div>
                <div className="flex flex-col gap-1.5">
                  <div className="h-2 rounded-full bg-[var(--tone-warn-fg)]" />
                  <span className="font-mono text-[11px] text-[var(--tone-warn-fg)] tabular">≤ {cap4}</span>
                </div>
                <div className="flex flex-col gap-1.5">
                  <div className="h-2 rounded-full bg-[var(--tone-danger-fg)]" />
                  <span className="font-mono text-[11px] text-[var(--tone-danger-fg)] tabular">&gt; {cap4}</span>
                </div>
              </div>
            </div>
          </article>

          {/* Zero-balance key card */}
          <article className="md:col-span-4 card-surface rounded-2xl p-6 flex flex-col justify-between gap-6">
            <div>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-recessed text-accent border border-line">
                <KeyRound className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-lg font-semibold tracking-[-0.02em] text-ink">
                {t("bento.zeroKey.title")}
              </h3>
              <p className="mt-1.5 text-sm text-secondary">
                {t("bento.zeroKey.desc")}
              </p>
            </div>

            <div className="rounded-xl border border-line bg-recessed px-3.5 py-3 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-sm font-semibold text-ink tabular">
                {formatInteger(0, locale)} tUSD8
              </span>
              <Badge tone="paid" dot>
                {t("bento.zeroKey.badge")}
              </Badge>
            </div>
          </article>

          {/* Payee confirmation card */}
          <article className="md:col-span-5 card-surface rounded-2xl p-6 flex flex-col justify-between gap-6">
            <div>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-recessed text-accent border border-line">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-lg font-semibold tracking-[-0.02em] text-ink">
                {t("bento.payee.title")}
              </h3>
              <p className="mt-1.5 text-sm text-secondary">
                {t("bento.payee.desc")}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center justify-between rounded-xl border border-[var(--tone-ok-border)] bg-[var(--tone-ok-bg)] px-3 py-2 min-w-0">
                <span className="font-mono text-xs text-ink truncate">acme-cloud</span>
                <Check className="h-3.5 w-3.5 shrink-0 text-[var(--tone-ok-fg)]" aria-hidden="true" />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-[var(--tone-danger-border)] bg-[var(--tone-danger-bg)] px-3 py-2 min-w-0">
                <span className="font-mono text-xs text-ink truncate">acme-cl0ud</span>
                <X className="h-3.5 w-3.5 shrink-0 text-[var(--tone-danger-fg)]" aria-hidden="true" />
              </div>
            </div>
          </article>

          {/* Instant kill switch card */}
          <article className="md:col-span-7 card-surface rounded-2xl p-6 flex flex-col justify-between gap-6">
            <div>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-recessed text-accent border border-line">
                <Power className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-lg font-semibold tracking-[-0.02em] text-ink">
                {t("bento.kill.title")}
              </h3>
              <p className="mt-1.5 text-sm text-secondary">
                {t("bento.kill.desc")}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-recessed px-3.5 py-2.5">
              <Badge tone="blocked" dot>
                {t("bento.kill.revoke")}
              </Badge>
              <Badge tone="pending" dot>
                {t("bento.kill.freeze")}
              </Badge>
              <span className="ml-auto font-mono text-xs text-muted tabular">{t("bento.kill.oneTx")}</span>
            </div>
          </article>
        </div>
      </section>

      {/* Compact Attack Lab Teaser + Why Leash 4-row matrix (asymmetric 2-col split) */}
      <section id="why-leash" className="scroll-reveal pb-24 lg:pb-32">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Compact Attack Lab teaser */}
          <div className="lg:col-span-5 card-surface rounded-2xl p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--tone-danger-border)] bg-[var(--tone-danger-bg)] text-[var(--tone-danger-fg)]">
                <ShieldAlert className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2 className="text-2xl font-semibold tracking-[-0.025em] text-ink">
                {t("teaser.title")}
              </h2>
              <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--tone-ok-border)] bg-[var(--tone-ok-bg)] px-3.5 py-2 font-mono text-xs font-semibold text-[var(--tone-ok-fg)] tabular">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t("teaser.score", { amount: zeroUsd })}</span>
              </div>
            </div>

            <div>
              <Button
                size="lg"
                onClick={onRunAttacks}
                onMouseEnter={onPrefetchConsole}
                onFocus={onPrefetchConsole}
                className="w-full sm:w-auto"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                {t("teaser.cta")}
              </Button>
            </div>
          </div>

          {/* Why Leash 4-row check matrix (icons only, zero vendor names) */}
          <div className="lg:col-span-7 card-surface rounded-2xl overflow-hidden flex flex-col">
            <div className="px-6 pt-5 pb-4 border-b border-line">
              <h2 className="text-xl font-semibold tracking-[-0.02em] text-ink">
                {t("why.title")}
              </h2>
            </div>

            <div className="overflow-x-auto flex-1">
              <table className="w-full border-collapse text-left text-sm">
                <caption className="sr-only">{t("why.caption")}</caption>
                <thead className="bg-recessed border-b border-line text-xs font-medium text-muted">
                  <tr>
                    <th scope="col" className="py-3 pl-6 pr-3">
                      {t("why.colFeature")}
                    </th>
                    <th scope="col" className="py-3 px-3 text-center whitespace-nowrap">
                      {t("why.colLeash")}
                    </th>
                    <th scope="col" className="py-3 pl-3 pr-6 text-center whitespace-nowrap">
                      {t("why.colSigner")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {WHY_ROWS.map((rowKey) => (
                    <tr key={rowKey} className="hover:bg-recessed/40 transition-colors">
                      <th scope="row" className="py-3.5 pl-6 pr-3 font-normal text-ink text-xs sm:text-sm">
                        {t(rowKey)}
                      </th>
                      <td className="py-3.5 px-3 text-center">
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[var(--tone-ok-border)] bg-[var(--tone-ok-bg)] text-[var(--tone-ok-fg)]">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="sr-only">{t("why.yes")}</span>
                        </span>
                      </td>
                      <td className="py-3.5 pl-3 pr-6 text-center">
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[var(--tone-danger-border)] bg-[var(--tone-danger-bg)] text-[var(--tone-danger-fg)]">
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="sr-only">{t("why.no")}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
