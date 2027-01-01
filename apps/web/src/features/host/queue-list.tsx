import type { HostEvent } from "@equeue/contracts";
import { formatClock } from "@/lib/format/time";
import { RemovePartyButton } from "./remove-party-button";
import { waitingPeople } from "./view-model";

/** How many rows to draw; the rest are summed up underneath. */
const SHOWN = 20;

export type QueueListProps = { event: HostEvent; canRemove: boolean };

/** The line as the host sees it: position, name, how many people, when they joined; Remove while serving. */
export function QueueList({ event, canRemove }: QueueListProps) {
  const rows = event.queue.slice(0, SHOWN);
  /** People behind the last row drawn. */
  const more = waitingPeople(event) - rows.reduce((sum, entry) => sum + entry.partySize, 0);

  if (rows.length === 0) {
    return <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted">Nobody in the queue yet.</p>;
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-line">
      <ol className="divide-y divide-line">
        {rows.map((entry) => (
          <li key={entry.bookingId} className={`flex items-center gap-3 px-4 py-2.5 ${entry.position === 1 ? "bg-white/[0.04]" : ""}`}>
            <span
              className={`w-8 shrink-0 font-display text-lg font-semibold tabular-nums ${entry.position === 1 ? "text-lime" : "text-muted"}`}
            >
              {entry.position}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{entry.name}</span>
              <span className="block text-xs text-muted">
                {entry.partySize} {entry.partySize === 1 ? "person" : "people"} · joined {formatClock(entry.joinedAt)}
              </span>
            </span>
            {canRemove && (
              <RemovePartyButton eventId={event.id} bookingId={entry.bookingId} name={entry.name} position={entry.position} />
            )}
          </li>
        ))}
      </ol>
      {more > 0 && <p className="border-t border-line px-4 py-3 text-center text-sm text-muted">and {more} more waiting</p>}
    </div>
  );
}
