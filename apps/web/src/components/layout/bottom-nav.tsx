"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/icons";
import { BOTTOM_NAV } from "@/config/navigation";
import { isNavItemActive } from "@/lib/navigation/active-path";

/** Phone navigation: floating glass bar with a raised Scan button. Hidden from `md`. */
export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden"
    >
      <ul className="mx-auto flex max-w-md items-end rounded-3xl border border-line bg-panel/90 px-1 py-1.5 shadow-2xl shadow-black/50 backdrop-blur-xl">
        {BOTTOM_NAV.map((item) => {
          const active = isNavItemActive(item, pathname);
          return (
            <li key={item.id} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`group flex min-h-14 flex-col items-center justify-end gap-1 rounded-2xl text-[0.7rem] font-semibold transition duration-200
                  motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-lime
                  ${active ? "text-lime" : "text-muted hover:text-text"}`}
              >
                {"prominent" in item && item.prominent ? (
                  <span className="-mt-8 flex size-13 items-center justify-center rounded-2xl bg-gradient-to-br from-lime to-mint text-ink shadow-[0_8px_24px] shadow-lime/30 transition group-active:scale-95 motion-reduce:transition-none motion-reduce:group-active:scale-100">
                    <Icon name={item.icon} />
                  </span>
                ) : (
                  <Icon name={item.icon} className={`size-6 transition motion-reduce:transition-none ${active ? "scale-110" : ""}`} />
                )}
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
