"use client";

import { usePathname } from "next/navigation";

/**
 * Decorative: a hairline under the top bar that fills with lime as the page scrolls, with a soft glow at its
 * leading edge (CSS scroll timeline, no JS on scroll). Not shown where the browser has no scroll timelines,
 * for reduced motion, or on the queue tracker, where a moving progress line could be confused with the real position.
 */
export function ScrollQueueBar() {
  const pathname = usePathname();
  if (pathname.startsWith("/queue/")) return null;

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 -bottom-px hidden h-0.5 overflow-hidden
        supports-[animation-timeline:scroll()]:block motion-reduce:!hidden"
    >
      <div className="queue-progress-motion absolute inset-0">
        {/* the fill: fades in from nothing, brightest at the head */}
        <div className="absolute inset-0 bg-gradient-to-r from-lime/0 via-lime/40 to-lime" />
        {/* the head: a short bright highlight with a glow */}
        <div className="absolute inset-y-0 right-0 w-24 bg-gradient-to-r from-lime/0 to-lime-soft shadow-[0_0_12px_1px] shadow-lime/50" />
      </div>
    </div>
  );
}
