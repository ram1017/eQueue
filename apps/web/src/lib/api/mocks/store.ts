import type { HostEvent, HostQueueEntry } from "@equeue/contracts";
import { nextEventStatus, type EventHostAction } from "@equeue/domain";
import { buildMockData } from "./data";

/**
 * The host's events while the API is mocked: seeded from the fixtures on first use, then changed by
 * open queue / start / serve / remove, and by visitors joining. Lives in the dev server's memory: it survives page
 * loads, not a restart. Create and edit are real since F2; TODO(F3, F5): the queue and host console endpoints.
 */
let hosted: HostEvent[] | null = null;
/** How a party left a hosted queue, so the visitor's booking can say so. */
const outcomes = new Map<string, "served" | "no_show">();

const MINUTE = 60_000;
const NAMES = ["Rahul", "Meera", "Sam", "Dev", "Priya", "Arjun", "Fatima", "Kiran", "Neha", "Joseph", "Asha", "Vikram"];

/** A believable queue of `size` parties that joined over the last while, first in line first. */
export function fakeQueue(eventId: string, size: number, nowMs: number): HostQueueEntry[] {
  return Array.from({ length: size }, (_, i) => ({
    bookingId: `${eventId.slice(0, 24)}${String(500_000 + i).padStart(12, "0")}`,
    position: i + 1,
    name: `${NAMES[i % NAMES.length]}${i >= NAMES.length ? ` ${Math.floor(i / NAMES.length) + 1}` : ""}`,
    partySize: (i % 3) + 1,
    joinedAt: new Date(nowMs - (size - i) * 2 * MINUTE).toISOString(),
  }));
}

function seed(nowMs: number): HostEvent[] {
  return buildMockData(nowMs).hostedEvents.map((event) => ({
    ...event,
    minPerPerson: event.estWaitMinutes > 0 && event.inQueue > 0 ? Math.max(1, Math.round(event.estWaitMinutes / event.inQueue)) : undefined,
    description: event.status === "draft" ? undefined : "Please arrive 10 minutes before your turn.",
    queue: event.status === "open" || event.status === "live" ? fakeQueue(event.id, event.inQueue, nowMs) : [],
    served: 0,
    noShows: 0,
    paceMinutes: null,
  }));
}

function store(nowMs: number): HostEvent[] {
  hosted ??= seed(nowMs);
  return hosted;
}

/** Tests start from the fixtures again. */
export function resetMockStore(): void {
  hosted = null;
  outcomes.clear();
}

/** `served` or `no_show` once the host served or removed this booking; `undefined` otherwise. */
export function mockQueueOutcome(bookingId: string): "served" | "no_show" | undefined {
  return outcomes.get(bookingId);
}

/** A visitor joined: they go to the back of the line. */
export function addToMockQueue(nowMs: number, eventId: string, entry: Omit<HostQueueEntry, "position">): HostEvent | null {
  const event = mockHostedEvent(nowMs, eventId);
  if (!event) return null;
  return replace(nowMs, withQueue(event, [...event.queue, { ...entry, position: event.queue.length + 1 }]));
}

/** A visitor left on their own. */
export function dropFromMockQueue(nowMs: number, eventId: string, bookingId: string): void {
  const event = mockHostedEvent(nowMs, eventId);
  if (event) replace(nowMs, withQueue(event, event.queue.filter((entry) => entry.bookingId !== bookingId)));
}

/** In-queue count and wait follow the queue, so every action keeps them honest. */
function withQueue(event: HostEvent, queue: HostQueueEntry[]): HostEvent {
  const renumbered = queue.map((entry, i) => ({ ...entry, position: i + 1 }));
  return {
    ...event,
    queue: renumbered,
    inQueue: renumbered.length,
    estWaitMinutes: event.minPerPerson ? renumbered.length * event.minPerPerson : 0,
  };
}

function replace(nowMs: number, next: HostEvent): HostEvent {
  const events = store(nowMs);
  events[events.findIndex((event) => event.id === next.id)] = next;
  return next;
}

export function mockHostedEvents(nowMs: number): readonly HostEvent[] {
  return store(nowMs);
}

export function mockHostedEvent(nowMs: number, eventId: string): HostEvent | null {
  return store(nowMs).find((event) => event.id === eventId) ?? null;
}

/** "Open queue" / "Start event". `null` when that step does not apply now. */
export function advanceMockEvent(nowMs: number, eventId: string, action: EventHostAction): HostEvent | null {
  const event = mockHostedEvent(nowMs, eventId);
  const status = event && nextEventStatus(event.status, action);
  if (!event || !status) return null;
  return replace(nowMs, { ...event, status, queueOpensAt: action === "openQueue" ? undefined : event.queueOpensAt });
}

/** Serve the first party (live events only). */
export function serveNextMock(nowMs: number, eventId: string): HostEvent | null {
  const event = mockHostedEvent(nowMs, eventId);
  if (!event || event.status !== "live" || event.queue.length === 0) return null;
  outcomes.set(event.queue[0].bookingId, "served");
  return replace(nowMs, withQueue(event, event.queue.slice(1)));
}

/** Take one party out of the queue (live events only). */
export function removeFromMockQueue(nowMs: number, eventId: string, bookingId: string): HostEvent | null {
  const event = mockHostedEvent(nowMs, eventId);
  if (!event || event.status !== "live" || !event.queue.some((entry) => entry.bookingId === bookingId)) return null;
  outcomes.set(bookingId, "no_show");
  return replace(nowMs, withQueue(event, event.queue.filter((entry) => entry.bookingId !== bookingId)));
}
