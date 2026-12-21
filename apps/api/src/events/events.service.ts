import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import type { CreateEventRequest, EventSummary, HostEvent, HostQueueEntry, UpdateEventRequest } from '@equeue/contracts';
import { and, asc, type DbHandle, eq, type Event, events, inArray, type NewEvent, users } from '@equeue/db';
import { generateEventCode, initialEventStatus } from '@equeue/domain';
import { apiError } from '../common/api-error.js';
import { DB_HANDLE } from '../database/database.module.js';
import { QueueService } from '../queue/queue.service.js';

/** The host's view shows the first parties only; `inQueue` has the full count. Paging comes with the console (F5). */
export const HOST_QUEUE_LIMIT = 100;

/** Codes are 6 characters from 32 symbols (about a billion), so a clash is rare; a few retries are plenty. */
export const CODE_ATTEMPTS = 5;

/** Postgres "unique_violation". */
const UNIQUE_VIOLATION = '23505';

/** Uniform in [0, 1) from the operating system's secure random source, for `generateEventCode`. */
function secureRandom(): number {
  return randomInt(0, 2 ** 32) / 2 ** 32;
}

/**
 * Events a host creates and manages (F2). Postgres is the record; the people waiting come from the Redis queue (F3).
 * `estWaitMinutes` stays 0 until ETA (F4).
 */
@Injectable()
export class EventsService {
  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    @Inject(QueueService) private readonly queue: QueueService,
  ) {}

  /** `POST /events`: a draft, a saved event (queue opens later) or an open queue, with a fresh unique code. */
  async create(hostId: string, request: CreateEventRequest, random: () => number = secureRandom): Promise<EventSummary> {
    assertStartsInFuture(request.startsAt);
    const values = { hostId, ...columnsFrom(request) };
    for (let attempt = 1; ; attempt++) {
      try {
        const [row] = await this.handle.db
          .insert(events)
          .values({ ...values, code: generateEventCode(random) })
          .returning();
        if (!row) throw new Error('Insert returned no row');
        return toSummary(row);
      } catch (error) {
        // Another event already has this code: draw a new one. Any other failure is a real error.
        if (!isCodeClash(error) || attempt >= CODE_ATTEMPTS) throw error;
      }
    }
  }

  /**
   * `PUT /events/:id`: finish or change a draft. The status check is part of the UPDATE, so a draft published in a
   * parallel request cannot be edited after the fact.
   */
  async updateDraft(hostId: string, eventId: string, request: UpdateEventRequest): Promise<HostEvent> {
    assertStartsInFuture(request.startsAt);
    const [row] = await this.handle.db
      .update(events)
      .set(columnsFrom(request))
      .where(and(eq(events.id, eventId), eq(events.hostId, hostId), eq(events.status, 'draft')))
      .returning();
    if (row) return toHostEvent(row);
    // Nothing updated: tell "not yours or missing" (404) apart from "no longer a draft" (409).
    await this.findOwned(hostId, eventId);
    throw apiError(HttpStatus.CONFLICT, 'NOT_A_DRAFT', 'Only drafts can be edited.');
  }

  /** `GET /me/events`: every event this host made, drafts included, soonest first. */
  async listForHost(hostId: string): Promise<EventSummary[]> {
    const rows = await this.handle.db.select().from(events).where(eq(events.hostId, hostId)).orderBy(asc(events.startsAt));
    const counts = await this.queue.waitingCounts(rows.map((row) => row.id));
    return rows.map((row, i) => toSummary(row, counts[i]));
  }

  /** `GET /me/events/:id`: one of this host's events with everything the console shows. */
  async getForHost(hostId: string, eventId: string): Promise<HostEvent> {
    const row = await this.findOwned(hostId, eventId);
    const [[inQueue], parties] = await Promise.all([
      this.queue.waitingCounts([row.id]),
      this.queue.waitingParties(row.id, HOST_QUEUE_LIMIT),
    ]);
    const names = await this.namesOf(parties.map((party) => party.userId));
    const queue: HostQueueEntry[] = parties.map((party, i) => ({
      bookingId: party.bookingId,
      position: i + 1,
      name: names.get(party.userId) ?? 'Guest',
      partySize: party.partySize,
      joinedAt: party.joinedAt,
    }));
    return toHostEvent(row, inQueue, queue);
  }

  /** Display names for the queue. People who have not set a name yet show as "Guest". */
  private async namesOf(userIds: string[]): Promise<Map<string, string>> {
    if (!userIds.length) return new Map();
    const rows = await this.handle.db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, userIds));
    return new Map(rows.flatMap((row) => (row.name ? [[row.id, row.name] as const] : [])));
  }

  /** Someone else's event answers exactly like a missing one, so ids cannot be probed. */
  private async findOwned(hostId: string, eventId: string): Promise<Event> {
    const [row] = await this.handle.db
      .select()
      .from(events)
      .where(and(eq(events.id, eventId), eq(events.hostId, hostId)))
      .limit(1);
    if (!row) throw apiError(HttpStatus.NOT_FOUND, 'EVENT_NOT_FOUND', 'No such event.');
    return row;
  }
}

/** The request as table columns. Optional fields that are left out are stored as NULL (so an edit can clear them). */
function columnsFrom(request: CreateEventRequest): Omit<NewEvent, 'hostId' | 'code'> {
  return {
    name: request.name,
    place: request.place,
    lat: request.lat ?? null,
    lng: request.lng ?? null,
    startsAt: new Date(request.startsAt),
    queueOpensAt: request.queueOpens === 'scheduled' && request.queueOpensAt ? new Date(request.queueOpensAt) : null,
    status: initialEventStatus(request),
    minPerPerson: request.minPerPerson ?? null,
    maxPartySize: request.maxPartySize,
    details: request.description ? { description: request.description } : {},
  };
}

/** Checked against the API's clock: the browser's clock can be wrong. */
function assertStartsInFuture(startsAt: string): void {
  if (Date.parse(startsAt) <= Date.now()) {
    throw apiError(HttpStatus.BAD_REQUEST, 'STARTS_IN_PAST', 'The start time must be in the future.');
  }
}

/** Drizzle wraps the driver's error in `cause`; check both levels for a clash on the code column. */
function isCodeClash(error: unknown): boolean {
  for (let current = error; current instanceof Error || (typeof current === 'object' && current !== null); ) {
    const { code, constraint } = current as { code?: unknown; constraint?: unknown };
    if (code === UNIQUE_VIOLATION) return constraint === 'events_code_unique';
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

export function toSummary(row: Event, inQueue = 0): EventSummary {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    venue: row.place,
    startsAt: row.startsAt.toISOString(),
    status: row.status,
    inQueue,
    // TODO(F4): the pace from stats:{id}.
    estWaitMinutes: 0,
    maxGroupSize: row.maxPartySize,
    ...(row.queueOpensAt && { queueOpensAt: row.queueOpensAt.toISOString() }),
  };
}

export function toHostEvent(row: Event, inQueue = 0, queue: HostQueueEntry[] = []): HostEvent {
  return {
    ...toSummary(row, inQueue),
    ...(row.lat !== null && row.lng !== null && { lat: row.lat, lng: row.lng }),
    ...(row.details.description && { description: row.details.description }),
    ...(row.minPerPerson !== null && { minPerPerson: row.minPerPerson }),
    queue,
  };
}
