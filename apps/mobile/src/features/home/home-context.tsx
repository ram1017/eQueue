import type { BookingSummary } from "@equeue/contracts";
import { createContext, createRef, type ReactNode, useContext, useMemo, useState } from "react";
import type { GlassTarget } from "@/components/glass";
import { api } from "@/lib/auth/session";
import { createLoader, type Loader } from "@/lib/data/loader";
import { locate } from "@/lib/location/locate";
import { createDiscover, type Discover } from "./discover";
import { HOME_TABS, type PillMotion, usePillMotion } from "./pill-motion";

type HomeData = {
  upcoming: Loader<BookingSummary[]>;
  discover: Discover;
  pill: PillMotion;
  /** Each tab's scrolling content (Upcoming, Search, Activity), for the glass bars over it. */
  glass: readonly GlassTarget[];
  /** The same for the event page, which opens inside the tabs. */
  eventGlass: GlassTarget;
};

const HomeContext = createContext<HomeData | null>(null);

/**
 * What Upcoming, Search and Activity share. It lives inside the signed-in tabs, so signing out throws it away and the
 * next person never sees someone else's queues.
 */
export function HomeProvider({ children }: { children: ReactNode }) {
  const [data] = useState(() => ({
    upcoming: createLoader(() => api.getMyBookings("upcoming")),
    discover: createDiscover({ load: api.getDiscoverEvents, locate }),
    glass: HOME_TABS.map((): GlassTarget => createRef()),
    eventGlass: createRef() as GlassTarget,
  }));
  const pill = usePillMotion();
  const value = useMemo(() => ({ ...data, pill }), [data, pill]);
  return <HomeContext.Provider value={value}>{children}</HomeContext.Provider>;
}

export function useHome(): HomeData {
  const home = useContext(HomeContext);
  if (!home) throw new Error("useHome needs HomeProvider above it");
  return home;
}
