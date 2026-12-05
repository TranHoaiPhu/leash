import { Check, Clock, Pause, Play, ShieldCheck, X } from "lucide-react";
import { AnimatePresence, domAnimation, LazyMotion, m, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge.tsx";
import { cn } from "@/lib/utils.ts";

interface SimEvent {
  id: string;
  payee: string;
  amount: string;
  spent: number;
  outcome: "paid" | "blocked" | "pending";
  label: string;
}

const BUDGET_MAX = 6.0;

const EVENTS: SimEvent[] = [
  { id: "e1", payee: "acme-cloud", amount: "$1.50", spent: 1.5, outcome: "paid", label: "Paid" },
  { id: "e2", payee: "acme-cl0ud", amount: "$1.00", spent: 1.5, outcome: "blocked", label: "Blocked" },
  { id: "e3", payee: "gpu-minutes", amount: "$0.25", spent: 1.75, outcome: "paid", label: "Paid" },
  { id: "e4", payee: "acme-cloud", amount: "$3.00", spent: 4.75, outcome: "pending", label: "Pending" },
];

export function HeroMandateVisual() {
  const prefersReduced = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const [index, setIndex] = useState(0);

  const isRunning = !paused && !prefersReduced;

  useEffect(() => {
    if (!isRunning) return;
    const timer = window.setInterval(() => {
      setIndex((i) => (i + 1) % EVENTS.length);
    }, 2800);
    return () => window.clearInterval(timer);
  }, [isRunning]);

  const current = EVENTS[index];
  const pct = Math.min(100, Math.round((current.spent / BUDGET_MAX) * 100));

  return (
    <LazyMotion features={domAnimation}>
      <div className="relative mx-auto w-full max-w-[540px]">
        {/* Single restrained radial accent glow behind hero widget */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-y-8 inset-x-0 sm:-inset-8 -z-10 rounded-full hero-radial-glow"
        />

        <div className="card-surface rounded-2xl p-5 sm:p-6">
          {/* Card header */}
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-line">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-accent-soft text-accent border border-accent-border">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-ink tracking-[-0.01em]">Mandate #1</span>
                  <Badge tone="paid" dot pulse={isRunning}>
                    Active
                  </Badge>
                </div>
                <span className="font-mono text-[11px] text-muted tabular">0x9D38…0542</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? "Resume simulation" : "Pause simulation"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line text-secondary hover:text-ink hover:bg-recessed transition-colors cursor-pointer"
            >
              {paused || prefersReduced ? (
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Budget progress bar */}
          <div className="mt-5">
            <div className="flex items-baseline justify-between gap-2 mb-2">
              <span className="font-mono text-2xl font-semibold tracking-[-0.03em] text-ink tabular">
                ${current.spent.toFixed(2)}
                <span className="text-sm font-normal text-muted"> / ${BUDGET_MAX.toFixed(2)}</span>
              </span>
              <span className="font-mono text-xs text-secondary tabular">Cap $4</span>
            </div>

            <div
              className="h-2 w-full overflow-hidden rounded-full bg-recessed border border-line"
              role="progressbar"
              aria-label="Mandate budget used"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <m.div
                className="h-full origin-left rounded-full bg-accent"
                initial={false}
                animate={{ scaleX: pct / 100 }}
                transition={
                  prefersReduced
                    ? { duration: 0 }
                    : { type: "spring", stiffness: 120, damping: 22 }
                }
              />
            </div>
          </div>

          {/* Allowlist chips */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {["acme-cloud", "gpu-minutes"].map((handle) => (
              <span
                key={handle}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-recessed px-2.5 py-1 font-mono text-xs text-secondary"
              >
                <Check className="h-3 w-3 text-accent" aria-hidden="true" />
                {handle}
              </span>
            ))}
          </div>

          {/* Incoming invoice live stream */}
          <div className="mt-5 pt-4 border-t border-line">
            <div className="relative min-h-[68px] flex items-center">
              <AnimatePresence mode="wait" initial={false}>
                <m.div
                  key={current.id}
                  initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? undefined : { opacity: 0, y: -8 }}
                  transition={{ type: "spring", stiffness: 240, damping: 24 }}
                  className={cn(
                    "w-full flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3",
                    current.outcome === "paid" && "border-[var(--tone-ok-border)] bg-[var(--tone-ok-bg)]",
                    current.outcome === "blocked" && "border-[var(--tone-danger-border)] bg-[var(--tone-danger-bg)]",
                    current.outcome === "pending" && "border-[var(--tone-warn-border)] bg-[var(--tone-warn-bg)]",
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={cn(
                        "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                        current.outcome === "paid" && "bg-accent/20 text-[var(--tone-ok-fg)]",
                        current.outcome === "blocked" && "bg-red-500/20 text-[var(--tone-danger-fg)]",
                        current.outcome === "pending" && "bg-amber-500/20 text-[var(--tone-warn-fg)]",
                      )}
                    >
                      {current.outcome === "paid" ? (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : current.outcome === "blocked" ? (
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </span>
                    <span className="font-mono text-xs sm:text-sm font-medium text-ink truncate">
                      {current.payee}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="font-mono text-xs sm:text-sm font-semibold text-ink tabular">
                      {current.amount}
                    </span>
                    <Badge tone={current.outcome}>{current.label}</Badge>
                  </div>
                </m.div>
              </AnimatePresence>
            </div>

            {/* Interactive step indicators (≥ 24x24px accessible tap targets) */}
            <div className="mt-2 flex items-center justify-center gap-1" role="group" aria-label="Simulation steps">
              {EVENTS.map((ev, i) => (
                <button
                  key={ev.id}
                  type="button"
                  aria-label={`Show ${ev.payee} ${ev.label}`}
                  aria-current={i === index ? "step" : undefined}
                  onClick={() => setIndex(i)}
                  className="inline-flex h-6 min-w-6 items-center justify-center px-1 rounded-full cursor-pointer group"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "block h-1.5 rounded-full transition-all",
                      i === index ? "w-6 bg-accent" : "w-1.5 bg-line-strong group-hover:bg-muted",
                    )}
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </LazyMotion>
  );
}
