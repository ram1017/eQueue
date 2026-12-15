import type { HomeTabId, NavItem, TabItem } from "@/types";

/** Pill tabs on the home screen. Each tab is its own route so it can be linked and refreshed. */
export const HOME_TABS = [
  { id: "upcoming", label: "Upcoming", href: "/" },
  { id: "search", label: "Search", href: "/search" },
  { id: "scheduled", label: "Scheduled", href: "/scheduled" },
  { id: "past", label: "Past", href: "/past" },
  { id: "create", label: "Create", href: "/create" },
] as const satisfies readonly TabItem<HomeTabId>[];

/** Bottom navigation on phones. From `md` the top bar and the home tabs take over. */
export const BOTTOM_NAV = [
  { id: "home", label: "Home", href: "/", icon: "home", activePaths: ["/", "/past", "/create"] },
  { id: "search", label: "Search", href: "/search", icon: "search", activePaths: ["/search"] },
  // TODO(F3): open the QR scanner. Until then it jumps to the code field.
  { id: "scan", label: "Scan", href: "/#join", icon: "scan", activePaths: [], prominent: true },
  { id: "scheduled", label: "Scheduled", href: "/scheduled", icon: "clock", activePaths: ["/scheduled"] },
  { id: "me", label: "Me", href: "/me", icon: "user", activePaths: ["/me"] },
] as const satisfies readonly NavItem[];
