import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionLabel } from "@/components/ui/section-label";
import { EventList } from "@/features/home/event-list";
import { SearchBox } from "@/features/home/search-box";
import { TicketListSkeleton } from "@/features/home/ticket-list-skeleton";
import { getRequestTime, searchEvents } from "@/lib/api";

export const metadata: Metadata = { title: "Search" };

const MAX_QUERY_LENGTH = 60;

/**
 * Its own Suspense boundary, like Upcoming and Activity: on a tab switch the home layout's boundary is already
 * showing, so without one the previous tab's content stayed on screen until the search answered.
 */
export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <Suspense fallback={<TicketListSkeleton />}>
      <SearchResults searchParams={searchParams} />
    </Suspense>
  );
}

async function SearchResults({ searchParams }: Pick<PageProps<"/search">, "searchParams">) {
  const { q } = await searchParams;
  const query = (typeof q === "string" ? q : "").trim().slice(0, MAX_QUERY_LENGTH);
  const events = await searchEvents({ q: query });
  const nowMs = await getRequestTime();

  return (
    <div className="space-y-6">
      <SearchBox initialQuery={query} />

      {events.length > 0 ? (
        <section>
          <SectionLabel>{query ? `${events.length} ${events.length === 1 ? "result" : "results"}` : "Open now"}</SectionLabel>
          <EventList events={events} nowMs={nowMs} className="mt-3" />
        </section>
      ) : (
        <EmptyState
          icon="search"
          title={query ? `No events match “${query}”` : "Nothing is open right now"}
          description={query ? "Check the spelling, or try the event code." : "Check back soon, or enter a code you were given."}
        />
      )}
    </div>
  );
}
