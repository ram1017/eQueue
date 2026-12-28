"use client";

import { type RefObject, useEffect } from "react";

/**
 * After a refused submit, scroll the first problem inside `container` into view and focus it, so the person sees
 * what to fix instead of wondering why nothing happened. Runs whenever `trigger` changes (pass the errors object
 * or the form state). A problem is a field marked `aria-invalid="true"` or a `role="alert"` message.
 */
export function useRevealFirstError(container: RefObject<HTMLElement | null>, trigger: unknown) {
  useEffect(() => {
    const first = container.current?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]');
    if (!first) return;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    first.scrollIntoView({ block: "center", behavior: smooth ? "smooth" : "auto" });
    if (first.matches("input, textarea, select")) first.focus({ preventScroll: true });
  }, [container, trigger]);
}
