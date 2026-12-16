"use client";

import Link from "next/link";
import { useState } from "react";
import { edgeOf } from "@/components/ui/pill-tabs";
import { SlidingPill } from "@/components/ui/sliding-pill";
import { useSlidingIndicator } from "@/lib/ui/use-sliding-indicator";
import type { ActivityView } from "./views";

const OPTIONS: readonly { id: ActivityView; label: string; href: string }[] = [
  { id: "joined", label: "Joined", href: "/activity" },
  { id: "hosted", label: "Hosted", href: "/activity?view=hosted" },
];

/** Small Joined / Hosted switch. Links, so each view can be shared and refreshed. The lime pill slides on tap. */
export function ActivitySwitch({ active }: { active: ActivityView }) {
  const [tapped, setTapped] = useState<ActivityView | null>(null);
  const [interacted, setInteracted] = useState(false);
  const [routeView, setRouteView] = useState(active);
  if (routeView !== active) {
    setRouteView(active);
    setTapped(null);
  }
  const shown = tapped ?? active;
  const { listRef, box } = useSlidingIndicator<HTMLElement>(shown);

  return (
    <nav ref={listRef} aria-label="Activity view" className="relative inline-flex rounded-xl border border-line bg-white/[0.03] p-1">
      {box && <SlidingPill box={box} activeKey={shown} bounce={interacted} edge={edgeOf(OPTIONS, shown)} shape="rounded-lg" />}
      {OPTIONS.map((option) => {
        const isShown = option.id === shown;
        return (
          <Link
            key={option.id}
            href={option.href}
            data-key={option.id}
            aria-current={option.id === active ? "page" : undefined}
            onClick={() => {
              setTapped(option.id);
              setInteracted(true);
            }}
            className={`relative inline-flex min-h-11 min-w-24 items-center justify-center rounded-lg px-4 text-sm font-semibold transition-colors duration-300
              motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime
              ${isShown ? "text-ink" : "text-muted hover:text-text"} ${isShown && !box ? "bg-lime" : ""}`}
          >
            {option.label}
          </Link>
        );
      })}
    </nav>
  );
}
