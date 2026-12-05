import {
  ArrowLeft,
  Bot,
  Eye,
  LayoutDashboard,
  Moon,
  RotateCcw,
  ScrollText,
  Sparkles,
  Sun,
  Wallet,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Toaster, toast } from "sonner";
import { isAddress, type Address, type WalletClient } from "viem";
import { explainError } from "../../../shared/errors.ts";
import { AgentInvoicesView } from "./AgentInvoicesView.tsx";
import { AuditView } from "./AuditView.tsx";
import { LeashLogo } from "./LeashLogo.tsx";
import { OwnerView, type SendFn } from "./OwnerView.tsx";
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
import type { Theme } from "@/lib/theme.ts";
import { cn } from "@/lib/utils.ts";
import { connect } from "@/wallet.ts";

export type ConsoleTab = "owner" | "agent" | "audit";

export function ConsoleShell({
  tab,
  onTabChange,
  onBackToLanding,
  theme,
  onToggleTheme,
}: {
  tab: ConsoleTab;
  onTabChange: (t: ConsoleTab) => void;
  onBackToLanding: () => void;
  theme: Theme;
  onToggleTheme: () => void;
}) {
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
  const refresh = useCallback(() => setTick((t) => t + 1), []);

  const activeLiveAddress: Address | undefined = dep ? (me ?? watchAddr) : undefined;
  const isDemoMode = !activeLiveAddress;
  const isReadOnlyWatch = Boolean(dep && !me && watchAddr);
  const activeAddress: Address = activeLiveAddress ?? DEMO_OWNER;

  // Poll live contracts when deployed
  useEffect(() => {
    if (!dep) return;
    const t = window.setInterval(refresh, 12_000);
    return () => window.clearInterval(t);
  }, [refresh]);

  // Listen for wallet account switches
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

  // Load live owner/invoices/merchant state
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

  // Load live audit feed when deployment exists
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
      toast.success("Wallet connected", {
        description: dep ? `${short(c.address)} · ${chain.name}` : `${short(c.address)} · Preview mode`,
      });
    } catch (e) {
      toast.error("Wallet connection failed", { description: explainError(e) });
    }
  }, []);

  const handleLoadDemo = useCallback(() => {
    setWatchAddr(undefined);
    setDemo(createInitialDemoStore());
    toast.success("Demo data loaded", {
      description: "Seeded Mandate #1, 4 invoices, and 15 audit events.",
    });
  }, []);

  const send: SendFn = useCallback(
    async (label, req) => {
      if (isDemoMode) {
        const toastId = toast.loading(label, { description: "Simulating on QDay Aevum…" });
        await new Promise((r) => window.setTimeout(r, 260));
        const res = applyDemoAction(demo, req.functionName, req.args);
        if (!res.ok) {
          toast.error(label, { id: toastId, description: res.err ?? "Action blocked" });
          return false;
        }
        setDemo(res.next);
        toast.success(label, {
          id: toastId,
          description: `Preview tx ${short(res.tx)}`,
        });
        return true;
      }

      if (!wallet || !me) {
        toast.error(label, { description: "Connect wallet to sign on-chain." });
        return false;
      }

      const toastId = toast.loading(label, { description: "Simulating transaction…" });
      try {
        const { request } = await pc.simulateContract({ ...req, account: me } as any);
        const hash = await wallet.writeContract({ ...(request as any), account: me, chain });
        toast.loading(label, { id: toastId, description: `Pending ${short(hash)}…` });
        const receipt = await pc.waitForTransactionReceipt({ hash, timeout: 120_000 });
        if (receipt.status === "success") {
          toast.success(label, { id: toastId, description: `Confirmed ${short(hash)}` });
          refresh();
          return true;
        }
        toast.error(label, { id: toastId, description: `Reverted ${short(hash)}` });
        return false;
      } catch (e) {
        toast.error(label, { id: toastId, description: explainError(e) });
        return false;
      }
    },
    [isDemoMode, demo, wallet, me, refresh],
  );

  const displayOwner = isDemoMode ? demo.owner : liveOwner;
  const displayInvoices = isDemoMode ? demo.invoices : liveInvoices;
  const displayMerchant = isDemoMode ? demo.merchant : liveMerchant;
  const displayFeed = dep ? liveFeed : demo.feed;
  const pendingCount = displayOwner?.requests.filter((r) => r.status === 1).length ?? 0;

  const navItems: { id: ConsoleTab; label: string; Icon: typeof LayoutDashboard; count?: number }[] = [
    { id: "owner", label: "Owner", Icon: LayoutDashboard, count: pendingCount || undefined },
    { id: "agent", label: "Agent", Icon: Bot, count: displayInvoices.length || undefined },
    { id: "audit", label: "Audit", Icon: ScrollText },
  ];

  const pageTitle =
    tab === "owner" ? "Owner" : tab === "agent" ? "Agent invoices" : "Audit timeline";

  return (
    <TooltipProvider delayDuration={200}>
      <div className="min-h-[100dvh] flex flex-col">
        {/* Console Top Bar */}
        <header className="sticky top-0 z-30 h-15 border-b border-line bg-canvas/85 backdrop-blur-md">
          <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={onBackToLanding}
                aria-label="Leash home"
                className="inline-flex items-center gap-2.5 text-ink hover:opacity-85 transition-opacity cursor-pointer shrink-0"
              >
                <LeashLogo size={26} />
                <span className="text-[15px] font-semibold tracking-[-0.02em]">Leash</span>
              </button>

              {/* Network status chip */}
              <Badge
                tone={dep ? "paid" : "pending"}
                dot
                pulse={Boolean(dep)}
                className="hidden sm:inline-flex"
              >
                {dep ? "QDay Aevum testnet" : "QDay Aevum · Preview"}
              </Badge>
            </div>

            <div className="flex items-center gap-2">
              {isDemoMode ? (
                <Button variant="secondary" size="sm" onClick={handleLoadDemo}>
                  {demo.dirty ? (
                    <>
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Reset demo</span>
                      <span className="sm:hidden">Reset</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                      <span>Try demo</span>
                    </>
                  )}
                </Button>
              ) : null}

              {me ? (
                <span
                  title={me}
                  className="inline-flex h-9 items-center gap-2 rounded-xl border border-line-strong bg-surface px-3 font-mono text-xs text-ink"
                >
                  <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
                  <span>{short(me)}</span>
                </span>
              ) : (
                <Button size="sm" onClick={handleConnect}>
                  <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Connect wallet</span>
                  <span className="sm:hidden">Connect</span>
                </Button>
              )}

              <Button
                variant="secondary"
                size="icon"
                onClick={onToggleTheme}
                aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              >
                {theme === "dark" ? (
                  <Sun className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Moon className="h-4 w-4" aria-hidden="true" />
                )}
              </Button>
            </div>
          </div>
        </header>

        {/* Mobile Top Tabs (< lg) */}
        <nav
          aria-label="Console views"
          className="lg:hidden sticky top-15 z-20 border-b border-line bg-canvas/95 backdrop-blur-md px-4 py-2"
        >
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-recessed p-1 border border-line">
            {navItems.map(({ id, label, Icon, count }) => (
              <button
                key={id}
                type="button"
                aria-current={tab === id ? "page" : undefined}
                onClick={() => onTabChange(id)}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition-colors cursor-pointer",
                  tab === id ? "bg-surface text-ink shadow-xs" : "text-secondary hover:text-ink",
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{label}</span>
                {count ? (
                  <span className="rounded-full bg-accent-soft px-1.5 py-0.2 font-mono text-[10px] text-accent tabular">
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
            <nav aria-label="Console navigation" className="space-y-1">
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
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{label}</span>
                  </span>
                  {count ? (
                    <span className="rounded-full bg-surface border border-line px-2 py-0.5 font-mono text-[11px] text-ink tabular">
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
                  {isReadOnlyWatch ? "Change 0x" : "Inspect 0x"}
                </Button>
              ) : null}
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-start"
                onClick={onBackToLanding}
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Overview
              </Button>
            </div>
          </aside>

          <main id="main-content" className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            <div className="mx-auto max-w-[1080px] space-y-6">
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
                    placeholder="0x owner address…"
                    aria-label="Owner address to inspect"
                    className="flex-1 min-w-[200px] font-mono text-xs h-9"
                  />
                  <Button size="sm" type="submit" disabled={!isAddress(watchInput.trim())}>
                    Inspect
                  </Button>
                  {isReadOnlyWatch ? (
                    <Button variant="ghost" size="sm" onClick={() => setWatchAddr(undefined)}>
                      Exit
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
                <div className="flex items-center gap-2 sm:hidden">
                  <Badge tone={dep ? "paid" : "pending"} dot>
                    {dep ? "Aevum" : "Preview"}
                  </Badge>
                </div>
              </div>

              {tab === "owner" ? (
                <OwnerView
                  me={activeAddress}
                  state={displayOwner}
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
          theme={theme}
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
