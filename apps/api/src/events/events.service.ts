import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import type {
  BookingStatusJob,
  CreateEventRequest, EventSummary, HostEvent, HostQueueEntry, HostServing, UpdateEventRequest } from '@equeue/contracts';
import { and, asc, type DbHandle, eq, type Event, events, inArray, type NewEvent, users } from '@equeue/db';
import {
  type EventHostAction,
  EVENT_STATUSES,
  etaMinutes,
  generateEventCode,
  initialEventStatus,
  nextEventStatus,
} from '@equeue/domain';
import { apiError } from '../common/api-error.js';
import { DB_HANDLE } from '../database/database.module.js';
import { JobsService } from '../jobs/jobs.service.js';
import { type QueueSize, QueueService } from '../queue/queue.service.js';
import { EventCacheService } from './event-cache.service.js';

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

/** Statuses an action applies to, for a conditional UPDATE (`nextEventStatus` in @equeue/domain has the rules). */
function sourcesOf(action: EventHostAction) {
  return EVENT_STATUSES.filter((status) => nextEventStatus(status, action) !== null);
}

/**
 * Events a host creates and manages (F2). Postgres is the record; the people waiting come from the Redis queue (F3).
 * Start and Next (F4); pause, resume, close and no-show come with the console (F5).
 */
@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    @Inject(QueueService) private readonly queue: QueueService,
    @Inject(EventCacheService) private readonly eventCache: EventCacheService,
    @Inject(JobsService) private readonly jobs: JobsService,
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
    const sizes = await this.queue.queueSizes(rows.map((row) => row.id));
    return rows.map((row, i) => toSummary(row, sizes[i]));
  }

  /**
   * `POST /events/:id/start`: the host starts serving (open → live). The status check is part of the UPDATE, so two
   * presses cannot both start it. Redis gets the status right after: from then on "Next" works and waits run.
   */
  async start(hostId: string, eventId: string): Promise<HostEvent> {
    const action: EventHostAction = 'start';
    const [row] = await this.handle.db
      .update(events)
      .set({ status: 'live' })
      .where(and(eq(events.id, eventId), eq(events.hostId, hostId), inArray(events.status, sourcesOf(action))))
      .returning();
    if (!row) {
      await this.findOwned(hostId, eventId);
      throw apiError(HttpStatus.CONFLICT, 'INVALID_TRANSITION', 'Only a queued event can be started.');
    }
    await this.queue.setStatus(row.id, row.status, row.minPerPerson);
    await this.eventCache.forget(row.code);
    await this.queue.publish(row.id);
    return this.withQueue(row);
  }

  /**
   * `POST /events/:id/next`: the party being served is done, and the first in line is called. One Redis script does
   * both (see QueueService.next); Postgres follows through `booking-status` jobs, like the join.
   */
  async next(hostId: string, eventId: string): Promise<HostEvent> {
    const row = await this.findOwned(hostId, eventId);
    // Redis may not know the event yet (it lost its data, or nobody joined since the API started).
    await this.queue.ensureStatus(row.id, row.status, row.minPerPerson);
    const now = Date.now();
    const outcome = await this.queue.next(row.id, now);
    if (!outcome.ok) {
      throw outcome.code === 'QUEUE_EMPTY'
        ? apiError(HttpStatus.CONFLICT, 'QUEUE_EMPTY', 'Nobody is waiting.')
        : apiError(HttpStatus.CONFLICT, 'INVALID_TRANSITION', 'Next works only while the event is live.');
    }
    const at = new Date(now).toISOString();
    const { served, calledBookingId, previousNextAt } = outcome;
    if (served) {
      // The served party was called by the previous Next: that gap is how long serving them took.
      if (previousNextAt !== null) await this.queue.recordServe(row.id, (now - previousNextAt) / 60_000, served.partySize);
      await this.queue.markBooking(served.bookingId, 'served');
    }
    if (calledBookingId) await this.queue.markBooking(calledBookingId, 'called');
    await this.queue.publish(row.id);
    if (served) await this.sendStatus({ bookingId: served.bookingId, status: 'served', at });
    if (calledBookingId) await this.sendStatus({ bookingId: calledBookingId, status: 'called', at });
    return this.withQueue(row);
  }

  /** Redis has already decided, so a job that is not sent only leaves Postgres behind: log it, do not fail the Next. */
  private async sendStatus(job: BookingStatusJob): Promise<void> {
    try {
      await this.jobs.bookingStatus(job);
    } catch (error) {
      this.logger.error(`booking-status not sent for booking ${job.bookingId}: ${(error as Error).message}`);
    }
  }

  /** `GET /me/events/:id`: one of this host's events with everything the console shows. */
  async getForHost(hostId: string, eventId: string): Promise<HostEvent> {
    return this.withQueue(await this.findOwned(hostId, eventId));
  }

  /** The event with its line from Redis: the first parties with names, and the party being served. */
  private async withQueue(row: Event): Promise<HostEvent> {
    const [[size], state] = await Promise.all([
      this.queue.queueSizes([row.id]),
      this.queue.liveState(row.id, { first: HOST_QUEUE_LIMIT }),
    ]);
    const { serving, waiting } = state;
    const bookingIds = [...waiting.map((party) => party.bookingId), ...(serving ? [serving.bookingId] : [])];
    const [names, joinedAt] = await Promise.all([
      this.namesOf([...waiting.map((party) => party.userId), ...(serving ? [serving.userId] : [])]),
      this.queue.joinedAt(bookingIds),
    ]);
    const queue: HostQueueEntry[] = waiting.map((party, i) => ({
      bookingId: party.bookingId,
      position: i + 1,
      name: names.get(party.userId) ?? 'Guest',
      partySize: party.partySize,
      joinedAt: joinedAt[i] ?? '',
    }));
    const nowServing: HostServing | null = serving && {
      bookingId: serving.bookingId,
      name: names.get(serving.userId) ?? 'Guest',
      partySize: serving.partySize,
      joinedAt: joinedAt[waiting.length] ?? '',
      calledAt: serving.calledAt,
    };
    return toHostEvent(row, size, queue, nowServing);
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

/**
 * Minutes a person joining now would wait: everyone in line at the current pace (or the host's own figure until a serve
 * has been timed). Counts parties, not people: the line's party sizes are not read for every list. 0 when unknown.
 */
export function estWaitMinutes(size: QueueSize, hostMinPerPerson: number | null): number {
  return etaMinutes(size.inQueue, size.minPerPerson ?? hostMinPerPerson) ?? 0;
}

const NO_QUEUE: QueueSize = { inQueue: 0, minPerPerson: null, status: null };

export function toSummary(row: Event, size: QueueSize = NO_QUEUE): EventSummary {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    venue: row.place,
    startsAt: row.startsAt.toISOString(),
    status: row.status,
    inQueue: size.inQueue,
    estWaitMinutes: estWaitMinutes(size, row.minPerPerson),
    maxGroupSize: row.maxPartySize,
    ...(row.queueOpensAt && { queueOpensAt: row.queueOpensAt.toISOString() }),
  };
}

export function toHostEvent(
  row: Event,
  size: QueueSize = NO_QUEUE,
  queue: HostQueueEntry[] = [],
  nowServing: HostServing | null = null,
): HostEvent {
  return {
    ...toSummary(row, size),
    ...(row.lat !== null && row.lng !== null && { lat: row.lat, lng: row.lng }),
    ...(row.details.description && { description: row.details.description }),
    ...(row.minPerPerson !== null && { minPerPerson: row.minPerPerson }),
    queue,
    ...(row.status === 'live' && { nowServing }),
  };
}
