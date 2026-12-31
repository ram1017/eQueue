import { useLocalSearchParams } from "expo-router";
import { PlaceholderScreen } from "@/components/placeholder-screen";

export default function EventScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <PlaceholderScreen back title={`Event ${code}`} note="The event page is not built yet. For now, join on the web with this code." />;
}
