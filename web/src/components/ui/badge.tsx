import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils.ts";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-[-0.01em] whitespace-nowrap",
  {
    variants: {
      tone: {
        paid: "bg-[var(--tone-ok-bg)] text-[var(--tone-ok-fg)] border-[var(--tone-ok-border)]",
        pending: "bg-[var(--tone-warn-bg)] text-[var(--tone-warn-fg)] border-[var(--tone-warn-border)]",
        blocked: "bg-[var(--tone-danger-bg)] text-[var(--tone-danger-fg)] border-[var(--tone-danger-border)]",
        rejected: "bg-[var(--tone-neutral-bg)] text-[var(--tone-neutral-fg)] border-[var(--tone-neutral-border)]",
        accent: "bg-accent-soft text-accent border-accent-border",
      },
    },
    defaultVariants: {
      tone: "rejected",
    },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  dot?: boolean;
  pulse?: boolean;
}

export function Badge({ className, tone, dot = false, pulse = false, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ tone }), className)} {...props}>
      {dot ? (
        <span
          aria-hidden="true"
          className={cn(
            "h-1.5 w-1.5 rounded-full bg-current shrink-0",
            pulse ? "animate-status-pulse" : undefined,
          )}
        />
      ) : null}
      {children}
    </span>
  );
}
