import { HOME_TABS } from "@/config/navigation";
import type { HomeTabId, NavItem } from "@/types";

/** "/search/" -> "/search"; "/" stays "/". */
export function normalizePath(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
}

/** Which home tab a pathname belongs to. Unknown paths fall back to Upcoming. */
export function getActiveHomeTab(pathname: string): HomeTabId {
  const path = normalizePath(pathname);
  return HOME_TABS.find((tab) => tab.href === path)?.id ?? "upcoming";
}

export function isNavItemActive(item: Pick<NavItem, "activePaths">, pathname: string): boolean {
  return item.activePaths.includes(normalizePath(pathname));
}
