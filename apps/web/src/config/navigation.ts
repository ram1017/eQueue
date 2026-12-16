import type { HomeTabId, NavItem, TabItem } from "@/types";

/** Pill tabs on the home screen. Each tab is its own route so it can be linked and refreshed. */
export const HOME_TABS = [
  { id: "upcoming", label: "Upcoming", href: "/" },
  { id: "search", label: "Search", href: "/search" },
  { id: "activity", label: "Activity", href: "/activity" },
] as const satisfies readonly TabItem<HomeTabId>[];

/** Bottom navigation on phones. From `md` the top bar and the home tabs take over. */
export const BOTTOM_NAV = [
  { id: "home", label: "Home", href: "/", icon: "home", activePaths: ["/"] },
  { id: "search", label: "Search", href: "/search", icon: "search", activePaths: ["/search"] },
  // TODO(F3): open the QR scanner. Until then it jumps to the code field.
  { id: "scan", label: "Scan", href: "/#join", icon: "scan", activePaths: [], prominent: true },
  { id: "activity", label: "Activity", href: "/activity", icon: "clock", activePaths: ["/activity"] },
  { id: "me", label: "Me", href: "/me", icon: "user", activePaths: ["/me"] },
] as const satisfies readonly NavItem[];
