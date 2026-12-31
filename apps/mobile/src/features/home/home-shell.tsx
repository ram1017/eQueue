import { useFocusEffect } from "expo-router";
import { type ReactNode, useCallback } from "react";
import { View } from "react-native";
import { AppPage } from "@/components/app-page";
import { useReloadOnFocus } from "@/lib/data/use-loader";
import { DiscoverList } from "./discover-list";
import { Greeting } from "./greeting";
import { useHome } from "./home-context";
import { HomeTabs } from "./home-tabs";
import { JoinCard } from "./join-card";

type HomeShellProps = {
  /** Which of the home tabs this screen is: 0 Upcoming, 1 Search, 2 Activity. */
  tab: number;
  /** Loads the tab's own data again, on every visit and when pulled down. */
  reload?: () => Promise<void>;
  /** The latest try to refresh the tab failed while older data is on screen. */
  stale?: "offline" | "failed" | null;
  children: ReactNode;
};

/** What Upcoming, Search and Activity have around them, like the web's home layout: greeting, join card, tabs, suggestions. */
export function HomeShell({ tab, reload, stale, children }: HomeShellProps) {
  const { discover, glass, pill } = useHome();
  const reloadAll = useCallback(async () => {
    await Promise.all([reload?.(), discover.reload()]);
  }, [discover, reload]);
  useReloadOnFocus(reloadAll);
  // Also when the screen was opened from the bottom bar.
  useFocusEffect(useCallback(() => pill.moveTo(tab), [pill, tab]));

  return (
    <AppPage glass={glass[tab]} stale={stale} onRefresh={() => Promise.all([reload?.(), discover.refresh()])}>
      <Greeting />
      <JoinCard />
      <View>
        <HomeTabs active={tab} />
        <View className="mt-5">{children}</View>
      </View>
      <DiscoverList />
    </AppPage>
  );
}
