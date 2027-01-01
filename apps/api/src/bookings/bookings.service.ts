import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { BookingEvent, BookingSummary, BookingTab } from '@equeue/contracts';
import { and, asc, type Booking, bookings, type DbHandle, desc, eq, type Event, events, inArray, max } from '@equeue/db';
import {
  BOOKING_STATUSES,
  type BookingLifecycleStatus,
  type EventLifecycleStatus,
  isActiveBooking,
  isEventCode,
  JOIN_LIMITS,
  normalizeEventCode,
  uuidv7,
} from '@equeue/domain';
import { apiError } from '../common/api-error.js';
import { DB_HANDLE } from '../database/database.module.js';
import { EventCacheService, type PublicEvent } from '../events/event-cache.service.js';
import { JobsService } from '../jobs/jobs.service.js';
import { liveNumbers } from '../queue/live-numbers.js';
import { type LiveBooking, type LiveState, QueueService } from '../queue/queue.service.js';
import { RateLimitService } from '../redis/rate-limit.service.js';

/** The past tab shows the most recent finished bookings. Paging comes with F6. */
export const PAST_BOOKINGS_LIMIT = 50;

const ACTIVE_STATUSES = BOOKING_STATUSES.filter(isActiveBooking);
const FINISHED_STATUSES = BOOKING_STATUSES.filter((status) => !isActiveBooking(status));

/**
 * Joining a queue and reading your bookings (F3), with live numbers (F4). The join answers from Redis alone; the worker writes the Postgres row
 * a moment later, from the `persist-booking` job sent after the join script succeeds.
 */
@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    @Inject(EventCacheService) private readonly eventCache: EventCacheService,
    @Inject(QueueService) private readonly queue: QueueService,
    @Inject(JobsService) private readonly jobs: JobsService,
    @Inject(RateLimitService) private readonly limits: RateLimitService,
  ) {}

  /** `POST /events/by-code/:code/bookings`. */
  async join(userId: string, rawCode: string, partySize: number, ip: string): Promise<BookingSummary> {
    await this.limits.hit(`join:user:${userId}`, JOIN_LIMITS.perUser);
    await this.limits.hit(`join:ip:${ip}`, JOIN_LIMITS.perIp);

    const code = normalizeEventCode(rawCode);
    const event = isEventCode(code) ? await this.eventCache.byCode(code) : null;
    if (!event) throw apiError(HttpStatus.NOT_FOUND, 'EVENT_NOT_FOUND', 'No event has this code.');

    if (await this.queue.ensureStatus(event.id, event.status, event.minPerPerson)) {
      // Redis had nothing for this event (new, or its data was lost): new joins go behind everyone already saved.
      await this.queue.raiseSeq(event.id, await this.savedMaxSeq(event.id));
    }
    const now = Date.now();
    const bookingId = uuidv7(now, randomBytes(10));
    const joinedAt = new Date(now).toISOString();
    const outcome = await this.queue.join({ eventId: event.id, userId, bookingId, partySize, maxPartySize: event.maxPartySize });
    if (!outcome.ok) throw joinRefusal(outcome, event);

    const record: BookingRecord = {
      id: bookingId,
      eventId: event.id,
      userId,
      status: 'waiting',
      partySize,
      joinedAt,
      aheadAtJoin: outcome.ahead,
    };
    await this.queue.saveLiveBooking(bookingId, { ...record, seq: outcome.seq, aheadAtJoin: outcome.ahead, peopleBefore: outcome.peopleBefore });
    // The host's console shows the new party (trackers already in line do not move: a join goes to the back).
    await this.queue.publish(event.id);
    try {
      await this.jobs.persistBooking({ bookingId, eventId: event.id, userId, partySize, seq: outcome.seq, joinedAt });
    } catch (error) {
      // The person is in the line (Redis decides). Without the job the Postgres row is missing until the reconcile job
      // (hardening) finds it; log loudly rather than refuse a place they already have.
      this.logger.error(`persist-booking not sent for booking ${bookingId}: ${(error as Error).message}`);
    }
    return this.summarize(record, event);
  }

  /**
   * `POST /bookings/:id/leave`. Redis decides (one script), then the record, one live message and a `booking-status`
   * job for Postgres. Someone else's booking answers 404 like a missing one.
   */
  async leave(userId: string, bookingId: string): Promise<BookingSummary> {
    const { record, event } = await this.find(userId, bookingId);
    const notActive = () => apiError(HttpStatus.CONFLICT, 'BOOKING_NOT_ACTIVE', 'This booking has already ended.');
    if (!isActiveBooking(record.status)) throw notActive();
    if ((await this.queue.leave(event.id, userId, bookingId)) !== 'OK') throw notActive();

    await this.queue.markBookings([bookingId], 'left');
    await this.queue.publish(event.id);
    try {
      await this.jobs.bookingStatus({ bookingId, status: 'left', at: new Date().toISOString() });
    } catch (error) {
      // Redis already let them go; the row stays `waiting` until the reconcile job (hardening). Log, do not refuse.
      this.logger.error(`booking-status not sent for booking ${bookingId}: ${(error as Error).message}`);
    }
    return this.summarize({ ...record, status: 'left' }, event);
  }

  /** `GET /bookings/:id`. Someone else's booking answers like a missing one. */
  async getOne(userId: string, bookingId: string): Promise<BookingSummary> {
    const { record, event } = await this.find(userId, bookingId);
    return this.summarize(record, event);
  }

  /**
   * One of this person's bookings and its event, or 404. Redis first, so it works before the worker has written the
   * row, and its status is ahead of Postgres (the worker saves status changes a moment later). A booking Redis no
   * longer has (finished over a day ago, or Redis lost it) comes from Postgres.
   */
  async find(userId: string, bookingId: string): Promise<{ record: BookingRecord; event: Event }> {
    const live = await this.queue.liveBooking(bookingId);
    if (live && live.userId === userId) {
      const [event] = await this.handle.db.select().from(events).where(eq(events.id, live.eventId)).limit(1);
      if (event) return { record: { id: bookingId, ...live }, event };
    }
    const [row] = await this.handle.db
      .select()
      .from(bookings)
      .innerJoin(events, eq(bookings.eventId, events.id))
      .where(and(eq(bookings.id, bookingId), eq(bookings.userId, userId)))
      .limit(1);
    if (!row) throw apiError(HttpStatus.NOT_FOUND, 'BOOKING_NOT_FOUND', 'No such booking.');
    return { record: recordOf(row.bookings, null), event: row.events };
  }

  /**
   * `GET /me/bookings?tab=`. From Postgres: a booking made a moment ago appears once the worker has saved it
   * (usually well under a second). Upcoming: soonest joined first; past: latest first. A booking Redis already knows
   * has finished (the worker has not saved it yet) is left out of upcoming.
   */
  async listMine(userId: string, tab: BookingTab): Promise<BookingSummary[]> {
    const upcoming = tab === 'upcoming';
    const rows = await this.handle.db
      .select()
      .from(bookings)
      .innerJoin(events, eq(bookings.eventId, events.id))
      .where(and(eq(bookings.userId, userId), inArray(bookings.status, upcoming ? ACTIVE_STATUSES : FINISHED_STATUSES)))
      .orderBy(upcoming ? asc(bookings.joinedAt) : desc(bookings.joinedAt))
      .limit(upcoming ? 1000 : PAST_BOOKINGS_LIMIT);
    if (!upcoming) return rows.map((row) => toBookingSummary(recordOf(row.bookings, null), row.events, null, Date.now()));
    const summaries = await Promise.all(
      rows.map(async (row) => this.summarize(recordOf(row.bookings, await this.queue.liveBooking(row.bookings.id)), row.events)),
    );
    return summaries.filter((summary) => isActiveBooking(summary.status));
  }

  /** The booking as the contract, with its live numbers while it is active. */
  /** The highest place in line Postgres has saved for the event (0 when none). */
  private async savedMaxSeq(eventId: string): Promise<number> {
    const [row] = await this.handle.db.select({ seq: max(bookings.seq) }).from(bookings).where(eq(bookings.eventId, eventId));
    return row?.seq ?? 0;
  }

  async summarize(record: BookingRecord, event: Event | PublicEvent): Promise<BookingSummary> {
    const state = isActiveBooking(record.status)
      ? await this.queue.positions(record.eventId, [{ userId: record.userId, bookingId: record.id }])
      : null;
    return toBookingSummary(record, event, state, Date.now());
  }
}

