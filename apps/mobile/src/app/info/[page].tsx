import { useLocalSearchParams } from "expo-router";
import { PlaceholderScreen } from "@/components/placeholder-screen";

const TITLES: Record<string, string> = { about: "About", help: "Help", privacy: "Privacy", terms: "Terms" };

/** The footer's pages. Not written yet, on the web either. */
export default function InfoScreen() {
  const { page } = useLocalSearchParams<{ page: string }>();
  return <PlaceholderScreen back title={TITLES[page] ?? "eQueue"} note="This page is not written yet." />;
}
