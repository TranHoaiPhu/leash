import { useState, type ReactNode } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { addrUrl, txUrl } from "../config.ts";
import { short } from "../data.ts";

/** Minimal architectural brand mark: two interlocking custody rings (owner + scoped session key). */
export function LeashLogo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="#111827" />
      <circle cx="12.2" cy="16" r="5.4" stroke="#FFFFFF" strokeWidth="2.2" />
      <circle cx="19.8" cy="16" r="5.4" stroke="#14B8A6" strokeWidth="2.2" />
    </svg>
  );
}

export type Tone = "success" | "warning" | "danger" | "info" | "neutral";

export function StatusTag({
  tone = "neutral",
  dot = true,
  children,
}: {
  tone?: Tone;
  dot?: boolean;
  children: ReactNode;
}) {
  return (
    <span className={`tag tag-${tone}`}>
      {dot && <span className="tag-dot" aria-hidden="true" />}
      {children}
    </span>
  );
}

export function CopyButton({ value, label = "Copy address" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label={copied ? "Copied" : label}
      title={copied ? "Copied" : label}
      onClick={async (e) => {
        e.stopPropagation();
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1400);
        } catch {
          // Ignore clipboard permissions errors
        }
      }}
    >
      {copied ? <Check size={12} strokeWidth={2.2} /> : <Copy size={12} strokeWidth={1.8} />}
    </button>
  );
}

export function AddressChip({
  address,
  label,
  copyable = true,
  simulated = false,
}: {
  address: string;
  label?: string;
  copyable?: boolean;
  simulated?: boolean;
}) {
  const url = simulated ? undefined : addrUrl(address);
  const text = label ?? short(address);
  return (
    <span className="addr-chip" title={address}>
      {url ? (
        <a href={url} target="_blank" rel="noreferrer" className="addr-link">
          <span className="mono">{text}</span>
          <ExternalLink size={11} strokeWidth={1.8} aria-hidden="true" />
        </a>
      ) : (
        <span className="mono">{text}</span>
      )}
      {copyable && <CopyButton value={address} label={`Copy ${address}`} />}
    </span>
  );
}

export function TxRef({ hash, simulated = false }: { hash: string; simulated?: boolean }) {
  const url = simulated ? undefined : txUrl(hash);
  if (url) {
    return (
      <a href={url} target="_blank" rel="noreferrer" className="tx-link mono">
        {short(hash)}
        <ExternalLink size={11} strokeWidth={1.8} aria-hidden="true" />
      </a>
    );
  }
  return (
    <span className="tx-static mono" title={hash}>
      {short(hash)}
      {simulated && <span className="tx-sim">sim</span>}
    </span>
  );
}

export function Field({
  label,
  hint,
  htmlFor,
  children,
}: {
  label: string;
  hint?: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <label className="field" htmlFor={htmlFor}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon" aria-hidden="true">
        {icon}
      </div>
      <div className="empty-title">{title}</div>
      <p className="empty-desc">{description}</p>
      {action && <div className="empty-action">{action}</div>}
    </div>
  );
}

export function SkeletonRows({ count = 4 }: { count?: number }) {
  return (
    <div className="skeleton-list" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton-row">
          <div className="skeleton-bar sk-short" />
          <div className="skeleton-bar sk-long" />
          <div className="skeleton-bar sk-med" />
        </div>
      ))}
    </div>
  );
}
