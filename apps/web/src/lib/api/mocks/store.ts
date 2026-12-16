import type { CreateEventRequest, EventSummary } from "@equeue/contracts";
import { generateEventCode } from "@equeue/domain";

/**
 * Events created while the API is mocked. Lives in the dev server's memory: it survives page loads,
 * not a server restart. TODO(F2): `POST /events` stores them in Postgres.
 */
const created: EventSummary[] = [];

/** What `POST /events` will do: give the event a code and a status, and keep it. */
export function createMockEvent(
  request: CreateEventRequest,
  { id = crypto.randomUUID(), random = Math.random }: { id?: string; random?: () => number } = {},
): EventSummary {
  const taken = new Set(created.map((event) => event.code));
  let code = generateEventCode(random);
  while (taken.has(code)) code = generateEventCode(random);

  const event: EventSummary = {
    id,
    code,
    name: request.name,
    venue: request.place,
    startsAt: request.startsAt,
    status: request.intent === "draft" ? "draft" : "scheduled",
    inQueue: 0,
    estWaitMinutes: 0,
    maxGroupSize: request.maxPartySize,
  };
  created.unshift(event);
  return event;
}

/** Events created in this session, newest first. */
export function createdMockEvents(): readonly EventSummary[] {
  return created;
}
