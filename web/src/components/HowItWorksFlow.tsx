import { Bot, ChevronRight, Clock, Lock, Pause, Play, Power, ShieldCheck, Store, Wallet } from "lucide-react";
import { domAnimation, LazyMotion, m, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { useI18n, type MessageKey } from "@/i18n/index.tsx";
import { cn } from "@/lib/utils.ts";

const STEPS: readonly { id: string; titleKey: MessageKey; captionKey: MessageKey; Icon: typeof Wallet }[] = [
  { id: "owner", titleKey: "flow.step.owner.title", captionKey: "flow.step.owner.caption", Icon: Wallet },
  { id: "vault", titleKey: "flow.step.vault.title", captionKey: "flow.step.vault.caption", Icon: ShieldCheck },
  { id: "agent", titleKey: "flow.step.agent.title", captionKey: "flow.step.agent.caption", Icon: Bot },
  { id: "payee", titleKey: "flow.step.payee.title", captionKey: "flow.step.payee.caption", Icon: Store },
] as const;

const GUARDRAILS: readonly { labelKey: MessageKey; Icon: typeof Lock }[] = [
  { labelKey: "flow.pill.perTxCap", Icon: Lock },
  { labelKey: "flow.pill.allowlist", Icon: ShieldCheck },
  { labelKey: "flow.pill.expiry", Icon: Clock },
  { labelKey: "flow.pill.killSwitch", Icon: Power },
] as const;

export function HowItWorksFlow() {
  const { t } = useI18n();
  const prefersReduced = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const [active, setActive] = useState(0);

  const isRunning = !paused && !prefersReduced;

  useEffect(() => {
    if (!isRunning) return;
    const timer = window.setInterval(() => {
      setActive((s) => (s + 1) % STEPS.length);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [isRunning]);

  return (
    <LazyMotion features={domAnimation}>
      <section id="how-it-works" className="scroll-reveal py-20 lg:py-24">
        <div className="flex items-center justify-between gap-4 mb-10">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-ink">
            {t("flow.title")}
          </h2>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? t("flow.playAria") : t("flow.pauseAria")}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-secondary hover:text-ink hover:bg-recessed transition-colors cursor-pointer"
          >
            {paused || prefersReduced ? (
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Dedicated horizontal signal rail cleanly above the 4 cards on desktop */}
        <div aria-hidden="true" className="hidden lg:block relative mb-5 px-[12.2%]">
          <div className="relative h-px w-full bg-line-strong">
            <m.div
              className="absolute inset-y-0 left-0 origin-left bg-accent/65"
              initial={false}
              animate={{ scaleX: active / (STEPS.length - 1) }}
              transition={
                prefersReduced
                  ? { duration: 0 }
                  : { type: "spring", stiffness: 120, damping: 22 }
              }
              style={{ width: "100%" }}
            />
            <m.div
              className="absolute -top-[4px] -ml-[5px] h-2.5 w-2.5 rounded-full bg-accent shadow-[0_0_12px_var(--accent)]"
              initial={false}
              animate={{ left: `${(active / (STEPS.length - 1)) * 100}%` }}
              transition={
                prefersReduced
                  ? { duration: 0 }
                  : { type: "spring", stiffness: 120, damping: 20 }
              }
            />
            {STEPS.map((s, i) => (
              <span
                key={s.id}
                className={cn(
                  "absolute -top-[3px] -ml-[3.5px] h-[7px] w-[7px] rounded-full border transition-colors",
                  i <= active
                    ? "border-accent bg-accent"
                    : "border-line-strong bg-canvas",
                )}
                style={{ left: `${(i / (STEPS.length - 1)) * 100}%` }}
              />
            ))}
          </div>
        </div>

        <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {STEPS.map((step, i) => {
            const isActive = i === active;
            const StepIcon = step.Icon;
            return (
              <li key={step.id} className="relative">
                <button
                  type="button"
                  onClick={() => setActive(i)}
                  className={cn(
                    "w-full h-full text-left card-surface rounded-2xl p-5 transition-colors cursor-pointer",
                    isActive
                      ? "border-accent-border bg-elevated"
                      : "hover:border-line-strong",
                  )}
                >
                  <div className="flex items-center justify-between mb-4">
                    <span
                      className={cn(
                        "inline-flex h-10 w-10 items-center justify-center rounded-xl border transition-colors",
                        isActive
                          ? "bg-accent-soft border-accent-border text-accent"
                          : "bg-recessed border-line text-secondary",
                      )}
                    >
                      <StepIcon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span
                      className={cn(
                        "font-mono text-xs tabular transition-colors",
                        isActive ? "text-accent font-semibold" : "text-muted",
                      )}
                    >
                      0{i + 1}
                    </span>
                  </div>
                  <div className="text-[15px] font-semibold text-ink tracking-[-0.015em]">
                    {t(step.titleKey)}
                  </div>
                  <p className="mt-1 text-sm text-secondary">{t(step.captionKey)}</p>
                </button>

                {i < STEPS.length - 1 ? (
                  <ChevronRight
                    aria-hidden="true"
                    className={cn(
                      "hidden lg:block pointer-events-none absolute -right-3 top-1/2 -translate-y-1/2 z-10 h-4 w-4 transition-colors",
                      i === active ? "text-accent" : "text-muted/60",
                    )}
                  />
                ) : null}
              </li>
            );
          })}
        </ol>

        {/* Compact guardrail badges */}
        <div className="mt-6 flex flex-wrap items-center gap-2.5">
          {GUARDRAILS.map(({ labelKey, Icon }) => (
            <span
              key={labelKey}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-secondary"
            >
              <Icon className="h-3.5 w-3.5 text-accent shrink-0" aria-hidden="true" />
              {t(labelKey)}
            </span>
          ))}
        </div>
      </section>
    </LazyMotion>
  );
}
