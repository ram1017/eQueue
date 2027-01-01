import type { HostEvent, HostServing } from "@equeue/contracts";
import { formatClock, formatDayLabel } from "@/lib/format/time";

/** The one thing the host can do next, shown at the top of the page. */
export type HostPrimaryAction = "openQueue" | "start" | "serveNext" | "resume";

/** The other buttons, quieter, under the top card. Close asks first. */
export type HostSecondaryAction = "noShow" | "pause" | "close";

export type HostAction = HostPrimaryAction | HostSecondaryAction;

export type HostSecondary = { kind: HostSecondaryAction; label: string; confirm?: { title: string; body: string; yes: string } };

export type HostPageView = {
  /** Title and line of the top card. */
  headline: string;
  body: string;
  action: { kind: HostPrimaryAction; label: string } | null;
  secondary: HostSecondary[];
  /** The party called by the last Next, while serving. */
  nowServing: HostServing | null;
  /** A button per person of that party, to tick as they come in, and what it means for Next. Only live, for 2 or more. */
  admit: { people: { number: number; admitted: boolean }[]; note: string } | null;
  stats: { label: string; value: string }[];
  /** Show the queue list (once it is open) and whether rows can be removed (while the queue runs). */
  showQueue: boolean;
  canRemove: boolean;
  /** Keep the page live (its SSE feed) while the event runs. */
  live: boolean;
  details: { label: string; value: string }[];
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Minutes per person, to one decimal when short ("2.4"), whole when long ("12"). */
const formatPace = (minutes: number) => (minutes < 10 ? String(Math.round(minutes * 10) / 10) : String(Math.round(minutes)));

/** People still waiting: everyone in the queue, without the people being served (the ones let in already left it). */
export function waitingPeople(event: Pick<HostEvent, "inQueue" | "nowServing">): number {
  return Math.max(0, event.inQueue - (event.nowServing ? event.nowServing.partySize - event.nowServing.admitted.length : 0));
}

/** Up to this many people get a button each; a bigger party is let in as a whole with Next. */
const MAX_TICKS = 100;

function admitView({ partySize, admitted }: HostServing): HostPageView["admit"] {
  if (partySize < 2) return null;
  if (partySize > MAX_TICKS) return { people: [], note: "Too many people to tick one by one. Next counts everyone as served." };
  const missing = partySize - admitted.length;
  return {
    people: Array.from({ length: partySize }, (_, i) => ({ number: i + 1, admitted: admitted.includes(i + 1) })),
    note:
      admitted.length === 0
        ? "Tick each person as they come in."
        : missing === 0
          ? "Everyone is in. Press Next when you are ready."
          : `${admitted.length} of ${partySize} are in. Press Next now and ${plural(missing, "person counts", "people count")} as ${missing === 1 ? "a no-show" : "no-shows"}.`,
  };
}

/**
 * Everything the host page says for one event, by status:
 * Saved -> "Open queue"; Queued -> "Start event"; Live -> "Next" (the party being served is done, the first in line
 * is called), a tick per person, No-show, Pause, and Remove on rows; Paused -> "Resume"; any of these can be closed; Closed -> read only.
 */
export function hostPageView(event: HostEvent, nowMs: number): HostPageView {
  const when = (iso: string) => `${formatDayLabel(iso, nowMs)}, ${formatClock(iso)}`;
  const waiting = waitingPeople(event);

  const details = [
    { label: "Event starts", value: when(event.startsAt) },
    { label: "Place", value: event.lat === undefined ? event.venue : `${event.venue} (pinned on map)` },
    ...(event.status === "scheduled"
      ? [{ label: "Queue opens", value: event.queueOpensAt ? `${when(event.queueOpensAt)} (you open it)` : "When you open it" }]
      : []),
    { label: "Max per booking", value: plural(event.maxGroupSize, "person", "people") },
    { label: "Minutes per person", value: event.minPerPerson ? `${event.minPerPerson} min` : "Not set" },
    ...(event.description ? [{ label: "Description", value: event.description }] : []),
  ];

  // The design reference's four tiles. "Avg / person" is the pace the waits use: learned, or the host's figure.
  const queueStats = [
    { label: "Waiting", value: String(waiting) },
    { label: "Served", value: String(event.served) },
    { label: "Avg / person", value: event.paceMinutes === null ? "–" : `${formatPace(event.paceMinutes)}m` },
    { label: "No-shows", value: String(event.noShows) },
  ];
  const close = (body: string): HostSecondary => ({
    kind: "close",
    label: "Close event",
    confirm: { title: "Close this event?", body, yes: "Close event" },
  });
  const closeWithPeople = close(
    waiting === 0 && !event.nowServing
      ? "Nobody is in line. The event ends and nobody can join any more."
      : "Everyone still in line loses their place, and nobody can join any more. This cannot be undone.",
  );

  const base = { nowServing: null, admit: null, stats: [], showQueue: false, canRemove: false, live: false, details, secondary: [] };

  switch (event.status) {
    case "scheduled":
      return {
        ...base,
        headline: "Queue not open yet",
        body: event.queueOpensAt
          ? `Planned for ${when(event.queueOpensAt)}. Visitors can join once you open it.`
          : "Visitors can join once you open it.",
        action: { kind: "openQueue", label: "Open queue" },
        secondary: [close("The event is cancelled: nobody can join, and people who asked to be notified hear nothing.")],
        stats: [{ label: "Code", value: event.code }],
      };
    case "open":
      return {
        ...base,
        headline: "Queue is open",
        body:
          waiting === 0
            ? "Nobody has joined yet. Start the event when you are ready to serve."
            : `${plural(waiting, "person", "people")} waiting. Start the event to serve them one by one.`,
        action: { kind: "start", label: "Start event" },
        secondary: [closeWithPeople],
        stats: queueStats,
        showQueue: true,
        canRemove: true,
        live: true,
      };
    case "live":
    case "paused": {
      const serving = event.nowServing ?? null;
      const paused = event.status === "paused";
      // Once someone is ticked, the line under the ticks says what Next will do.
      const pressNext = serving?.admitted.length ? "" : " Press Next when they are done.";
      const canServe = !paused && (serving !== null || waiting > 0);
      return {
        ...base,
        headline: paused ? "Paused" : serving ? "Now serving" : waiting === 0 ? "Nobody waiting" : "Ready to call",
        body: paused
          ? "Waits are hidden and nobody is called. People can still join. Resume when you are ready."
          : serving
            ? waiting === 0
              ? `Nobody else is waiting.${pressNext}`
              : `${plural(waiting, "person", "people")} waiting.${pressNext}`
            : waiting === 0
              ? "New people appear here as they join."
              : `${plural(waiting, "person", "people")} waiting. Press Next to call the first one.`,
        action: paused ? { kind: "resume", label: "Resume" } : canServe ? { kind: "serveNext", label: "Next" } : null,
        secondary: [
          ...(!paused && serving?.admitted.length === 0 ? [{ kind: "noShow", label: "No-show" } as const] : []),
          ...(!paused ? [{ kind: "pause", label: "Pause" } as const] : []),
          closeWithPeople,
        ],
        nowServing: serving,
        admit: serving && !paused ? admitView(serving) : null,
        stats: queueStats,
        showQueue: true,
        canRemove: true,
        live: true,
      };
    }
    case "closed":
      return {
        ...base,
        headline: "Event finished",
        body: "This queue is closed.",
        action: null,
        stats: queueStats.filter((stat) => stat.label !== "Waiting"),
      };
    case "draft":
      return { ...base, headline: "Draft", body: "Finish the form to create this event.", action: null };
  }
}
