import { Chip } from "@/components/ui/chip";
import { Icon } from "@/components/ui/icons";
import { ProgressBar } from "@/components/ui/progress-bar";
import type { TrackerState } from "@/types";
import { trackerBadge } from "./view-model";

export type QueueHeroProps = { title: string; venue: string; state: TrackerState };

function Numeral({ value, unit, caption }: { value: string; unit?: string; caption: string }) {
  // Two numbers share the row: four digits or more get a smaller size, so they never run into each other.
  const size = value.length > 3 && !unit ? "text-5xl sm:text-6xl xl:text-7xl" : "text-7xl sm:text-8xl xl:text-9xl";
  return (
    <div>
      <p className={`font-display leading-none tracking-tighter text-lime ${size}`}>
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
            <Numeral value={String(state.ahead)} caption={state.ahead === 1 ? "person ahead" : "people ahead"} />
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

      {state.phase === "queued" && (
        <>
          <div className="mt-6 grid grid-cols-2 gap-6">
            <Numeral value={`#${state.position}`} caption="your place in line" />
            <Numeral
              value={state.startClock.split(" ")[0]}
              unit={state.startClock.split(" ")[1]}
              caption={`Event starts ${state.startsOn.toLowerCase()}, ${state.startsIn}`}
            />
          </div>
          <p className="mt-6 flex items-center gap-2 text-sm text-muted">
            <Icon name="clock" className="size-4 shrink-0 text-lime" />
            The event has not started yet. Your place is kept; the countdown begins when the host starts.
          </p>
        </>
      )}

      {state.phase === "paused" && (
        <>
          <div className="mt-6">
            <Numeral value={`#${state.position}`} caption="your place in line" />
          </div>
          <p className="mt-6 flex items-center gap-2 text-sm text-muted">
            <Icon name="clock" className="size-4 shrink-0 text-lime" />
            The host paused for a moment. Your place is kept; the wait comes back when they resume.
          </p>
        </>
      )}

      {state.phase === "finished" && (
        <p className="mt-6 text-muted">This queue is finished. Your booking is kept in Past.</p>
      )}
    </section>
  );
}
