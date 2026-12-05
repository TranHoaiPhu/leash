import {
  ArrowLeft,
  Bot,
  Eye,
  LayoutDashboard,
  RotateCcw,
  ScrollText,
  ShieldAlert,
  Sparkles,
  Wallet,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Toaster, toast } from "sonner";
import { isAddress, type Address, type WalletClient } from "viem";
import { explainError } from "../../../shared/errors.ts";
import { AgentInvoicesView } from "./AgentInvoicesView.tsx";
import { AttackLabView } from "./AttackLabView.tsx";
import { AuditView } from "./AuditView.tsx";
import { LeashLogo } from "./LeashLogo.tsx";
import { OwnerView, type SendFn } from "./OwnerView.tsx";
import { LanguageMenu, ThemeMenu } from "./PreferenceMenus.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { TooltipProvider } from "@/components/ui/tooltip.tsx";
import { chain, deployment as dep, publicClient as pc } from "@/config.ts";
import {
  loadFeed,
  loadMerchant,
  loadOwner,
  openInvoicesFor,
  short,
  type FeedItem,
  type InvoiceRow,
  type MerchantState,
  type OwnerState,
} from "@/data.ts";
import { applyDemoAction, createInitialDemoStore, DEMO_OWNER, type DemoStore } from "@/demo.ts";
import { useI18n } from "@/i18n/index.tsx";
import type { ColorScheme, ThemePreference } from "@/lib/theme.ts";
import { cn } from "@/lib/utils.ts";
import { connect, NoWalletError } from "@/wallet.ts";

export type ConsoleTab = "owner" | "agent" | "attackLab" | "audit";

