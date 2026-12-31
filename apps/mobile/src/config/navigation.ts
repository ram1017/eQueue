import type { IconName } from "@/components/icon";

export type NavItem = {
  /** File name of the screen in src/app/(tabs). */
  route: string;
  label: string;
  icon: IconName;
  /** Raised centre button (Scan). */
  prominent?: boolean;
};

/** Bottom navigation, left to right. Same five items as the web on phones. */
export const BOTTOM_NAV = [
  { route: "index", label: "Home", icon: "home" },
  { route: "search", label: "Search", icon: "search" },
  { route: "scan", label: "Scan", icon: "scan", prominent: true },
  { route: "activity", label: "Activity", icon: "clock" },
  { route: "me", label: "Me", icon: "user" },
] as const satisfies readonly NavItem[];
