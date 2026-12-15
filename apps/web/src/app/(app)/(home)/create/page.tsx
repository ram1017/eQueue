import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icons";
import { SectionLabel } from "@/components/ui/section-label";
import { TicketList } from "@/features/home/ticket-list";
import { hostEventToTicket } from "@/features/home/view-models";
import { getMyEvents, getRequestTime } from "@/lib/api";

export const metadata: Metadata = { title: "Create" };

/** Create: start a new event and manage the ones you host. */
export default async function CreatePage() {
  const events = await getMyEvents();
  const nowMs = await getRequestTime();

  return (
    <div className="space-y-8">
      {/* TODO(F2): /events/new is the create-event form. */}
      <ButtonLink href="/events/new" wide className="sm:w-auto">
        <Icon name="plus" className="size-5" />
        New event
      </ButtonLink>

      <section>
        <SectionLabel>My events</SectionLabel>
        {events.length > 0 ? (
          <TicketList tickets={events.map((event) => hostEventToTicket(event, nowMs))} className="mt-3" />
        ) : (
          <EmptyState
            icon="ticket"
            className="mt-3"
            title="No events yet"
            description="Create an event to get a code and QR your guests can use."
          />
        )}
      </section>
    </div>
  );
}