export function ConsoleShell({
  tab,
  autoRunAttacks = false,
  onTabChange,
  onBackToLanding,
  themePreference,
  themeScheme,
  onThemeChange,
}: {
  tab: ConsoleTab;
  autoRunAttacks?: boolean;
  onTabChange: (t: ConsoleTab) => void;
  onBackToLanding: () => void;
  themePreference: ThemePreference;
  themeScheme: ColorScheme;
  onThemeChange: (next: ThemePreference) => void;
}) {
  const { t } = useI18n();
  const [wallet, setWallet] = useState<WalletClient>();
  const [me, setMe] = useState<Address>();
  const [watchInput, setWatchInput] = useState("");
  const [watchAddr, setWatchAddr] = useState<Address>();
  const [showWatch, setShowWatch] = useState(false);

  const [liveOwner, setLiveOwner] = useState<OwnerState>();
  const [liveInvoices, setLiveInvoices] = useState<InvoiceRow[]>([]);
  const [liveMerchant, setLiveMerchant] = useState<MerchantState>();
  const [liveFeed, setLiveFeed] = useState<FeedItem[]>();
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveErr, setLiveErr] = useState<string>();
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedErr, setFeedErr] = useState<string>();

  const [demo, setDemo] = useState<DemoStore>(() => createInitialDemoStore());
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);

  const activeLiveAddress: Address | undefined = dep ? (me ?? watchAddr) : undefined;
  const isDemoMode = !activeLiveAddress;
  const isReadOnlyWatch = Boolean(dep && !me && watchAddr);
  const activeAddress: Address = activeLiveAddress ?? DEMO_OWNER;

  useEffect(() => {
    if (!dep) return;
    const timer = window.setInterval(refresh, 12_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    const eth = typeof window !== "undefined" ? window.ethereum : undefined;
    if (!eth?.on) return;
    const onAccounts = (accounts: string[]) => {
      if (!accounts?.length) {
        setMe(undefined);
        setWallet(undefined);
      } else if (isAddress(accounts[0])) {
        setMe(accounts[0] as Address);
      }
    };
    eth.on("accountsChanged", onAccounts);
    return () => {
      eth.removeListener?.("accountsChanged", onAccounts);
    };
  }, []);

  useEffect(() => {
    if (!dep || !activeLiveAddress) return;
    let cancelled = false;
    setLiveLoading(true);
    setLiveErr(undefined);
    Promise.all([
      loadOwner(activeLiveAddress),
      openInvoicesFor(activeLiveAddress),
      loadMerchant(activeLiveAddress),
    ])
      .then(([o, invs, m]) => {
        if (cancelled) return;
        setLiveOwner(o);
        setLiveInvoices(invs);
        setLiveMerchant(m);
        setLiveLoading(false);
      })
      .catch((e) => {
        if (cancelled) return;
        setLiveErr(explainError(e));
        setLiveLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeLiveAddress, tick]);

  useEffect(() => {
    if (!dep) return;
    let cancelled = false;
    setFeedLoading(true);
    setFeedErr(undefined);
    loadFeed()
      .then((items) => {
        if (cancelled) return;
        setLiveFeed(items);
        setFeedLoading(false);
      })
      .catch((e) => {
        if (cancelled) return;
        setFeedErr(explainError(e));
        setFeedLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tick]);

  const handleConnect = useCallback(async () => {
    try {
      const c = await connect();
      setWallet(c.wallet);
      setMe(c.address);
      setWatchAddr(undefined);
      toast.success(t("console.toast.walletConnected"), {
        description: dep ? `${short(c.address)} · ${chain.name}` : `${short(c.address)} · ${t("console.toast.previewMode")}`,
      });
    } catch (e) {
      toast.error(t("console.toast.walletFailed"), {
        description: e instanceof NoWalletError ? t("demo.err.noWallet") : explainError(e),
      });
    }
  }, [t]);

  const handleLoadDemo = useCallback(() => {
    setWatchAddr(undefined);
    setDemo(createInitialDemoStore());
    toast.success(t("console.toast.demoLoaded"), {
      description: t("console.toast.demoLoadedDesc"),
    });
  }, [t]);

  const send: SendFn = useCallback(
    async (label, req) => {
      if (isDemoMode) {
        const toastId = toast.loading(label, { description: t("console.toast.simulating") });
        await new Promise((r) => window.setTimeout(r, 260));
        const res = applyDemoAction(demo, req.functionName, req.args);
        if (!res.ok) {
          toast.error(label, {
            id: toastId,
            description: res.errKey ? t(res.errKey, res.errVars) : t("console.toast.actionBlocked"),
          });
          return false;
        }
        setDemo(res.next);
        toast.success(label, {
          id: toastId,
          description: t("console.toast.previewTx", { tx: short(res.tx) }),
        });
        return true;
      }

      if (!wallet || !me) {
        toast.error(label, { description: t("console.toast.connectToSign") });
        return false;
      }

      const toastId = toast.loading(label, { description: t("console.toast.simulatingTx") });
      try {
        const { request } = await pc.simulateContract({ ...req, account: me } as any);
        const hash = await wallet.writeContract({ ...(request as any), account: me, chain });
        toast.loading(label, { id: toastId, description: t("console.toast.pendingTx", { tx: short(hash) }) });
        const receipt = await pc.waitForTransactionReceipt({ hash, timeout: 120_000 });
        if (receipt.status === "success") {
          toast.success(label, { id: toastId, description: t("console.toast.confirmedTx", { tx: short(hash) }) });
          refresh();
          return true;
        }
        toast.error(label, { id: toastId, description: t("console.toast.revertedTx", { tx: short(hash) }) });
        return false;
      } catch (e) {
        toast.error(label, { id: toastId, description: explainError(e) });
        return false;
      }
    },
    [isDemoMode, demo, wallet, me, refresh, t],
  );

  const displayOwner = isDemoMode ? demo.owner : liveOwner;
  const displayInvoices = isDemoMode ? demo.invoices : liveInvoices;
  const displayMerchant = isDemoMode ? demo.merchant : liveMerchant;
  const displayFeed = dep ? liveFeed : demo.feed;
  const pendingCount = displayOwner?.requests.filter((r) => r.status === 1).length ?? 0;
  const firstActiveMandate = displayOwner?.mandates.find((m) => m.active && !m.revoked);

  const navItems: { id: ConsoleTab; label: string; Icon: typeof LayoutDashboard; count?: number }[] = [
    { id: "owner", label: t("console.tab.owner"), Icon: LayoutDashboard, count: pendingCount || undefined },
    { id: "agent", label: t("console.tab.agent"), Icon: Bot, count: displayInvoices.length || undefined },
    { id: "attackLab", label: t("console.tab.attackLab"), Icon: ShieldAlert },
    { id: "audit", label: t("console.tab.audit"), Icon: ScrollText },
  ];

  const pageTitle =
    tab === "owner"
      ? t("console.heading.owner")
      : tab === "agent"
        ? t("console.heading.agent")
        : tab === "attackLab"
          ? t("console.heading.attackLab")
          : t("console.heading.audit");

  return (
    <TooltipProvider delayDuration={200}>
      <div className="min-h-[100dvh] flex flex-col">
        {/* Console Top Bar */}
        <header className="sticky top-0 z-30 min-h-15 border-b border-line bg-canvas/85 backdrop-blur-md">
          <div className="mx-auto flex min-h-15 max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-6">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={onBackToLanding}
                aria-label={t("nav.homeAria")}
                className="inline-flex items-center gap-2 text-ink hover:opacity-85 transition-opacity cursor-pointer shrink-0"
              >
                <LeashLogo size={26} />
                <span className="text-[15px] font-semibold tracking-[-0.02em]">Leash</span>
              </button>

              <Badge
                tone={dep ? "paid" : "pending"}
                dot
                pulse={Boolean(dep)}
                className="hidden md:inline-flex"
              >
                {dep ? t("console.networkLive") : t("console.networkPreview")}
              </Badge>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {isDemoMode ? (
                <Button variant="secondary" size="sm" onClick={handleLoadDemo} className="px-2.5 sm:px-3.5">
                  {demo.dirty ? (
                    <>
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">{t("console.resetDemo")}</span>
                      <span className="sm:hidden">{t("console.resetShort")}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                      <span className="hidden sm:inline">{t("console.tryDemo")}</span>
                      <span className="sm:hidden">{t("console.tryDemo")}</span>
                    </>
                  )}
                </Button>
              ) : null}

              {me ? (
                <span
                  title={me}
                  className="inline-flex h-9 items-center gap-2 rounded-xl border border-line-strong bg-surface px-2.5 sm:px-3 font-mono text-xs text-ink"
                >
                  <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
                  <span>{short(me)}</span>
                </span>
              ) : (
                <Button size="sm" onClick={handleConnect} className="px-2.5 sm:px-3.5">
                  <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">{t("console.connectWallet")}</span>
                  <span className="sm:hidden">{t("console.connectShort")}</span>
                </Button>
              )}

              <LanguageMenu />
              <ThemeMenu preference={themePreference} onSelect={onThemeChange} />
            </div>
          </div>
        </header>

        {/* Mobile Top Tabs (< lg) */}
        <nav
          aria-label={t("console.navViewsAria")}
          className="lg:hidden sticky top-15 z-20 border-b border-line bg-canvas/95 backdrop-blur-md px-3 py-2"
        >
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-recessed p-1 border border-line">
            {navItems.map(({ id, label, Icon, count }) => (
              <button
                key={id}
                type="button"
                aria-current={tab === id ? "page" : undefined}
                onClick={() => onTabChange(id)}
                className={cn(
                  "flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 rounded-lg px-1 py-1.5 sm:py-2 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer min-w-0",
                  tab === id ? "bg-surface text-ink shadow-xs" : "text-secondary hover:text-ink",
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="leading-tight text-center">{label}</span>
                {count ? (
                  <span className="hidden sm:inline rounded-full bg-accent-soft px-1.5 font-mono text-[10px] text-accent tabular">
                    {count}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        </nav>

        {/* Main Shell: Left Sidebar (Desktop) + Content */}
        <div className="mx-auto flex w-full max-w-[1440px] flex-1">
          <aside className="hidden lg:flex lg:w-56 shrink-0 flex-col justify-between border-r border-line p-4">
            <nav aria-label={t("console.navSidebarAria")} className="space-y-1">
              {navItems.map(({ id, label, Icon, count }) => (
                <button
                  key={id}
                  type="button"
                  aria-current={tab === id ? "page" : undefined}
                  onClick={() => onTabChange(id)}
                  className={cn(
                    "w-full flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer",
                    tab === id
                      ? "bg-accent-soft text-accent border border-accent-border"
                      : "text-secondary hover:text-ink hover:bg-recessed border border-transparent",
                  )}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{label}</span>
                  </span>
                  {count ? (
                    <span className="rounded-full bg-surface border border-line px-2 py-0.5 font-mono text-[11px] text-ink tabular shrink-0">
                      {count}
                    </span>
                  ) : null}
                </button>
              ))}
            </nav>

            <div className="space-y-2 border-t border-line pt-4">
              {dep && !me ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full justify-start"
                  onClick={() => setShowWatch((v) => !v)}
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  {isReadOnlyWatch ? t("console.changeAddr") : t("console.inspectAddr")}
                </Button>
              ) : null}
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-start"
                onClick={onBackToLanding}
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                {t("console.overview")}
              </Button>
            </div>
          </aside>

          <main id="main-content" className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
            <div className="mx-auto max-w-[1080px] space-y-5">
              {/* Optional live read-only watch bar */}
              {showWatch && dep && !me ? (
                <form
                  className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface p-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (isAddress(watchInput.trim())) {
                      setWatchAddr(watchInput.trim() as Address);
                      setShowWatch(false);
                    }
                  }}
                >
                  <Input
                    value={watchInput}
                    onChange={(e) => setWatchInput(e.target.value)}
                    placeholder={t("console.watchPlaceholder")}
                    aria-label={t("console.watchAria")}
                    className="flex-1 min-w-[200px] font-mono text-xs h-9"
                  />
                  <Button size="sm" type="submit" disabled={!isAddress(watchInput.trim())}>
                    {t("console.inspect")}
                  </Button>
                  {isReadOnlyWatch ? (
                    <Button variant="ghost" size="sm" onClick={() => setWatchAddr(undefined)}>
                      {t("console.exit")}
                    </Button>
                  ) : null}
                </form>
              ) : null}

              {/* Clean View Heading */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1
                  id="main-heading"
                  tabIndex={-1}
                  className="text-2xl font-semibold tracking-[-0.025em] text-ink"
                >
                  {pageTitle}
                </h1>
                <div className="flex items-center gap-2 md:hidden">
                  <Badge tone={dep ? "paid" : "pending"} dot>
                    {dep ? t("console.networkLiveShort") : t("console.networkPreviewShort")}
                  </Badge>
                </div>
              </div>

              {tab === "owner" ? (
                <OwnerView
                  me={activeAddress}
                  state={displayOwner}
                  feed={displayFeed}
                  loading={liveLoading && !isDemoMode}
                  error={isDemoMode ? undefined : liveErr}
                  isDemo={isDemoMode}
                  isReadOnly={isReadOnlyWatch}
                  send={send}
                  onRefresh={refresh}
                />
              ) : null}

              {tab === "agent" ? (
                <AgentInvoicesView
                  me={activeAddress}
                  ownerState={displayOwner}
                  invoices={displayInvoices}
                  merchant={displayMerchant}
                  loading={liveLoading && !isDemoMode}
                  isDemo={isDemoMode}
                  isReadOnly={isReadOnlyWatch}
                  send={send}
                />
              ) : null}

              {tab === "attackLab" ? (
                <AttackLabView
                  autoRun={autoRunAttacks}
                  agentAddress={firstActiveMandate?.agent}
                  mandateId={firstActiveMandate?.id}
                />
              ) : null}

              {tab === "audit" ? (
                <AuditView
                  items={displayFeed}
                  loading={dep ? feedLoading : false}
                  error={dep ? feedErr : undefined}
                  isDemo={!dep}
                  onRefresh={refresh}
                />
              ) : null}
            </div>
          </main>
        </div>

        <Toaster
          theme={themeScheme}
          position="bottom-right"
          toastOptions={{
            className: "font-sans border border-line-strong bg-surface text-ink shadow-xl",
          }}
        />
      </div>
    </TooltipProvider>
  );
}

export default ConsoleShell;
