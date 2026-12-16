"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSlidingIndicator } from "@/lib/ui/use-sliding-indicator";
import { SlidingPill } from "./sliding-pill";
import type { TabItem, WithClassName } from "@/types";

export type PillTabsProps<TId extends string> = WithClassName & {
  items: readonly TabItem<TId>[];
  activeId: TId;
  /** Accessible name of the navigation, e.g. "Home sections". */
  label: string;
};

/**
 * Link-based tabs: every tab is a route, so it can be shared, refreshed and prefetched.
 * One lime pill slides to the tab you tap, straight away (before the new page has loaded); it settles on the
 * real active tab once the URL changes.
 */
/** "start" / "end" when `id` is the first / last item: the pill stops at that wall. */
export function edgeOf(items: readonly { id: string }[], id: string): "start" | "end" | null {
  const index = items.findIndex((item) => item.id === id);
  if (index === 0) return "start";
  if (index === items.length - 1) return "end";
  return null;
}

export function PillTabs<TId extends string>({ items, activeId, label, className = "" }: PillTabsProps<TId>) {
  // The tab just tapped, until the URL catches up. Reset during render when the route changes (no effect needed).
  const [tapped, setTapped] = useState<TId | null>(null);
  const [interacted, setInteracted] = useState(false);
  const [routeId, setRouteId] = useState(activeId);
  if (routeId !== activeId) {
    setRouteId(activeId);
    setTapped(null);
  }
  const shownId = tapped ?? activeId;
  const { listRef, box } = useSlidingIndicator<HTMLUListElement>(shownId);

  // On a phone the row may scroll sideways: keep the active tab in view (e.g. after opening /activity directly).
  useEffect(() => {
    listRef.current?.querySelector(`[data-key="${activeId}"]`)?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [activeId, listRef]);

  return (
    <nav aria-label={label} className={`no-scrollbar overflow-x-auto py-1 ${className}`}>
      <ul ref={listRef} className="relative flex w-full min-w-max gap-1 rounded-full border border-line bg-white/[0.03] p-1">
        {box && (
          <li aria-hidden className="contents">
            <SlidingPill box={box} activeKey={shownId} bounce={interacted} edge={edgeOf(items, shownId)} shape="rounded-full" />
          </li>
        )}
        {items.map((item) => {
          const shown = item.id === shownId;
          return (
            <li key={item.id} className="flex-1">
              <Link
                href={item.href}
                data-key={item.id}
                aria-current={item.id === activeId ? "page" : undefined}
                onClick={() => {
                  setTapped(item.id);
                  setInteracted(true);
                }}
                className={`relative inline-flex min-h-11 w-full items-center justify-center rounded-full px-4 text-sm font-bold whitespace-nowrap transition-colors duration-300
                  motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime
                  ${shown ? "text-ink" : "text-muted hover:text-text"} ${shown && !box ? "bg-lime" : ""} ${!shown ? "hover:bg-white/[0.06]" : ""}`}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
