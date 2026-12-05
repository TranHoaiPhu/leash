/** Minimal architectural brand mark: two interlocking custody rings (owner + scoped session key). */
export function LeashLogo({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
      <rect width="32" height="32" rx="8" fill="#111215" className="dark:fill-[#181A20]" />
      <rect x="0.5" y="0.5" width="31" height="31" rx="7.5" stroke="currentColor" strokeOpacity="0.16" />
      <circle cx="12.2" cy="16" r="5.3" stroke="#F4F4F6" strokeWidth="2.1" />
      <circle cx="19.8" cy="16" r="5.3" stroke="#22C58B" strokeWidth="2.1" />
    </svg>
  );
}
