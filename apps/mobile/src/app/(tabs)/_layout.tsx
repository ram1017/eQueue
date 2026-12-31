import { Tabs } from "expo-router/js-tabs";
import { BottomNav } from "@/components/bottom-nav";
import { BOTTOM_NAV } from "@/config/navigation";

/** The five tabs. The bar itself is ours; expo-router keeps each tab's screen and state. */
export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <BottomNav {...props} />}>
      {BOTTOM_NAV.map((item) => (
        <Tabs.Screen key={item.route} name={item.route} options={{ title: item.label }} />
      ))}
    </Tabs>
  );
}
