"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/icons";

/** Where the button would only point at the page you are on. */
const HIDDEN = [/^\/events\/new\/?$/, /^\/events\/[^/]+\/edit\/?$/];

/**
 * Lime "+" in the bottom-right corner on every signed-in page: create an event from anywhere.
 * Phones: above the bottom bar (and the safe area). From `md`: the corner.
 */
export function CreateFab() {
  const pathname = usePathname();
  if (HIDDEN.some((pattern) => pattern.test(pathname))) return null;

  return (
    <Link
      href="/events/new"
      aria-label="Create event"
      title="Create event"
      className="fixed right-4 bottom-[calc(6.25rem+env(safe-area-inset-bottom))] z-40 flex size-14 items-center justify-center rounded-2xl bg-lime text-ink
        shadow-[0_10px_30px_-8px] shadow-lime/60 transition duration-200 hover:bg-lime-soft active:scale-95
        motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime
        md:right-8 md:bottom-8"
    >
      <Icon name="plus" className="size-7" />
    </Link>
  );
}
