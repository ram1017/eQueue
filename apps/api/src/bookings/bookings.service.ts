import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { BookingEvent, BookingSummary, BookingTab } from '@equeue/contracts';
import { and, asc, type Booking, bookings, type DbHandle, desc, eq, type Event, events, inArray } from '@equeue/db';
import { BOOKING_STATUSES, isActiveBooking, isEventCode, JOIN_LIMITS, normalizeEventCode, uuidv7 } from '@equeue/domain';
import { apiError } from '../common/api-error.js';
import { DB_HANDLE } from '../database/database.module.js';
import { EventCacheService, type PublicEvent } from '../events/event-cache.service.js';
import { JobsService } from '../jobs/jobs.service.js';
import { QueueService } from '../queue/queue.service.js';
import { RateLimitService } from '../redis/rate-limit.service.js';

/** The past tab shows the most recent finished bookings. Paging comes with F6. */
export const PAST_BOOKINGS_LIMIT = 50;

const ACTIVE_STATUSES = BOOKING_STATUSES.filter(isActiveBooking);
const FINISHED_STATUSES = BOOKING_STATUSES.filter((status) => !isActiveBooking(status));

/**
 * Joining a queue and reading your bookings (F3). The join answers from Redis alone; the worker writes the Postgres row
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

    await this.queue.ensureStatus(event.id, event.status);
    const now = Date.now();
    const bookingId = uuidv7(now, randomBytes(10));
    const joinedAt = new Date(now).toISOString();
    const outcome = await this.queue.join({ eventId: event.id, userId, bookingId, partySize, maxPartySize: event.maxPartySize });
    if (!outcome.ok) throw joinRefusal(outcome, event);

    await this.queue.saveLiveBooking(bookingId, {
      eventId: event.id,
      userId,
      partySize,
      seq: outcome.seq,
      joinedAt,
      aheadAtJoin: outcome.ahead,
    });
    try {
      await this.jobs.persistBooking({ bookingId, eventId: event.id, userId, partySize, seq: outcome.seq, joinedAt });
    } catch (error) {
      // The person is in the line (Redis decides). Without the job the Postgres row is missing until the reconcile job
      // (hardening) finds it; log loudly rather than refuse a place they already have.
      this.logger.error(`persist-booking not sent for booking ${bookingId}: ${(error as Error).message}`);
    }

    return {
      id: bookingId,
      status: 'waiting',
      partySize,
      joinedAt,
      event: bookingEventOf(event),
      ahead: outcome.ahead,
      etaMinutes: null,
      aheadAtJoin: outcome.ahead,
      arriveBy: null,
    };
  }

  /**
   * `GET /bookings/:id`. An active booking is read from Redis, so it works before the worker has written the row;
   * a finished one (or one Redis lost) comes from Postgres. Someone else's booking answers like a missing one.
   */
  async getOne(userId: string, bookingId: string): Promise<BookingSummary> {
    const live = await this.queue.liveBooking(bookingId);
    if (live && live.userId === userId) {
      const [event] = await this.handle.db.select().from(events).where(eq(events.id, live.eventId)).limit(1);
      if (event) {
        return {
          id: bookingId,
          // TODO(F5): 'called' when the host calls this person.
          status: 'waiting',
          partySize: live.partySize,
          joinedAt: live.joinedAt,
          event: bookingEventOf(event),
          ahead: await this.queue.ahead(live.eventId, userId),
          etaMinutes: null,
          aheadAtJoin: live.aheadAtJoin,
          arriveBy: null,
        };
      }
    }
    const [row] = await this.handle.db
      .select()
      .from(bookings)
      .innerJoin(events, eq(bookings.eventId, events.id))
      .where(and(eq(bookings.id, bookingId), eq(bookings.userId, userId)))
      .limit(1);
    if (!row) throw apiError(HttpStatus.NOT_FOUND, 'BOOKING_NOT_FOUND', 'No such booking.');
    const [liveNumbers] = await this.queue.aheadMany(isActiveBooking(row.bookings.status) ? [refOf(row.bookings)] : []);
    return toBookingSummary(row.bookings, row.events, liveNumbers);
  }

  /**
   * `GET /me/bookings?tab=`. From Postgres: a booking made a moment ago appears once the worker has saved it
   * (usually well under a second). Upcoming: soonest joined first; past: latest first.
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
    const live = await this.queue.aheadMany(upcoming ? rows.map((row) => refOf(row.bookings)) : []);
    return rows.map((row, i) => toBookingSummary(row.bookings, row.events, live[i]));
  }
}

function refOf(booking: Booking) {
  return { bookingId: booking.id, eventId: booking.eventId, userId: booking.userId };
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

function bookingEventOf(event: PublicEvent | Event): BookingEvent {
  return {
    id: event.id,
    code: event.code,
    name: event.name,
    venue: event.place,
    startsAt: typeof event.startsAt === 'string' ? event.startsAt : event.startsAt.toISOString(),
    status: event.status,
  };
}

/** A Postgres booking as the contract. Live numbers only while active; finished bookings have none. */
export function toBookingSummary(
  booking: Booking,
  event: Event,
  live: { ahead: number | null; aheadAtJoin: number | null } = { ahead: null, aheadAtJoin: null },
): BookingSummary {
  const active = isActiveBooking(booking.status);
  return {
    id: booking.id,
    status: booking.status,
    partySize: booking.partySize,
    joinedAt: booking.joinedAt.toISOString(),
    event: bookingEventOf(event),
    ahead: active ? live.ahead : null,
    etaMinutes: null,
    aheadAtJoin: active ? live.aheadAtJoin : null,
    arriveBy: null,
  };
}
