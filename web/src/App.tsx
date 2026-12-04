import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FileText,
  LayoutDashboard,
  Loader2,
  RotateCcw,
  ScrollText,
  Wallet,
  X,
} from "lucide-react";
import { isAddress, type Address, type Hex, type WalletClient } from "viem";
import { explainError } from "../../shared/errors.ts";
import { AgentInvoicesView } from "./components/AgentInvoicesView.tsx";
import { AuditView } from "./components/AuditView.tsx";
import { LandingView } from "./components/LandingView.tsx";
import { OwnerView, type SendFn } from "./components/OwnerView.tsx";
import { AddressChip, LeashLogo, TxRef } from "./components/Primitives.tsx";
import { chain, deployment as dep, isAevum, publicClient as pc } from "./config.ts";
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
} from "./data.ts";
import { applyDemoAction, createInitialDemoStore, DEMO_CONTRACTS, DEMO_OWNER, type DemoStore } from "./demo.ts";
import { connect } from "./wallet.ts";

type ViewMode = "landing" | "console";
type ConsoleTab = "owner" | "invoices" | "audit";
type Toast = {
  id: number;
  label: string;
  state: "pending" | "ok" | "err";
  hash?: Hex;
  msg?: string;
  simulated?: boolean;
};

function readInitialRoute(): { view: ViewMode; tab: ConsoleTab } {
  if (typeof window === "undefined") return { view: "landing", tab: "owner" };
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash.replace(/^#/, "");
  const viewParam = params.get("view") ?? (hash.startsWith("console") ? "console" : "landing");
  const tabParam = params.get("tab") ?? (hash.includes("/") ? hash.split("/")[1] : "owner");
  const view: ViewMode = viewParam === "console" ? "console" : "landing";
  const tab: ConsoleTab =
    tabParam === "invoices" || tabParam === "merchant"
      ? "invoices"
      : tabParam === "audit"
        ? "audit"
        : "owner";
  return { view, tab };
}

export function App() {
  const initial = readInitialRoute();
  const [view, setView] = useState<ViewMode>(initial.view);
  const [tab, setTab] = useState<ConsoleTab>(initial.tab);

  // Live wallet state
  const [wallet, setWallet] = useState<WalletClient>();
  const [me, setMe] = useState<Address>();
  const [watchInput, setWatchInput] = useState("");
  const [watchAddr, setWatchAddr] = useState<Address>();
  const [showWatch, setShowWatch] = useState(false);

  // Live chain data
  const [liveOwner, setLiveOwner] = useState<OwnerState>();
  const [liveInvoices, setLiveInvoices] = useState<InvoiceRow[]>([]);
  const [liveMerchant, setLiveMerchant] = useState<MerchantState>();
  const [liveFeed, setLiveFeed] = useState<FeedItem[]>();
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveErr, setLiveErr] = useState<string>();
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedErr, setFeedErr] = useState<string>();

  // Interactive demo state (used when no deployment or no wallet/watch address connected)
  const [demo, setDemo] = useState<DemoStore>(() => createInitialDemoStore());

  // Toasts and refresh tick
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);

  // Determine runtime mode
  const activeLiveAddress: Address | undefined = dep ? (me ?? watchAddr) : undefined;
  const isDemoMode = !activeLiveAddress;
  const isReadOnlyWatch = Boolean(dep && !me && watchAddr);
  const isLiveConnected = Boolean(dep && me);
  const activeAddress: Address = activeLiveAddress ?? DEMO_OWNER;

  const pushToast = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setToasts((ts) => [{ id, ...t }, ...ts].slice(0, 4));
    return id;
  }, []);

  const updateToast = useCallback((id: number, patch: Partial<Toast>) => {
    setToasts((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((ts) => ts.filter((t) => t.id !== id));
  }, []);

  // Poll live chain when a deployment exists and user is in console
  useEffect(() => {
    if (!dep || view !== "console") return;
    const t = setInterval(refresh, 12_000);
    return () => clearInterval(t);
  }, [refresh, view]);

  // Listen for EIP-1193 account changes cleanly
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

  // Load live owner, invoices & merchant when viewing a live address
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

  // Load live audit feed whenever a deployment exists (works even without wallet!)
  useEffect(() => {
    if (!dep || view !== "console") return;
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
  }, [tick, view]);

  const handleConnect = useCallback(async () => {
    try {
      const c = await connect();
      setWallet(c.wallet);
      setMe(c.address);
      setWatchAddr(undefined);
      setView("console");
      pushToast({
        label: "Wallet connected",
        state: "ok",
        msg: dep ? `${short(c.address)} on ${chain.name}` : `${short(c.address)} connected (interactive preview active until deployment JSON is added)`,
      });
    } catch (e) {
      pushToast({
        label: "Wallet connection",
        state: "err",
        msg: explainError(e),
      });
    }
  }, [pushToast]);

  /** Every write: live path simulates -> signs -> waits -> links explorer; demo path updates interactive preview state. */
  const send: SendFn = useCallback(
    async (label, req) => {
      if (isDemoMode) {
        const res = applyDemoAction(demo, req.functionName, req.args);
        if (!res.ok) {
          pushToast({ label, state: "err", msg: res.err ?? "Action blocked", simulated: true });
          return false;
        }
        setDemo(res.next);
        pushToast({
          label,
          state: "ok",
          hash: res.tx,
          msg: "Simulated in interactive preview",
          simulated: true,
        });
        return true;
      }

      if (!wallet || !me) {
        pushToast({ label, state: "err", msg: "Connect your wallet to sign on-chain transactions." });
        return false;
      }

      const id = pushToast({ label, state: "pending", msg: "Simulating transaction…" });
      try {
        const { request } = await pc.simulateContract({ ...req, account: me } as any);
        const hash = await wallet.writeContract({ ...(request as any), account: me, chain });
        updateToast(id, { hash, msg: "Waiting for confirmation…" });
        const r = await pc.waitForTransactionReceipt({ hash, timeout: 120_000 });
        updateToast(id, r.status === "success" ? { state: "ok", msg: "Confirmed on-chain" } : { state: "err", msg: "Transaction reverted" });
        refresh();
        return r.status === "success";
      } catch (e) {
        updateToast(id, { state: "err", msg: explainError(e) });
        return false;
      }
    },
    [isDemoMode, demo, wallet, me, pushToast, updateToast, refresh],
  );

  const navigate = useCallback((nextView: ViewMode, nextTab?: ConsoleTab) => {
    setView(nextView);
    if (nextTab) setTab(nextTab);
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, []);

  const displayOwner = isDemoMode ? demo.owner : liveOwner;
  const displayInvoices = isDemoMode ? demo.invoices : liveInvoices;
  const displayMerchant = isDemoMode ? demo.merchant : liveMerchant;
  const displayFeed = dep ? liveFeed : demo.feed;
  const pendingCount = displayOwner?.requests.filter((r) => r.status === 1).length ?? 0;
  const contracts = dep ?? DEMO_CONTRACTS;

  return (
    <div className="app-shell">
      {/* Persistent Top Navigation */}
      <header className="topbar">
        <div className="topbar-inner">
          <div className="topbar-left">
            <button type="button" className="brand-btn" onClick={() => navigate("landing")} aria-label="Leash home">
              <LeashLogo size={26} />
              <span className="brand-name">Leash</span>
            </button>

            <nav className="top-nav" aria-label="Primary">
              <button
                type="button"
                className={`top-nav-link ${view === "landing" ? "active" : ""}`}
                onClick={() => navigate("landing")}
              >
                Overview
              </button>
              <button
                type="button"
                className={`top-nav-link ${view === "console" ? "active" : ""}`}
                onClick={() => navigate("console")}
              >
                Console
                {pendingCount > 0 && <span className="nav-badge tabular">{pendingCount}</span>}
              </button>
            </nav>
          </div>

          <div className="topbar-right">
            <span className={`net-pill ${dep ? (isAevum ? "net-aevum" : "net-local") : "net-preview"}`}>
              <span className="net-dot" aria-hidden="true" />
              <span className="net-label">{dep ? chain.name : "QDay Aevum · Preview"}</span>
              <span className="net-id mono">{dep ? chain.id : 44005}</span>
            </span>

            {me ? (
              <div className="wallet-pill" title={me}>
                <span className="wallet-dot" aria-hidden="true" />
                <span className="mono">{short(me)}</span>
              </div>
            ) : (
              <button type="button" className="btn btn-primary btn-sm topbar-connect" onClick={handleConnect}>
                <Wallet size={13} strokeWidth={2} />
                <span className="connect-full">Connect wallet</span>
                <span className="connect-short">Connect</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="main-container">
        {view === "landing" ? (
          <LandingView
            connected={Boolean(me)}
            onOpenConsole={() => navigate("console", "owner")}
            onOpenAudit={() => navigate("console", "audit")}
            onConnect={handleConnect}
          />
        ) : (
          <div className="console-wrap">
            {/* Subtle mode banner when in interactive preview or read-only watch */}
            {!isLiveConnected && (
              <div className="mode-strip">
                <div className="mode-strip-left">
                  <span className="mode-dot" aria-hidden="true" />
                  <span>
                    {isReadOnlyWatch ? (
                      <>
                        Inspecting <code className="mono">{short(watchAddr)}</code> read-only on {chain.name}. Connect wallet to sign transactions.
                      </>
                    ) : dep ? (
                      <>
                        Interactive preview active. Audit log reads live {chain.name} events; connect a wallet or inspect an address for live vault state.
                      </>
                    ) : (
                      <>
                        Interactive preview · Simulated QDay Aevum (44005) state. Approve, reject, revoke, or freeze to test the full mandate workflow.
                      </>
                    )}
                  </span>
                </div>

                <div className="mode-strip-actions">
                  {dep && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => setShowWatch((v) => !v)}
                    >
                      <Eye size={12} strokeWidth={2} />
                      {isReadOnlyWatch ? "Change address" : "Inspect address"}
                    </button>
                  )}
                  {isReadOnlyWatch && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => setWatchAddr(undefined)}
                    >
                      Exit watch
                    </button>
                  )}
                  {isDemoMode && demo.dirty && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => {
                        setDemo(createInitialDemoStore());
                        pushToast({ label: "Preview reset", state: "ok", msg: "Restored initial seeded scenario.", simulated: true });
                      }}
                    >
                      <RotateCcw size={12} strokeWidth={2} />
                      Reset preview
                    </button>
                  )}
                </div>
              </div>
            )}

            {showWatch && dep && !me && (
              <form
                className="watch-bar"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (isAddress(watchInput.trim())) {
                    setWatchAddr(watchInput.trim() as Address);
                    setShowWatch(false);
                  }
                }}
              >
                <input
                  value={watchInput}
                  onChange={(e) => setWatchInput(e.target.value)}
                  placeholder="Enter owner 0x address to inspect on-chain read-only…"
                  className="mono"
                  aria-label="Owner address to inspect"
                />
                <button type="submit" className="btn btn-secondary btn-sm" disabled={!isAddress(watchInput.trim())}>
                  Inspect
                </button>
              </form>
            )}

            {/* Console Workspace Header & Tabs */}
            <div className="console-header">
              <div>
                <h1 className="console-title">
                  {tab === "owner" ? "Owner console" : tab === "invoices" ? "Agent & invoices" : "Audit log"}
                </h1>
                <p className="console-sub">
                  {tab === "owner"
                    ? "Manage vault liquidity, review escalated payments, and control active agent session keys."
                    : tab === "invoices"
                      ? "Inspect InvoiceBook bills, prompt-injection risk flags, and PayeeRegistry merchant tools."
                      : "Immutable on-chain activity across MandateVault, InvoiceBook, and PayeeRegistry."}
                </p>
              </div>

              <div className="console-tabs" role="tablist" aria-label="Console sections">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "owner"}
                  className={`console-tab ${tab === "owner" ? "active" : ""}`}
                  onClick={() => setTab("owner")}
                >
                  <LayoutDashboard size={14} strokeWidth={1.9} />
                  <span>Owner</span>
                  {pendingCount > 0 && <span className="tab-pill tabular">{pendingCount}</span>}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "invoices"}
                  className={`console-tab ${tab === "invoices" ? "active" : ""}`}
                  onClick={() => setTab("invoices")}
                >
                  <FileText size={14} strokeWidth={1.9} className="tab-icon" />
                  <span className="tab-label-full">Agent &amp; Invoices</span>
                  <span className="tab-label-short">Invoices</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "audit"}
                  className={`console-tab ${tab === "audit" ? "active" : ""}`}
                  onClick={() => setTab("audit")}
                >
                  <ScrollText size={14} strokeWidth={1.9} className="tab-icon" />
                  <span>Audit log</span>
                </button>
              </div>
            </div>

            {tab === "owner" && (
              <OwnerView
                me={activeAddress}
                state={displayOwner}
                invoices={displayInvoices}
                loading={liveLoading && !isDemoMode}
                error={isDemoMode ? undefined : liveErr}
                isDemo={isDemoMode}
                isReadOnly={isReadOnlyWatch}
                send={send}
                onOpenInvoices={() => setTab("invoices")}
                onRefresh={refresh}
                onConnect={handleConnect}
              />
            )}

            {tab === "invoices" && (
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
            )}

            {tab === "audit" && (
              <AuditView
                items={displayFeed}
                loading={dep ? feedLoading : false}
                error={dep ? feedErr : undefined}
                isDemo={!dep}
                onRefresh={refresh}
              />
            )}
          </div>
        )}
      </main>

      {/* Contract Registry Footer */}
      <footer className="footer">
        <div className="footer-inner">
          <div className="footer-brand">
            <LeashLogo size={18} />
            <span>Leash · Spending mandates for AI agents on QDay Aevum (44005)</span>
          </div>
          <div className="footer-contracts">
            <span className="footer-label">Contracts</span>
            <AddressChip address={contracts.vault} label="MandateVault" copyable={false} simulated={!dep} />
            <AddressChip address={contracts.invoiceBook} label="InvoiceBook" copyable={false} simulated={!dep} />
            <AddressChip address={contracts.registry} label="PayeeRegistry" copyable={false} simulated={!dep} />
            <AddressChip address={contracts.token} label="tUSD8" copyable={false} simulated={false} />
          </div>
        </div>
      </footer>

      {/* Non-blocking Toasts */}
      {toasts.length > 0 && (
        <div className="toast-stack" aria-live="polite" aria-label="Notifications">
          {toasts.map((t) => (
            <div key={t.id} className={`toast toast-${t.state}`} role="status">
              <div className="toast-icon" aria-hidden="true">
                {t.state === "pending" ? (
                  <Loader2 size={15} strokeWidth={2} className="spin" />
                ) : t.state === "ok" ? (
                  <CheckCircle2 size={15} strokeWidth={2} />
                ) : (
                  <AlertCircle size={15} strokeWidth={2} />
                )}
              </div>
              <div className="toast-body">
                <div className="toast-title">{t.label}</div>
                {t.msg && <div className="toast-msg">{t.msg}</div>}
                {t.hash && (
                  <div className="toast-tx">
                    <TxRef hash={t.hash} simulated={t.simulated} />
                  </div>
                )}
              </div>
              {t.state !== "pending" && (
                <button
                  type="button"
                  className="icon-btn toast-close"
                  aria-label="Dismiss notification"
                  onClick={() => dismissToast(t.id)}
                >
                  <X size={14} strokeWidth={2} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
