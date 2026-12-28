import { getDiscoverEvents, getRequestTime } from "@/lib/api";
import { DiscoverList } from "./discover-list";

/**
 * "A queue you don't want to miss": trending and opening-soon events, separate from the tabs; nearby ones after the
 * person taps "near me" (the browser asks for the location only then). Always shown, so that button is reachable.
 */
export async function DiscoverSection() {
  const [events, nowMs] = await Promise.all([getDiscoverEvents(), getRequestTime()]);
  return <DiscoverList initial={events} nowMs={nowMs} />;
}
