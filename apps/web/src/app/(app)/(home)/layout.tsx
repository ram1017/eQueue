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
 * The tab content sits in ONE Suspense boundary that lives in this layout (no per-tab loading.tsx): on the first
 * visit it shows the skeleton, but on a tab switch the boundary is already showing content, so React keeps the
 * current tab on screen until the next one is ready and swaps once. No skeleton flash, no double jump.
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
