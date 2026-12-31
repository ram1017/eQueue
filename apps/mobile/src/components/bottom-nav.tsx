import type { BottomTabBarProps } from "expo-router/js-tabs";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Glass, type GlassTarget } from "@/components/glass";
import { Icon } from "@/components/icon";
import { NavHighlight } from "@/components/nav-highlight";
import { BOTTOM_NAV } from "@/config/navigation";
import { navIndex } from "@/lib/navigation/nav-highlight";

type BottomNavProps = BottomTabBarProps & { /** What scrolls under the bar, by tab. A tab without one gets a solid bar. */ glass: Record<string, GlassTarget | undefined> };

/** The web's floating glass bar with the raised Scan button, plus the highlight that slides to the tab you tap. */
export function BottomNav({ state, emitter, navigateToTab, insets, glass }: BottomNavProps) {
  const [rowWidth, setRowWidth] = useState(0);
  const activeRoute = state.routes[state.index];
  const activeIndex = navIndex(activeRoute?.name);

  function open(routeName: string) {
    const route = state.routes.find((candidate) => candidate.name === routeName);
    if (!route) return;
    // Lets a screen react to its own tab being tapped again (e.g. scroll to top), and stop the switch.
    const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
    if (route.key !== activeRoute?.key && !event.defaultPrevented) navigateToTab(route.key);
  }

  return (
    <View pointerEvents="box-none" className="absolute inset-x-0 bottom-0 px-3" style={{ paddingBottom: Math.max(12, insets.bottom) }}>
      <View className="rounded-3xl border border-line px-1 py-1.5">
        <Glass target={activeRoute && glass[activeRoute.name]} radius={23} className="bg-panel/90" solidClassName="bg-panel" />
        <View role="tablist" className="flex-row items-end" onLayout={(event) => setRowWidth(event.nativeEvent.layout.width)}>
          {rowWidth > 0 && activeIndex >= 0 && <NavHighlight index={activeIndex} rowWidth={rowWidth} />}
          {BOTTOM_NAV.map((item, index) => {
            const active = index === activeIndex;
            return (
              <Pressable
                key={item.route}
                role="tab"
                aria-label={item.label}
                aria-selected={active}
                onPress={() => open(item.route)}
                className="min-h-14 flex-1 items-center justify-end gap-1 pb-1.5 active:opacity-70"
              >
                {"prominent" in item ? (
                  <View className="-mt-8 size-13 items-center justify-center rounded-2xl bg-lime bg-linear-to-br from-lime to-mint shadow-[0_8px_24px] shadow-lime/30">
                    <Icon name={item.icon} className="text-ink" />
                  </View>
                ) : (
                  <Icon name={item.icon} className={active ? "scale-110 text-lime" : "scale-100 text-muted"} />
                )}
                <Text className={`font-body-semibold text-[0.7rem] leading-normal ${active ? "text-lime" : "text-muted"}`}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}
