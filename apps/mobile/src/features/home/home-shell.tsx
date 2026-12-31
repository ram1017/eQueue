import { BlurTargetView } from "expo-blur";
import { useFocusEffect, useScrollToTop } from "expo-router";
import { type ReactNode, useCallback, useRef, useState } from "react";
import { RefreshControl, type ScrollViewInstance, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedScrollHandler, useDerivedValue, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppFooter } from "@/components/app-footer";
import { Glass } from "@/components/glass";
import { StaleBanner } from "@/components/stale-banner";
import { TopBar } from "@/components/top-bar";
import { type ThemeColors, withThemeColors } from "@/features/auth/theme-colors";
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
export function HomeShell(props: HomeShellProps) {
  return <Shell fromClassName="text-lime" toClassName="text-forest" {...props} />;
}

/** The two colours are for the pull-down spinner (from) and the disc under it (to). */
const Shell = withThemeColors(function Shell({ tab, reload, stale, children, fromStyle, toStyle }: HomeShellProps & ThemeColors) {
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  const { discover, glass, pill } = useHome();
  // Known before it is measured (bar and its line), so the first frame is already in place; a banner makes it taller.
  const [headerHeight, setHeaderHeight] = useState(insets.top + 65);
  const [refreshing, setRefreshing] = useState(false);
  const scroller = useRef<ScrollViewInstance>(null);
  useScrollToTop(scroller);

  const reloadAll = useCallback(async () => {
    await Promise.all([reload?.(), discover.reload()]);
  }, [discover, reload]);
  async function refresh() {
    setRefreshing(true);
    await Promise.all([reload?.(), discover.refresh()]);
    setRefreshing(false);
  }
  useReloadOnFocus(reloadAll);
  // Also when the screen was opened from the bottom bar.
  useFocusEffect(useCallback(() => pill.moveTo(tab), [pill, tab]));

  const y = useSharedValue(0);
  const viewHeight = useSharedValue(0);
  const contentHeight = useSharedValue(0);
  const footerTop = useSharedValue(Number.MAX_SAFE_INTEGER);
  const onScroll = useAnimatedScrollHandler((event) => {
    y.set(event.contentOffset.y);
  });
  const scrolled = useDerivedValue(() => clamp01(y.get() / Math.max(1, contentHeight.get() - viewHeight.get())));
  // The web's scroll timeline for the footer dots: they arrive when the strip has risen 35% of the way up the screen.
  const arrived = useDerivedValue(() => clamp01((y.get() + viewHeight.get() - footerTop.get()) / ((screenHeight + 40) * 0.35)));

  return (
    <View className="flex-1">
      <BlurTargetView ref={glass[tab]} style={{ flex: 1 }}>
        {/* The blur sees only what is inside its target, so the page's background has to be in there too. */}
        <View className="absolute inset-0 bg-bg" />
        <Animated.ScrollView
          ref={scroller}
          style={{ flex: 1 }}
          onScroll={onScroll}
          scrollEventThrottle={16}
          onLayout={(event) => viewHeight.set(event.nativeEvent.layout.height)}
          onContentSizeChange={(_, height) => contentHeight.set(height)}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1, paddingTop: headerHeight }}
          scrollIndicatorInsets={{ top: headerHeight }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void refresh()}
              progressViewOffset={headerHeight}
              tintColor={fromStyle?.color}
              colors={fromStyle?.color ? [fromStyle.color] : undefined}
              progressBackgroundColor={toStyle?.color}
            />
          }
        >
          {/* faint light at the top of the page */}
          <View pointerEvents="none" className="absolute inset-x-0 top-0 h-96 bg-linear-to-b from-white/[0.03] to-white/0" />
          <View className="grow gap-6 px-4 pt-6 pb-14">
            <Greeting />
            <JoinCard />
            <View>
              <HomeTabs active={tab} />
              <View className="mt-5">{children}</View>
            </View>
            <DiscoverList />
          </View>
          <View onLayout={(event) => footerTop.set(event.nativeEvent.layout.y)}>
            <AppFooter arrived={arrived} />
          </View>
        </Animated.ScrollView>
      </BlurTargetView>
      {/* over the page, which scrolls away under it */}
      <View className="absolute inset-x-0 top-0" style={{ paddingTop: insets.top }} onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)}>
        <Glass target={glass[tab]} className="bg-bg/70" solidClassName="bg-bg" />
        {stale && <StaleBanner reason={stale} />}
        <TopBar scrolled={scrolled} />
      </View>
    </View>
  );
});

function clamp01(value: number): number {
  "worklet";
  return Math.min(1, Math.max(0, value));
}
