import type { CSSProperties } from "react";

/** Entrance delay for the nth item of a list (capped so long lists do not feel slow). */
export function staggerStyle(index: number, stepMs = 60, maxSteps = 8): CSSProperties {
  return { animationDelay: `${Math.min(index, maxSteps) * stepMs}ms` };
}
