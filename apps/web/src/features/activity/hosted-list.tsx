import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icons";
import { SectionLabel } from "@/components/ui/section-label";
import { TicketList } from "@/features/home/ticket-list";
import { groupHostedEvents, hostEventToTicket } from "@/features/home/view-models";
import { getMyEvents, getRequestTime } from "@/lib/api";

/** Activity › Hosted: create an event, then your events by Live now / Coming up / Finished. */
export async function HostedList() {
  const events = await getMyEvents();
  const nowMs = await getRequestTime();
  const groups = groupHostedEvents(events);

  return (
    <div className="space-y-8">
      {/* TODO(F2): /events/new is the create-event form. */}
      <ButtonLink href="/events/new" wide className="sm:w-auto">
        <Icon name="plus" className="size-5" />
        Create event
      </ButtonLink>

      {groups.length === 0 ? (
        <EmptyState
          icon="ticket"
          title="No events yet"
          description="Create an event to get a code and QR your guests can use."
        />
      ) : (
        groups.map((group) => (
          <section key={group.key}>
            <SectionLabel>{group.label}</SectionLabel>
            <TicketList tickets={group.events.map((event) => hostEventToTicket(event, nowMs))} className="mt-3" />
          </section>
        ))
      )}
    </div>
  );
}
