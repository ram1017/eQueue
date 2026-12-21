import { Suspense } from "react";
import { GreetingSkeleton, HomeGreeting } from "@/features/home/home-greeting";
import { DiscoverSection } from "@/features/home/discover-section";
import { HomeTabs } from "@/features/home/home-tabs";
import { JoinCard } from "@/features/home/join-card";
import { TicketListSkeleton } from "@/features/home/ticket-list-skeleton";

/**
 * Greeting, then "Join a queue" and the pill tabs across the full content width, then the tab's content,
 * then suggested events.
 * The content column is a size container, so lists pick 1 or 2 columns from the room they have.
 *
 * The tab content sits in a Suspense boundary here, for a first visit. On a tab switch this boundary is already
 * showing, so it cannot show a fallback: each tab page has its own boundary around its data, or the switch would wait
 * for the data before anything moves (Next's instant-navigation check flags that in dev).
 */
export default function HomeLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="space-y-6">
      <Suspense fallback={<GreetingSkeleton />}>
        <HomeGreeting />
      </Suspense>

      <section id="join" aria-label="Join a queue" className="scroll-mt-24">
        <JoinCard />
      </section>

      <div className="@container min-w-0">
        <HomeTabs />
        <div className="mt-5">
          <Suspense fallback={<TicketListSkeleton />}>{children}</Suspense>
        </div>
      </div>

      {/* suggestions, separate from the tabs; streams in after the user's own data */}
      <Suspense fallback={null}>
        <DiscoverSection />
      </Suspense>
    </div>
  );
}
