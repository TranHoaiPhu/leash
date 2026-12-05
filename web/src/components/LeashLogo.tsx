/** Minimal architectural brand mark: two interlocking custody rings (owner + scoped session key). */
export function LeashLogo({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
      <rect width="32" height="32" rx="8" fill="var(--bg-recessed)" />
      <rect x="0.75" y="0.75" width="30.5" height="30.5" rx="7.25" stroke="var(--line-strong)" strokeWidth="1.2" />
      <circle cx="12.2" cy="16" r="5.3" stroke="var(--fg-primary)" strokeWidth="2.1" />
      <circle cx="19.8" cy="16" r="5.3" stroke="var(--accent)" strokeWidth="2.1" />
    </svg>
  );
}
