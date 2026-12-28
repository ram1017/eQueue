import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { EventPage, EventSummary } from '@equeue/contracts';
import { and, asc, type DbHandle, eq, eventNotify, events, inArray, type User } from '@equeue/db';
import {
  acceptsJoins,
  acceptsNotify,
  EVENT_LOOKUP_LIMITS,
  EVENT_STATUSES,
  isEventCode,
  normalizeEventCode,
} from '@equeue/domain';
import { apiError } from '../common/api-error.js';
import { DB_HANDLE } from '../database/database.module.js';
import { EventCacheService, type PublicEvent } from '../events/event-cache.service.js';
import { estWaitMinutes, toSummary } from '../events/events.service.js';
import { type QueueSize, QueueService } from '../queue/queue.service.js';
import { RateLimitService } from '../redis/rate-limit.service.js';
import { alertEmailOf } from '../users/users.service.js';

/** Statuses in which "Notify me" still means something: waiting to open, or open and joinable now. */
const NOTIFY_LIST_STATUSES = EVENT_STATUSES.filter((status) => acceptsNotify(status) || acceptsJoins(status));

/** What a visitor sees of an event (F3): the page behind a code, and "Notify me when the queue opens". */
@Injectable()
export class VisitorService {
  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    @Inject(EventCacheService) private readonly eventCache: EventCacheService,
    @Inject(QueueService) private readonly queue: QueueService,
    @Inject(RateLimitService) private readonly limits: RateLimitService,
  ) {}

  /**
   * `GET /events/by-code/:code`. Wrong codes have their own, tighter limit: it is checked before looking, so someone
   * over it learns nothing about which codes exist, and counted only when no event has the code.
   */
  async eventPage(userId: string, rawCode: string, ip: string): Promise<EventPage> {
    await this.limits.hit(`lookup:user:${userId}`, EVENT_LOOKUP_LIMITS.perUser);
    await this.limits.hit(`lookup:ip:${ip}`, EVENT_LOOKUP_LIMITS.perIp);
    await this.limits.assertUnder(`lookup-miss:user:${userId}`, EVENT_LOOKUP_LIMITS.missesPerUser);

    const code = normalizeEventCode(rawCode);
    const event = isEventCode(code) ? await this.eventCache.byCode(code) : null;
    if (!event) {
      await this.limits.hit(`lookup-miss:user:${userId}`, EVENT_LOOKUP_LIMITS.missesPerUser);
      throw apiError(HttpStatus.NOT_FOUND, 'EVENT_NOT_FOUND', 'No event has this code.');
    }

    // Per person, never cached: their own booking and their Notify me setting.
    const [[size], myBookingId, [notifyRow]] = await Promise.all([
      this.queue.queueSizes([event.id]),
      this.queue.activeBookingId(event.id, userId),
      this.handle.db
        .select({ eventId: eventNotify.eventId })
        .from(eventNotify)
        .where(and(eq(eventNotify.userId, userId), eq(eventNotify.eventId, event.id)))
        .limit(1),
    ]);
    return {
      ...summaryOf(event, size),
      ...(event.description && { description: event.description }),
      notify: notifyRow !== undefined,
      myBookingId,
    };
  }

  /**
   * `PUT /events/:id/notify`: only while the event is saved and its queue not open yet, and only with an email to send
   * the alert to (the web asks for one first). Repeating it is harmless.
   */
  async notifyOn(user: User, eventId: string): Promise<boolean> {
    const [event] = await this.handle.db.select({ status: events.status }).from(events).where(eq(events.id, eventId)).limit(1);
    if (!event || event.status === 'draft') throw apiError(HttpStatus.NOT_FOUND, 'EVENT_NOT_FOUND', 'No such event.');
    if (!acceptsNotify(event.status)) {
      throw apiError(HttpStatus.CONFLICT, 'NOTIFY_NOT_ALLOWED', 'You can ask to be notified only before the queue opens.');
    }
    if (!alertEmailOf(user)) {
      throw apiError(HttpStatus.CONFLICT, 'NOTIFY_EMAIL_REQUIRED', 'Add an email to be told when the queue opens.');
    }
    await this.handle.db.insert(eventNotify).values({ userId: user.id, eventId }).onConflictDoNothing();
    return true;
  }

  /** `DELETE /events/:id/notify`. Always works, also when it was never on. */
  async notifyOff(userId: string, eventId: string): Promise<boolean> {
    await this.handle.db.delete(eventNotify).where(and(eq(eventNotify.userId, userId), eq(eventNotify.eventId, eventId)));
    return false;
  }

  /** `GET /me/notify`: events you asked about that are still waiting to open, or open now. Soonest first. */
  async notifyList(userId: string): Promise<EventSummary[]> {
    const rows = await this.handle.db
      .select({ event: events })
      .from(eventNotify)
      .innerJoin(events, eq(eventNotify.eventId, events.id))
      .where(and(eq(eventNotify.userId, userId), inArray(events.status, NOTIFY_LIST_STATUSES)))
      .orderBy(asc(events.startsAt));
    const sizes = await this.queue.queueSizes(rows.map((row) => row.event.id));
    return rows.map((row, i) => toSummary(row.event, sizes[i]));
  }
}

/** The cached event with its line. The status comes from Redis when it has one: the cache can be up to 5 minutes old. */
function summaryOf(event: PublicEvent, size: QueueSize | undefined): EventSummary {
  const status = size?.status && size.status !== 'draft' ? size.status : event.status;
  return {
    id: event.id,
    code: event.code,
    name: event.name,
    venue: event.place,
    startsAt: event.startsAt,
    status,
    inQueue: size?.inQueue ?? 0,
    estWaitMinutes: size ? estWaitMinutes(size, event.minPerPerson) : 0,
    maxGroupSize: event.maxPartySize,
    ...(event.queueOpensAt && { queueOpensAt: event.queueOpensAt }),
  };
}
