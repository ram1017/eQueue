"use client";

import { usePathname } from "next/navigation";
import { PillTabs } from "@/components/ui/pill-tabs";
import { HOME_TABS } from "@/config/navigation";
import { getActiveHomeTab } from "@/lib/navigation/active-path";

/** Upcoming / Search / Scheduled / Past / Create. The active tab follows the URL. */
export function HomeTabs() {
  const pathname = usePathname();
  return <PillTabs items={HOME_TABS} activeId={getActiveHomeTab(pathname)} label="Home sections" />;
}
