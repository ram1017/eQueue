import type { IconName } from "./ui";

export type HomeTabId = "upcoming" | "search" | "scheduled" | "past" | "create";

export type TabItem<TId extends string = string> = {
  id: TId;
  label: string;
  href: string;
};

export type NavItem = {
  id: string;
  label: string;
  href: string;
  icon: IconName;
  /** Pathnames where this item shows as active. */
  activePaths: readonly string[];
  /** Raised centre button (Scan). */
  prominent?: boolean;
};
