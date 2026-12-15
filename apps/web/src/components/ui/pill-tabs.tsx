"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import type { TabItem, WithClassName } from "@/types";

export type PillTabsProps<TId extends string> = WithClassName & {
  items: readonly TabItem<TId>[];
  activeId: TId;
  /** Accessible name of the navigation, e.g. "Home sections". */
  label: string;
};

/** Link-based tabs: every tab is a route, so it can be shared, refreshed and prefetched. */
export function PillTabs<TId extends string>({ items, activeId, label, className = "" }: PillTabsProps<TId>) {
  const listRef = useRef<HTMLUListElement>(null);

  // On a phone the row scrolls sideways: keep the active tab in view (e.g. after opening /create directly).
  useEffect(() => {
    listRef.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [activeId]);

  return (
    <nav aria-label={label} className={`no-scrollbar -mx-4 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-0 ${className}`}>
      <ul ref={listRef} className="flex w-max gap-1 rounded-full border border-lime/20 bg-lime/[0.04] p-1 sm:w-full">
        {items.map((item) => {
          const active = item.id === activeId;
          return (
            <li key={item.id} className="sm:flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-full px-4 sm:w-full sm:justify-center text-sm font-bold whitespace-nowrap transition duration-200
                  motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime
                  ${active ? "bg-lime text-ink shadow-[0_4px_18px] shadow-lime/25" : "text-muted hover:bg-white/[0.06] hover:text-text"}`}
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
