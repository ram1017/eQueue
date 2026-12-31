import { Tabs } from "expo-router/js-tabs";
import { BottomNav } from "@/components/bottom-nav";
import { CreateFab } from "@/components/create-fab";
import { BOTTOM_NAV } from "@/config/navigation";
import { HomeProvider, useHome } from "@/features/home/home-context";

/** The five tabs and the event page. The bar itself is ours, with the "+" above it; expo-router keeps each tab's screen and state. */
export default function TabsLayout() {
  return (
    <HomeProvider>
      <HomeTabsLayout />
    </HomeProvider>
  );
}

function HomeTabsLayout() {
  const { glass, eventGlass } = useHome();
  const [index, search, activity] = glass;
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => (
        <>
          <BottomNav {...props} glass={{ index, search, activity, "e/[code]": eventGlass }} />
          <CreateFab />
        </>
      )}
    >
      {BOTTOM_NAV.map((item) => (
        <Tabs.Screen key={item.route} name={item.route} options={{ title: item.label }} />
      ))}
      {/* Not a tab: it opens under the same bars, like on the web. */}
      <Tabs.Screen name="e/[code]" options={{ title: "Event" }} />
    </Tabs>
  );
}
