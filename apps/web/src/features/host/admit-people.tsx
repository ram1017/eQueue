"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Icon } from "@/components/ui/icons";
import { admitPersonAction } from "./actions";
import type { HostPageView } from "./view-model";

export type AdmitPeopleProps = { eventId: string; bookingId: string; name: string; admit: NonNullable<HostPageView["admit"]> };

/**
 * One button per person of the party being served. The host ticks each one as they come in, in any order; a second tap
 * undoes it. The tick shows at once and the page catches up, so a busy door never waits for the network.
 */
export function AdmitPeople({ eventId, bookingId, name, admit }: AdmitPeopleProps) {
  const [people, tick] = useOptimistic(admit.people, (list, person: number) =>
    list.map((entry) => (entry.number === person ? { ...entry, admitted: !entry.admitted } : entry)),
  );
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function toggle(person: number, admitted: boolean) {
    startTransition(async () => {
      tick(person);
      const result = await admitPersonAction(eventId, bookingId, { person, admitted });
      setError(result.error);
    });
  }

  return (
    <div className="mt-4">
      {/* A big party scrolls inside its own box, so Next stays close. The padding keeps the focus ring from being cut. */}
      <div role="group" aria-label={`People with ${name}`} className="-m-1 flex max-h-60 flex-wrap gap-2 overflow-y-auto p-1">
        {people.map(({ number, admitted }) => (
          <button
            key={number}
            type="button"
            aria-pressed={admitted}
            aria-label={`Person ${number} of ${people.length}`}
            onClick={() => toggle(number, !admitted)}
            className={`inline-flex min-h-12 min-w-14 items-center justify-center gap-1.5 rounded-2xl px-3 font-display text-lg font-semibold tabular-nums transition active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime ${
              admitted ? "bg-lime text-ink" : "text-text ring-1 ring-line hover:ring-lime/40"
            }`}
          >
            {number}
            {admitted && <Icon name="check" className="size-4" />}
          </button>
        ))}
      </div>
      <p aria-live="polite" className="mt-3 text-sm text-muted">
        {admit.note}
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-alert">
          {error}
        </p>
      )}
    </div>
  );
}
