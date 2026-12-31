import { BlurTargetView } from "expo-blur";
import { useScrollToTop } from "expo-router";
import { type ReactNode, useRef, useState } from "react";
import { RefreshControl, type ScrollViewInstance, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedScrollHandler, useDerivedValue, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppFooter } from "@/components/app-footer";
import { Glass, type GlassTarget } from "@/components/glass";
import { StaleBanner } from "@/components/stale-banner";
import { TopBar } from "@/components/top-bar";
import { type ThemeColors, withThemeColors } from "@/features/auth/theme-colors";

type AppPageProps = {
  /** This page's scrolling content, for the glass bars over it. The bottom bar needs the same one. */
  glass?: GlassTarget;
  /** Pulled down. */
  onRefresh: () => Promise<unknown>;
  /** The latest try to refresh failed while older data is on screen. */
  stale?: "offline" | "failed" | null;
  children: ReactNode;
};

/** What every signed-in page has around it, like the web's app layout: top bar, scrolling content, footer. */
export function AppPage(props: AppPageProps) {
  return <Page fromClassName="text-lime" toClassName="text-forest" {...props} />;
}

/** The two colours are for the pull-down spinner (from) and the disc under it (to). */
const Page = withThemeColors(function Page({ glass, onRefresh, stale, children, fromStyle, toStyle }: AppPageProps & ThemeColors) {
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  // Known before it is measured (bar and its line), so the first frame is already in place; a banner makes it taller.
  const [headerHeight, setHeaderHeight] = useState(insets.top + 65);
  const [refreshing, setRefreshing] = useState(false);
  const scroller = useRef<ScrollViewInstance>(null);
  useScrollToTop(scroller);

  async function refresh() {
    setRefreshing(true);
    await onRefresh();
    setRefreshing(false);
  }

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
      <BlurTargetView ref={glass} style={{ flex: 1 }}>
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
            {children}
          </View>
          <View onLayout={(event) => footerTop.set(event.nativeEvent.layout.y)}>
            <AppFooter arrived={arrived} />
          </View>
        </Animated.ScrollView>
      </BlurTargetView>
      {/* over the page, which scrolls away under it */}
      <View className="absolute inset-x-0 top-0" style={{ paddingTop: insets.top }} onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)}>
        <Glass target={glass} className="bg-bg/70" solidClassName="bg-bg" />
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
