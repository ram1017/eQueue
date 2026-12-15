import { Chip } from "@/components/ui/chip";
import { Icon } from "@/components/ui/icons";
import { ProgressBar } from "@/components/ui/progress-bar";
import type { TrackerState } from "@/types";
import { trackerBadge } from "./view-model";

export type QueueHeroProps = { title: string; venue: string; state: TrackerState };

function Numeral({ value, unit, caption }: { value: string; unit?: string; caption: string }) {
  return (
    <div>
      <p className="font-display text-7xl leading-none tracking-tighter text-lime sm:text-8xl xl:text-9xl">
        {value}
        {unit && <span className="ml-2 font-sans text-xl tracking-normal text-muted">{unit}</span>}
      </p>
      <p className="mt-2 text-sm text-muted">{caption}</p>
    </div>
  );
}

/** The big card: status chip, event name, then numerals that depend on the phase of the queue. */
export function QueueHero({ title, venue, state }: QueueHeroProps) {
  const badge = trackerBadge(state);

  return (
    <section
      aria-label="Queue status"
      className="relative isolate overflow-hidden rounded-3xl border border-lime/25 bg-gradient-to-br from-surface to-panel p-6 shadow-xl shadow-black/30 sm:p-8"
    >
      <div
        aria-hidden
        className="absolute -top-20 -right-16 -z-10 size-72 animate-float rounded-full bg-lime/15 blur-3xl motion-reduce:animate-none"
      />

      <Chip tone={badge.tone} pulse={badge.pulse}>
        {badge.label}
      </Chip>
      <h2 className="mt-3 font-display text-xl font-semibold tracking-tight sm:text-2xl">
        {title} <span className="text-muted">· {venue}</span>
      </h2>

      {state.phase === "live" && (
        <>
          <div className="mt-6 grid grid-cols-2 gap-6">
            <Numeral value={state.etaMinutes === null ? "–" : String(state.etaMinutes)} caption="minutes to go" />
            <Numeral value={String(state.ahead)} caption="people ahead" />
          </div>
          <ProgressBar value={state.progress} label="Queue progress" className="mt-7" />
          <p className="mt-3 text-sm text-muted">
            {state.arriveBy ? `Arrive by ${state.arriveBy}` : "We will tell you when to arrive"}
          </p>
        </>
      )}

      {state.phase === "called" && (
        <div className="mt-6">
          <Numeral value="Now" caption="You are up. Head to the entrance and show your code." />
        </div>
      )}

      {state.phase === "scheduled" && (
        <>
          <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-8">
            <div className={state.bookedAhead === null ? "col-span-2" : "col-span-2 sm:col-span-1"}>
              <Numeral
                value={state.startClock.split(" ")[0]}
                unit={state.startClock.split(" ")[1]}
                caption={`Queue opens ${state.startsOn.toLowerCase()}, ${state.startsIn}`}
              />
            </div>
            {state.bookedAhead !== null && (
              <div className="col-span-2 sm:col-span-1">
                <Numeral value={String(state.bookedAhead)} caption="people booked ahead of you" />
              </div>
            )}
          </div>
          <p className="mt-6 flex items-center gap-2 text-sm text-muted">
            <Icon name="clock" className="size-4 text-lime" />
            {state.reminder ? "We will remind you before it opens." : "Reminders are off for this booking."}
          </p>
        </>
      )}

      {state.phase === "finished" && (
        <p className="mt-6 text-muted">This queue is finished. Your booking is kept in Past.</p>
      )}
    </section>
  );
}
