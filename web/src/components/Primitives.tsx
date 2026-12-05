import { Check, Copy, ExternalLink, ShieldAlert, ShieldCheck } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { addrUrl, txUrl } from "@/config.ts";
import { short } from "@/data.ts";
import { useI18n } from "@/i18n/index.tsx";
import { cn } from "@/lib/utils.ts";

export function CopyButton({ value, label }: { value: string; label?: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const resolvedLabel = label ?? t("common.copyAddress");
  return (
    <button
      type="button"
      aria-label={copied ? t("common.copied") : resolvedLabel}
      title={copied ? t("common.copied") : resolvedLabel}
      onClick={async (e) => {
        e.stopPropagation();
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1400);
        } catch {
          // Clipboard permission unavailable
        }
      }}
      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted hover:text-ink hover:bg-recessed transition-colors cursor-pointer"
    >
      {copied ? (
        <Check className="h-3 w-3 text-accent" aria-hidden="true" />
      ) : (
        <Copy className="h-3 w-3" aria-hidden="true" />
      )}
    </button>
  );
}

export function AddressChip({
  address,
  label,
  copyable = true,
  simulated = false,
  className,
}: {
  address: string;
  label?: string;
  copyable?: boolean;
  simulated?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  const url = simulated ? undefined : addrUrl(address);
  const text = label ?? short(address);
  return (
    <span
      title={address}
      className={cn(
        "inline-flex items-center gap-1 rounded-lg border border-line bg-recessed px-2 py-0.5 font-mono text-xs text-secondary",
        className,
      )}
    >
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 hover:text-ink transition-colors"
        >
          <span>{text}</span>
          <ExternalLink className="h-3 w-3 opacity-70" aria-hidden="true" />
        </a>
      ) : (
        <span>{text}</span>
      )}
      {copyable ? <CopyButton value={address} label={t("common.copyValue", { value: address })} /> : null}
    </span>
  );
}

export function TxRef({ hash, simulated = false }: { hash: string; simulated?: boolean }) {
  const { t } = useI18n();
  const url = simulated ? undefined : txUrl(hash);
  if (url) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 font-mono text-xs text-accent hover:underline"
      >
        <span>{short(hash)}</span>
        <ExternalLink className="h-3 w-3" aria-hidden="true" />
      </a>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-xs text-muted" title={hash}>
      <span>{short(hash)}</span>
      {simulated ? (
        <span className="rounded-md border border-line bg-recessed px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-muted">
          {t("common.simTag")}
        </span>
      ) : null}
    </span>
  );
}

function handleInitials(handle: string): string {
  const parts = handle.replace(/[^a-z0-9-]/gi, "").split("-").filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return handle.slice(0, 2).toUpperCase() || "??";
}

export function PayeeAvatarChip({
  handle,
  verified = true,
  className,
}: {
  handle: string;
  verified?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-full border border-line bg-recessed pl-1 pr-2.5 py-1 text-xs font-medium text-ink max-w-full",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-semibold",
          verified
            ? "bg-accent-soft text-accent border border-accent-border"
            : "bg-[var(--tone-danger-bg)] text-[var(--tone-danger-fg)] border border-[var(--tone-danger-border)]",
        )}
      >
        {handleInitials(handle)}
      </span>
      <span className="font-mono text-xs text-ink truncate">{handle}</span>
      {verified ? (
        <ShieldCheck
          className="h-3.5 w-3.5 text-[var(--tone-ok-fg)] shrink-0"
          aria-label={t("common.verifiedPayeeAria")}
        />
      ) : (
        <ShieldAlert
          className="h-3.5 w-3.5 text-[var(--tone-danger-fg)] shrink-0"
          aria-label={t("common.unverifiedPayeeAria")}
        />
      )}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  subtitle,
  action,
}: {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6">
      <div
        aria-hidden="true"
        className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-line bg-recessed text-secondary"
      >
        {icon}
      </div>
      <div className="text-sm font-semibold text-ink">{title}</div>
      {subtitle ? <p className="mt-1 max-w-xs text-xs text-secondary">{subtitle}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function SkeletonRows({ count = 4 }: { count?: number }) {
  const { t } = useI18n();
  return (
    <div className="space-y-3 p-5" aria-busy="true" aria-label={t("common.loading")}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="grid grid-cols-12 gap-3 items-center">
          <Skeleton className="col-span-3 h-5" />
          <Skeleton className="col-span-6 h-5" />
          <Skeleton className="col-span-3 h-5" />
        </div>
      ))}
    </div>
  );
}
