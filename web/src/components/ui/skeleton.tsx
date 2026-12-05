import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils.ts";

export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl bg-recessed skeleton-shimmer",
        className,
      )}
      {...props}
    />
  );
}
