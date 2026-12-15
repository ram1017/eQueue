import type { WithClassName } from "@/types";

/** Placeholder block with a soft shimmer. Size it with `className`. */
export function Skeleton({ className = "" }: WithClassName) {
  return (
    <div
      aria-hidden
      className={`animate-shimmer rounded-xl bg-gradient-to-r from-surface via-panel to-surface bg-[length:200%_100%] motion-reduce:animate-none ${className}`}
    />
  );
}
