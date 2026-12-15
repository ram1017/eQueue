"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Icon } from "@/components/ui/icons";

const DEBOUNCE_MS = 250;

/** One search field for event name, venue and code. The query lives in the URL (`?q=`) so results can be shared. */
export function SearchBox({ initialQuery }: { initialQuery: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [value, setValue] = useState(initialQuery);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    const next = value.trim();
    if (next === initialQuery) return;
    const timer = setTimeout(() => {
      startTransition(() => router.replace(next ? `${pathname}?q=${encodeURIComponent(next)}` : pathname));
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [value, initialQuery, pathname, router]);

  return (
    <div className="relative">
      <Icon name="search" className="pointer-events-none absolute top-1/2 left-5 size-5 -translate-y-1/2 text-muted" />
      <input
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Search events by name or code"
        aria-label="Search events by name or code"
        autoComplete="off"
        enterKeyHint="search"
        maxLength={60}
        className="h-14 w-full rounded-full border border-line bg-bg/60 pr-12 pl-13 text-base text-text outline-none transition duration-200
          placeholder:text-muted/60 focus:border-lime focus:ring-4 focus:ring-lime/15 motion-reduce:transition-none"
      />
      {isPending && (
        <span
          aria-hidden
          className="absolute top-1/2 right-5 size-4 -translate-y-1/2 animate-spin rounded-full border-2 border-lime border-t-transparent motion-reduce:animate-none"
        />
      )}
    </div>
  );
}
