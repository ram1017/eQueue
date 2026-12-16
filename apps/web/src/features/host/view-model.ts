import type { HostEvent } from "@equeue/contracts";
import { formatClock, formatDayLabel, formatMinutes } from "@/lib/format/time";

/** The one thing the host can do next, shown at the top of the page. */
export type HostPrimaryAction = "openQueue" | "start" | "serveNext";

export type HostPageView = {
  /** Title and line of the top card. */
  headline: string;
  body: string;
  action: { kind: HostPrimaryAction; label: string } | null;
  /** Party at the front, while serving. */
  nowServing: HostEvent["queue"][number] | null;
  stats: { label: string; value: string }[];
  /** Show the queue list (once it is open) and whether rows can be removed (only while serving). */
  showQueue: boolean;
  canRemove: boolean;
  /** Keep the numbers fresh while people can still join. */
  live: boolean;
  details: { label: string; value: string }[];
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Everything the host page says for one event, by status:
 * Saved -> "Open queue"; Queued -> "Start event"; Live -> "Serve next" and remove; Finished -> read only.
 */
export function hostPageView(event: HostEvent, nowMs: number): HostPageView {
  const when = (iso: string) => `${formatDayLabel(iso, nowMs)}, ${formatClock(iso)}`;
  const people = event.queue.reduce((sum, entry) => sum + entry.partySize, 0);
  const waiting = event.queue.length;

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

  const queueStats = [
    { label: "Waiting", value: plural(waiting, "group") },
    { label: "People", value: String(people) },
    { label: "Est. wait", value: event.minPerPerson ? `~${formatMinutes(waiting * event.minPerPerson)}` : "–" },
    { label: "Code", value: event.code },
  ];

  const base = { nowServing: null, stats: [], showQueue: false, canRemove: false, live: false, details };

  switch (event.status) {
    case "scheduled":
      return {
        ...base,
        headline: "Queue not open yet",
        body: event.queueOpensAt
          ? `Planned for ${when(event.queueOpensAt)}. Visitors can join once you open it.`
          : "Visitors can join once you open it.",
        action: { kind: "openQueue", label: "Open queue" },
        stats: [{ label: "Code", value: event.code }],
      };
    case "open":
      return {
        ...base,
        headline: "Queue is open",
        body:
          waiting === 0
            ? "Nobody has joined yet. Start the event when you are ready to serve."
            : `${plural(waiting, "group")} waiting. Start the event to serve them one by one.`,
        action: { kind: "start", label: "Start event" },
        stats: queueStats,
        showQueue: true,
        live: true,
      };
    case "live":
    case "paused":
      return {
        ...base,
        headline: waiting === 0 ? "Nobody waiting" : "Now serving",
        body: waiting === 0 ? "New people appear here as they join." : `${plural(waiting - 1, "group")} behind them.`,
        action: event.status === "live" && waiting > 0 ? { kind: "serveNext", label: "Serve next" } : null,
        nowServing: event.queue[0] ?? null,
        stats: queueStats,
        showQueue: true,
        canRemove: event.status === "live",
        live: true,
      };
    case "closed":
      return { ...base, headline: "Event finished", body: "This queue is closed.", action: null };
    case "draft":
      return { ...base, headline: "Draft", body: "Finish the form to create this event.", action: null };
  }
}
