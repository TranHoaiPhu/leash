import { ArrowRight } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import type { ConsoleTab } from "@/components/ConsoleShell.tsx";
import { LandingView } from "@/components/LandingView.tsx";
import { LeashLogo } from "@/components/LeashLogo.tsx";
import { LanguageMenu, ThemeMenu } from "@/components/PreferenceMenus.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { useI18n } from "@/i18n/index.tsx";
import { useTheme } from "@/lib/theme.ts";

const loadConsole = () => import("@/components/ConsoleShell.tsx");
const LazyConsoleShell = lazy(loadConsole);

type ViewMode = "landing" | "console";

function readInitialRoute(): { view: ViewMode; tab: ConsoleTab; autoRunAttacks: boolean } {
  if (typeof window === "undefined") return { view: "landing", tab: "owner", autoRunAttacks: false };
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash.replace(/^#/, "");
  const viewParam = params.get("view") ?? (hash.startsWith("console") ? "console" : "landing");
  const tabParam = (params.get("tab") ?? (hash.includes("/") ? hash.split("/")[1] : "owner")).toLowerCase();
  const view: ViewMode = viewParam === "console" || viewParam === "app" ? "console" : "landing";
  const tab: ConsoleTab =
    tabParam === "agent" || tabParam === "invoices" || tabParam === "merchant"
      ? "agent"
      : tabParam === "attacklab" || tabParam === "attacks" || tabParam === "lab"
        ? "attackLab"
        : tabParam === "audit"
          ? "audit"
          : "owner";
  const autoRunAttacks = params.get("autorun") === "1" || params.get("autorun") === "true";
  return { view, tab, autoRunAttacks };
}

function ConsoleFallback() {
  return (
    <div className="min-h-[100dvh] flex flex-col">
      <div className="h-15 border-b border-line px-6 flex items-center justify-between">
        <Skeleton className="h-6 w-28" />
        <Skeleton className="h-9 w-36" />
      </div>
      <div className="mx-auto w-full max-w-[1200px] p-8 space-y-5">
        <Skeleton className="h-8 w-40" />
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <Skeleton className="h-72" />
      </div>
    </div>
  );
}

export function App() {
  const initial = readInitialRoute();
  const [view, setView] = useState<ViewMode>(initial.view);
  const [tab, setTab] = useState<ConsoleTab>(initial.tab);
  const [autoRunAttacks, setAutoRunAttacks] = useState(initial.autoRunAttacks);
  const { preference, scheme, setPreference } = useTheme();
  const { t } = useI18n();

  // Keep document title synchronized for SPA & i18n accessibility
  useEffect(() => {
    if (view === "landing") {
      document.title = t("meta.title.landing");
    } else if (tab === "owner") {
      document.title = t("meta.title.owner");
    } else if (tab === "agent") {
      document.title = t("meta.title.agent");
    } else if (tab === "attackLab") {
      document.title = t("meta.title.attackLab");
    } else {
      document.title = t("meta.title.audit");
    }
  }, [view, tab, t]);

  const prefetchConsole = useCallback(() => {
    void loadConsole();
  }, []);

  const openConsole = useCallback((nextTab: ConsoleTab = "owner", autoRun = false) => {
    setAutoRunAttacks(autoRun);
    setTab(nextTab);
    setView("console");
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, []);

  const openLanding = useCallback(() => {
    setAutoRunAttacks(false);
    setView("landing");
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, []);

  if (view === "console") {
    return (
      <>
        <a href="#main-heading" className="skip-link">
          {t("meta.skipToContent")}
        </a>
        <Suspense fallback={<ConsoleFallback />}>
          <LazyConsoleShell
            tab={tab}
            autoRunAttacks={autoRunAttacks}
            onTabChange={(next) => {
              setAutoRunAttacks(false);
              setTab(next);
            }}
            onBackToLanding={openLanding}
            themePreference={preference}
            themeScheme={scheme}
            onThemeChange={setPreference}
          />
        </Suspense>
      </>
    );
  }

  return (
    <div className="min-h-[100dvh] flex flex-col bg-architectural-grid">
      <a href="#main-heading" className="skip-link">
        {t("meta.skipToContent")}
      </a>

      {/* Minimal Landing Nav */}
      <header className="sticky top-0 z-30 min-h-16 border-b border-line bg-canvas/85 backdrop-blur-md">
        <div className="mx-auto flex min-h-16 max-w-[1200px] items-center justify-between gap-2 sm:gap-4 px-4 sm:px-6 lg:px-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            aria-label={t("nav.homeAria")}
            className="inline-flex items-center gap-2.5 text-ink shrink-0"
          >
            <LeashLogo size={26} />
            <span className="text-[15px] font-semibold tracking-[-0.02em]">Leash</span>
          </a>

          <nav aria-label={t("nav.primaryLabel")} className="hidden md:flex items-center gap-6 text-sm text-secondary">
            <a href="#how-it-works" className="hover:text-ink transition-colors whitespace-nowrap">
              {t("nav.howItWorks")}
            </a>
            <a href="#guardrails" className="hover:text-ink transition-colors whitespace-nowrap">
              {t("nav.guardrails")}
            </a>
            <a href="#why-leash" className="hover:text-ink transition-colors whitespace-nowrap">
              {t("nav.whyLeash")}
            </a>
            <a
              href="https://github.com/TranHoaiPhu/leash/blob/main/docs/how-it-works.md"
              target="_blank"
              rel="noreferrer"
              className="hover:text-ink transition-colors whitespace-nowrap"
            >
              {t("nav.docs")}
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <LanguageMenu />
            <ThemeMenu preference={preference} onSelect={setPreference} />

            <Button
              size="sm"
              onClick={() => openConsole("owner")}
              onMouseEnter={prefetchConsole}
              onFocus={prefetchConsole}
            >
              <span>{t("nav.launchApp")}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        <LandingView
          onLaunchApp={() => openConsole("owner")}
          onRunAttacks={() => openConsole("attackLab", true)}
          onPrefetchConsole={prefetchConsole}
        />
      </main>

      {/* One-line Footer */}
      <footer className="border-t border-line py-6">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 text-xs text-muted">
          <div className="flex items-center gap-2">
            <LeashLogo size={18} />
            <span>{t("nav.testnetName")}</span>
          </div>
          <nav aria-label={t("nav.footerLabel")} className="flex flex-wrap items-center gap-5">
            <a
              href="https://github.com/TranHoaiPhu/leash"
              target="_blank"
              rel="noreferrer"
              className="hover:text-ink transition-colors"
            >
              {t("nav.github")}
            </a>
            <a
              href="https://github.com/TranHoaiPhu/leash#readme"
              target="_blank"
              rel="noreferrer"
              className="hover:text-ink transition-colors"
            >
              {t("nav.docs")}
            </a>
            <a
              href="https://dorahacks.io"
              target="_blank"
              rel="noreferrer"
              className="hover:text-ink transition-colors"
            >
              {t("nav.dorahacks")}
            </a>
            <a
              href="https://explorer-test.qday.info"
              target="_blank"
              rel="noreferrer"
              className="hover:text-ink transition-colors"
            >
              {t("nav.explorer")}
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
