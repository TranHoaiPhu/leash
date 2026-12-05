import {
  ArrowRight,
  Check,
  KeyRound,
  Play,
  Power,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { HeroMandateVisual } from "./HeroMandateVisual.tsx";
import { HowItWorksFlow } from "./HowItWorksFlow.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";

const DEMO_URL = "https://github.com/TranHoaiPhu/leash#demo-video-and-live-preview";

const STATS = [
  { value: "0", label: "Keys shared" },
  { value: "100%", label: "On-chain audit" },
  { value: "1-tx", label: "Instant revoke" },
] as const;

export function LandingView({
  onLaunchApp,
  onPrefetchConsole,
}: {
  onLaunchApp: () => void;
  onPrefetchConsole: () => void;
}) {
  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8">
      {/* Asymmetric Hero: copy left, live mandate visual right */}
      <section className="overflow-x-clip pt-12 pb-16 sm:pt-16 lg:pt-28 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-5 flex flex-col items-start">
            <Badge tone="accent" dot pulse>
              QDay Aevum · 44005
            </Badge>

            <h1
              id="main-heading"
              tabIndex={-1}
              className="mt-6 text-[clamp(2.25rem,4.5vw,3.6rem)] font-semibold leading-[1.04] tracking-[-0.035em] text-ink"
            >
              Give your AI agent a budget, not keys.
            </h1>

            <p className="mt-5 max-w-[44ch] text-base sm:text-[17px] leading-[1.55] text-secondary">
              Enforce hard caps, verified payees, and instant revocation on-chain for autonomous tUSD8 payments.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button
                size="lg"
                onClick={onLaunchApp}
                onMouseEnter={onPrefetchConsole}
                onFocus={onPrefetchConsole}
              >
                Launch app
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button variant="secondary" size="lg" asChild>
                <a href={DEMO_URL} target="_blank" rel="noreferrer">
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Watch demo
                </a>
              </Button>
            </div>
          </div>

          <div className="lg:col-span-7">
            <HeroMandateVisual />
          </div>
        </div>
      </section>

      {/* Protocol invariant stat strip */}
      <section className="border-y border-line py-9 sm:py-11 mb-4" aria-label="Protocol invariants">
        <dl className="grid grid-cols-3 gap-4 sm:gap-8">
          {STATS.map((s) => (
            <div key={s.label} className="flex flex-col gap-1">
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
      <section id="guardrails" className="scroll-reveal pb-24 lg:pb-32">
        <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-ink mb-10">
          On-chain guardrails
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          {/* Flagship double-width card */}
          <article className="md:col-span-8 card-surface rounded-2xl p-6 flex flex-col justify-between gap-6">
            <div>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent border border-accent-border">
                <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-lg font-semibold tracking-[-0.02em] text-ink">
                Bounded autonomy
              </h3>
              <p className="mt-1.5 text-sm text-secondary">
                Auto-pay routine bills, escalate anomalies, revert overspend.
              </p>
            </div>

            {/* Tiny threshold visual fragment */}
            <div className="rounded-xl border border-line bg-recessed p-3.5">
              <div className="grid grid-cols-3 gap-2">
                <div className="flex flex-col gap-1.5">
                  <div className="h-2 rounded-full bg-accent" />
                  <span className="font-mono text-[11px] text-[var(--tone-ok-fg)] tabular">≤ $2</span>
                </div>
                <div className="flex flex-col gap-1.5">
                  <div className="h-2 rounded-full bg-amber-400/80" />
                  <span className="font-mono text-[11px] text-[var(--tone-warn-fg)] tabular">≤ $4</span>
                </div>
                <div className="flex flex-col gap-1.5">
                  <div className="h-2 rounded-full bg-red-400/80" />
                  <span className="font-mono text-[11px] text-[var(--tone-danger-fg)] tabular">&gt; $4</span>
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
                Zero-balance key
              </h3>
              <p className="mt-1.5 text-sm text-secondary">
                Agent holds gas only, never custody.
              </p>
            </div>

            <div className="rounded-xl border border-line bg-recessed px-3.5 py-3 flex items-center justify-between">
              <span className="font-mono text-sm font-semibold text-ink tabular">0.00 tUSD8</span>
              <Badge tone="paid" dot>
                Gas only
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
                Payee confirmation
              </h3>
              <p className="mt-1.5 text-sm text-secondary">
                Blocks look-alike handles and prompt-injected memos.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center justify-between rounded-xl border border-[var(--tone-ok-border)] bg-[var(--tone-ok-bg)] px-3 py-2">
                <span className="font-mono text-xs text-ink truncate">acme-cloud</span>
                <Check className="h-3.5 w-3.5 shrink-0 text-[var(--tone-ok-fg)]" aria-hidden="true" />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-[var(--tone-danger-border)] bg-[var(--tone-danger-bg)] px-3 py-2">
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
                Instant kill switch
              </h3>
              <p className="mt-1.5 text-sm text-secondary">
                Revoke one key or freeze every agent in one block.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-recessed px-3.5 py-2.5">
              <Badge tone="blocked" dot>
                Revoke
              </Badge>
              <Badge tone="pending" dot>
                Freeze
              </Badge>
              <span className="ml-auto font-mono text-xs text-muted tabular">1 tx</span>
            </div>
          </article>
        </div>
      </section>
    </div>
  );
}
