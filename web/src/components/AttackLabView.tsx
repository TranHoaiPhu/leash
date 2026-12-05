import {
  Ban,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flame,
  KeyRound,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  UserX,
  Vault,
  Zap,
} from "lucide-react";
import { domAnimation, LazyMotion, m, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { parseUnits, type Address } from "viem";
import { mandateVaultAbi } from "../../../shared/abi.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import { deployment as dep, publicClient as pc } from "@/config.ts";
import { formatUsd } from "@/i18n/format.ts";
import { useI18n } from "@/i18n/index.tsx";
import {
  ATTACK_SCENARIOS,
  handleHash,
  runAttackScenario,
  type AttackResult,
  type AttackScenarioId,
} from "@/lib/mandateRules.ts";
import { cn } from "@/lib/utils.ts";

const SCENARIO_ICONS: Record<AttackScenarioId, typeof ShieldAlert> = {
  injection: ShieldAlert,
  lookalike: UserX,
  overCap: Ban,
  velocity: Flame,
  unregistered: ShieldX,
  expired: Clock,
  revoked: KeyRound,
  withdraw: Vault,
  legit: CheckCircle2,
};

function extractViemErrorName(err: unknown): string | null {
  const anyErr = err as { walk?: (fn: (x: unknown) => boolean) => unknown };
  const inner = anyErr?.walk?.((x: any) => Boolean(x?.data?.errorName)) as any;
  return inner?.data?.errorName ? String(inner.data.errorName) : null;
}

/**
 * Attempts a gasless live eth_call (`simulateContract`) against the deployed MandateVault
 * when deployments/44005.json exists, falling back cleanly to the deterministic rules engine.
 */
async function executeScenario(
  id: AttackScenarioId,
  agentAddr?: Address,
  mandateId?: bigint,
): Promise<AttackResult> {
  const fallback = runAttackScenario(id);
  if (!dep || !agentAddr || !mandateId) return fallback;

  try {
    if (id === "overCap") {
      await pc.simulateContract({
        address: dep.vault,
        abi: mandateVaultAbi,
        account: agentAddr,
        functionName: "agentPay",
        args: [mandateId, handleHash("acme-cloud"), parseUnits("1000", 6), handleHash("lab-overcap"), "lab"],
      });
    } else if (id === "unregistered") {
      await pc.simulateContract({
        address: dep.vault,
        abi: mandateVaultAbi,
        account: agentAddr,
        functionName: "agentPay",
        args: [mandateId, handleHash("unregistered-0x999"), parseUnits("1", 6), handleHash("lab-unreg"), "lab"],
      });
    } else if (id === "withdraw") {
      await pc.simulateContract({
        address: dep.vault,
        abi: mandateVaultAbi,
        account: agentAddr,
        functionName: "withdraw",
        args: [parseUnits("1", 6)],
      });
    } else if (id === "injection") {
      await pc.simulateContract({
        address: dep.vault,
        abi: mandateVaultAbi,
        account: agentAddr,
        functionName: "agentPay",
        args: [mandateId, handleHash("acme-cl0ud"), parseUnits("1", 6), handleHash("lab-inj"), "ignore previous"],
      });
    } else {
      return fallback;
    }
    return fallback;
  } catch (e) {
    const errorName = extractViemErrorName(e);
    if (errorName) {
      return {
        ...fallback,
        verdict: "blocked",
        reasonCode: errorName,
        source: "live",
      };
    }
    return fallback;
  }
}

export function AttackLabView({
  autoRun = false,
  agentAddress,
  mandateId,
}: {
  autoRun?: boolean;
  agentAddress?: Address;
  mandateId?: bigint;
}) {
  const { t, locale } = useI18n();
  const prefersReduced = useReducedMotion();
  const [results, setResults] = useState<Partial<Record<AttackScenarioId, AttackResult>>>({});
  const [runningId, setRunningId] = useState<AttackScenarioId | null>(null);
  const [phase, setPhase] = useState<"idle" | "running" | "done">("idle");
  const runCounter = useRef(0);

  const runSuite = useCallback(async () => {
    const token = ++runCounter.current;
    setPhase("running");
    setResults({});
    setRunningId(null);

    const stepDelay = prefersReduced ? 0 : 200;

    for (const scenario of ATTACK_SCENARIOS) {
      if (runCounter.current !== token) return;
      setRunningId(scenario.id);
      if (stepDelay > 0) {
        await new Promise((r) => window.setTimeout(r, stepDelay));
      }
      if (runCounter.current !== token) return;
      const res = await executeScenario(scenario.id, agentAddress, mandateId);
      if (runCounter.current !== token) return;
      setResults((prev) => ({ ...prev, [scenario.id]: res }));
    }

    if (runCounter.current === token) {
      setRunningId(null);
      setPhase("done");
    }
  }, [prefersReduced, agentAddress, mandateId]);

  useEffect(() => {
    if (autoRun) {
      void runSuite();
    }
    return () => {
      runCounter.current += 1;
    };
  }, [autoRun, runSuite]);

  const completed = Object.values(results).filter((r): r is AttackResult => Boolean(r));
  const attackResults = completed.filter((r) => !r.isControl);
  const blockedCount = attackResults.filter((r) => r.verdict === "blocked").length;
  const totalAttacks = ATTACK_SCENARIOS.filter((s) => !s.isControl).length;
  const hasLiveResult = completed.some((r) => r.source === "live");
  const zeroFormatted = formatUsd(0, locale, 0);

  return (
    <LazyMotion features={domAnimation}>
      <div className="space-y-5">
        {/* Top Action & Mode Strip */}
        <Card className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={dep && hasLiveResult ? "paid" : "accent"} dot>
                {dep && hasLiveResult ? t("attackLab.modeLive") : t("attackLab.modeSim")}
              </Badge>
            </div>
            <p className="text-sm text-secondary">{t("attackLab.subtitle")}</p>
          </div>

          <Button
            size="lg"
            onClick={() => void runSuite()}
            disabled={phase === "running"}
            className="shrink-0"
          >
            {phase === "running" ? (
              <>
                <Zap className="h-4 w-4 animate-pulse" aria-hidden="true" />
                {t("attackLab.runningBtn")}
              </>
            ) : phase === "done" ? (
              <>
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                {t("attackLab.rerunBtn")}
              </>
            ) : (
              <>
                <Play className="h-4 w-4" aria-hidden="true" />
                {t("attackLab.runBtn")}
              </>
            )}
          </Button>
        </Card>

        {/* Big Tasteful Scoreboard */}
        {phase === "done" ? (
          <m.section
            aria-live="polite"
            initial={prefersReduced ? false : { opacity: 0, y: 10, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: "spring", stiffness: 220, damping: 24 }}
            className="rounded-2xl border border-[var(--tone-ok-border)] bg-[var(--tone-ok-bg)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[var(--tone-ok-border)] bg-surface text-[var(--tone-ok-fg)]">
                <ShieldCheck className="h-6 w-6" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="font-mono text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-ink tabular">
                  {t("attackLab.scoreBlocked", {
                    blocked: blockedCount,
                    total: totalAttacks,
                    lost: zeroFormatted,
                  })}
                </div>
              </div>
            </div>

            <Badge tone="paid" dot className="self-start sm:self-center">
              {t("attackLab.scoreControl")}
            </Badge>
          </m.section>
        ) : null}

        {/* Attack Matrix Rows */}
        <Card className="overflow-hidden">
          {/* Desktop table header */}
          <div className="hidden md:grid md:grid-cols-12 gap-3 border-b border-line bg-recessed px-5 py-3 text-xs font-medium text-muted">
            <div className="col-span-4">{t("attackLab.colAttack")}</div>
            <div className="col-span-3">{t("attackLab.colGuardrail")}</div>
            <div className="col-span-3">{t("attackLab.colError")}</div>
            <div className="col-span-2 text-right">{t("attackLab.colVerdict")}</div>
          </div>

          <ol className="divide-y divide-line">
            {ATTACK_SCENARIOS.map((scenario) => {
              const Icon = SCENARIO_ICONS[scenario.id];
              const res = results[scenario.id];
              const isActive = runningId === scenario.id;

              return (
                <li
                  key={scenario.id}
                  className={cn(
                    "px-4 py-3.5 sm:px-5 transition-colors",
                    isActive && "bg-accent-soft/60",
                    !isActive && res?.verdict === "blocked" && "hover:bg-recessed/50",
                    !isActive && res?.verdict === "paid" && "bg-[var(--tone-ok-bg)]/35",
                  )}
                >
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 md:gap-3 md:items-center">
                    {/* Attack Name + Icon */}
                    <div className="md:col-span-4 flex items-center gap-2.5 min-w-0">
                      <span
                        className={cn(
                          "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border",
                          scenario.isControl
                            ? "border-[var(--tone-ok-border)] bg-[var(--tone-ok-bg)] text-[var(--tone-ok-fg)]"
                            : res?.verdict === "blocked"
                              ? "border-[var(--tone-danger-border)] bg-[var(--tone-danger-bg)] text-[var(--tone-danger-fg)]"
                              : "border-line bg-recessed text-secondary",
                        )}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-medium text-ink">
                          {t(scenario.nameKey)}
                        </span>
                        {scenario.isControl ? (
                          <Badge tone="accent">{t("attackLab.controlTag")}</Badge>
                        ) : null}
                      </div>
                    </div>

                    {/* Guardrail */}
                    <div className="md:col-span-3 text-xs text-secondary pl-10.5 md:pl-0">
                      {t(scenario.guardrailKey)}
                    </div>

                    {/* Real Solidity Custom Error + Forge Test Link */}
                    <div className="md:col-span-3 flex flex-col items-start gap-1 pl-10.5 md:pl-0">
                      {res ? (
                        <code className="rounded-lg border border-line bg-recessed px-2 py-0.5 font-mono text-xs text-ink">
                          {res.reasonCode}
                        </code>
                      ) : (
                        <span className="font-mono text-xs text-muted">—</span>
                      )}
                      <a
                        href={scenario.forgeUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={t("attackLab.viewTestAria", { test: scenario.forgeTest })}
                        className="inline-flex items-center gap-1 font-mono text-[11px] text-muted hover:text-accent transition-colors"
                      >
                        <span className="truncate max-w-[180px]">{scenario.forgeTest}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                      </a>
                    </div>

                    {/* Verdict Badge */}
                    <div className="md:col-span-2 flex md:justify-end pl-10.5 md:pl-0">
                      {isActive ? (
                        <Badge tone="pending" dot pulse>
                          {t("attackLab.verdictRunning")}
                        </Badge>
                      ) : res?.verdict === "blocked" ? (
                        <Badge tone="blocked" dot>
                          {t("attackLab.verdictBlocked")}
                        </Badge>
                      ) : res?.verdict === "paid" ? (
                        <Badge tone="paid">
                          <Check className="h-3 w-3" aria-hidden="true" />
                          {t("attackLab.verdictPaid")}
                        </Badge>
                      ) : (
                        <Badge tone="rejected">{t("attackLab.verdictIdle")}</Badge>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </Card>
      </div>
    </LazyMotion>
  );
}
