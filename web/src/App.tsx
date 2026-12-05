import { ArrowRight, Moon, Sun } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import type { ConsoleTab } from "@/components/ConsoleShell.tsx";
import { LandingView } from "@/components/LandingView.tsx";
import { LeashLogo } from "@/components/LeashLogo.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { useTheme } from "@/lib/theme.ts";

const loadConsole = () => import("@/components/ConsoleShell.tsx");
const LazyConsoleShell = lazy(loadConsole);

type ViewMode = "landing" | "console";

function readInitialRoute(): { view: ViewMode; tab: ConsoleTab } {
  if (typeof window === "undefined") return { view: "landing", tab: "owner" };
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash.replace(/^#/, "");
  const viewParam = params.get("view") ?? (hash.startsWith("console") ? "console" : "landing");
  const tabParam = params.get("tab") ?? (hash.includes("/") ? hash.split("/")[1] : "owner");
  const view: ViewMode = viewParam === "console" || viewParam === "app" ? "console" : "landing";
  const tab: ConsoleTab =
    tabParam === "agent" || tabParam === "invoices" || tabParam === "merchant"
      ? "agent"
      : tabParam === "audit"
        ? "audit"
        : "owner";
  return { view, tab };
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
  const { theme, setTheme, toggleTheme } = useTheme();

  // Support optional ?theme=light|dark query parameter for deterministic previews/links
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("theme");
    if (t === "light" || t === "dark") setTheme(t);
  }, [setTheme]);

  // Keep document title synchronized for SPA accessibility
  useEffect(() => {
    if (view === "landing") {
      document.title = "Leash — Spending mandates for AI agents on QDay Aevum";
    } else if (tab === "owner") {
      document.title = "Owner | Leash";
    } else if (tab === "agent") {
      document.title = "Agent Invoices | Leash";
    } else {
      document.title = "Audit Timeline | Leash";
    }
  }, [view, tab]);

  const prefetchConsole = useCallback(() => {
    void loadConsole();
  }, []);

  const openConsole = useCallback((nextTab: ConsoleTab = "owner") => {
    setTab(nextTab);
    setView("console");
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, []);

  const openLanding = useCallback(() => {
    setView("landing");
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, []);

  if (view === "console") {
    return (
      <>
        <a href="#main-heading" className="skip-link">
          Skip to content
        </a>
        <Suspense fallback={<ConsoleFallback />}>
          <LazyConsoleShell
            tab={tab}
            onTabChange={setTab}
            onBackToLanding={openLanding}
            theme={theme}
            onToggleTheme={toggleTheme}
          />
        </Suspense>
      </>
    );
  }

  return (
    <div className="min-h-[100dvh] flex flex-col bg-architectural-grid">
      <a href="#main-heading" className="skip-link">
        Skip to content
      </a>

      {/* Minimal Landing Nav */}
      <header className="sticky top-0 z-30 h-16 border-b border-line bg-canvas/80 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="inline-flex items-center gap-2.5 text-ink"
          >
            <LeashLogo size={26} />
            <span className="text-[15px] font-semibold tracking-[-0.02em]">Leash</span>
          </a>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-7 text-sm text-secondary">
            <a href="#how-it-works" className="hover:text-ink transition-colors">
              How it works
            </a>
            <a href="#guardrails" className="hover:text-ink transition-colors">
              Guardrails
            </a>
            <a
              href="https://github.com/TranHoaiPhu/leash/blob/main/docs/how-it-works.md"
              target="_blank"
              rel="noreferrer"
              className="hover:text-ink transition-colors"
            >
              Docs
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="icon"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>

            <Button
              size="sm"
              onClick={() => openConsole("owner")}
              onMouseEnter={prefetchConsole}
              onFocus={prefetchConsole}
            >
              Launch app
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        <LandingView
          onLaunchApp={() => openConsole("owner")}
          onPrefetchConsole={prefetchConsole}
        />
      </main>

      {/* One-line Footer */}
      <footer className="border-t border-line py-6">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 text-xs text-muted">
          <div className="flex items-center gap-2">
            <LeashLogo size={18} />
            <span>QDay Aevum Testnet (44005)</span>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap items-center gap-5">
            <a
              href="https://github.com/TranHoaiPhu/leash"
              target="_blank"
              rel="noreferrer"
              className="hover:text-ink transition-colors"
            >
              GitHub
            </a>
            <a
              href="https://github.com/TranHoaiPhu/leash#readme"
              target="_blank"
              rel="noreferrer"
              className="hover:text-ink transition-colors"
            >
              Docs
            </a>
            <a
              href="https://dorahacks.io"
              target="_blank"
              rel="noreferrer"
              className="hover:text-ink transition-colors"
            >
              DoraHacks
            </a>
            <a
              href="https://explorer-test.qday.info"
              target="_blank"
              rel="noreferrer"
              className="hover:text-ink transition-colors"
            >
              QDay Explorer
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