/** A booking as both Redis and Postgres can give it. */
export interface BookingRecord {
  id: string;
  eventId: string;
  userId: string;
  status: BookingLifecycleStatus;
  partySize: number;
  joinedAt: string;
  /** Only Redis keeps it; `null` when it is gone. */
  aheadAtJoin: number | null;
}

/** A Postgres row, with the newer status and `aheadAtJoin` from Redis when it still has the booking. */
function recordOf(booking: Booking, live: LiveBooking | null): BookingRecord {
  return {
    id: booking.id,
    eventId: booking.eventId,
    userId: booking.userId,
    status: live?.status ?? booking.status,
    partySize: booking.partySize,
    joinedAt: booking.joinedAt.toISOString(),
    aheadAtJoin: live?.aheadAtJoin ?? null,
  };
}

function joinRefusal(outcome: { code: string; bookingId?: string }, event: PublicEvent) {
  switch (outcome.code) {
    case 'ALREADY_IN_QUEUE':
      return apiError(HttpStatus.CONFLICT, 'ALREADY_IN_QUEUE', 'You are already in this queue.', {
        bookingId: outcome.bookingId,
      });
    case 'PARTY_TOO_LARGE':
      return apiError(HttpStatus.UNPROCESSABLE_ENTITY, 'PARTY_TOO_LARGE', `Groups of up to ${event.maxPartySize} can book together.`);
    default:
      return apiError(HttpStatus.CONFLICT, 'EVENT_NOT_OPEN', 'This queue is not open.');
  }
}

function bookingEventOf(event: PublicEvent | Event, liveStatus: EventLifecycleStatus | null): BookingEvent {
  // Redis has a status change first; the event never goes back to draft.
  const status = liveStatus && liveStatus !== 'draft' ? liveStatus : event.status;
  return {
    id: event.id,
    code: event.code,
    name: event.name,
    venue: event.place,
    startsAt: typeof event.startsAt === 'string' ? event.startsAt : event.startsAt.toISOString(),
    status,
    maxGroupSize: event.maxPartySize,
  };
}

/** A booking as the contract. `state` is its event's line (null for a finished booking): it gives the live numbers. */
export function toBookingSummary(
  record: BookingRecord,
  event: PublicEvent | Event,
  state: LiveState | null,
  nowMs: number,
): BookingSummary {
  const numbers = state
    ? liveNumbers(state, record.id, record.status, nowMs)
    : { status: record.status, ahead: null, etaMinutes: null, arriveBy: null };
  return {
    id: record.id,
    status: numbers.status,
    partySize: record.partySize,
    joinedAt: record.joinedAt,
    event: bookingEventOf(event, state?.eventStatus ?? null),
    ahead: numbers.ahead,
    etaMinutes: numbers.etaMinutes,
    aheadAtJoin: isActiveBooking(numbers.status) ? record.aheadAtJoin : null,
    arriveBy: numbers.arriveBy,
  };
}
