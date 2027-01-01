import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import type { AdmitPersonRequest, HostEvent } from '@equeue/contracts';
import { and, type DbHandle, eq, events, inArray } from '@equeue/db';
import { type EventHostAction, EVENT_STATUSES, nextEventStatus } from '@equeue/domain';
import { apiError } from '../common/api-error.js';
import { DB_HANDLE } from '../database/database.module.js';
import { EventCacheService } from '../events/event-cache.service.js';
import { EventsService } from '../events/events.service.js';
import { JobsService } from '../jobs/jobs.service.js';
import { QueueService } from '../queue/queue.service.js';

/** Said when the event's status does not allow an action. */
const REFUSED: Record<EventHostAction, string> = {
  openQueue: 'Only a saved event can open its queue.',
  start: 'Only a queued event can be started.',
  pause: 'Only a live event can be paused.',
  resume: 'Only a paused event can be resumed.',
  close: 'This event is already closed, or is still a draft.',
};

/** Statuses an action applies to, and the one it leads to (rules: `nextEventStatus` in @equeue/domain). */
function stepOf(action: EventHostAction) {
  const from = EVENT_STATUSES.filter((status) => nextEventStatus(status, action) !== null);
  return { from, to: nextEventStatus(from[0]!, action)! };
}

/**
 * The host console (F4: Start and Next; F5: the rest). Every action checks the status in the same statement or Redis
 * script that changes it, so two presses (two tabs, a double tap) can never both win. Redis decides the live line;
 * Postgres follows through SQS jobs. Each action ends with one `PUBLISH live:{eventId}`, which moves every open
 * tracker and host console, and answers with the console's new `HostEvent`.
 */
@Injectable()
export class ConsoleService {
  private readonly logger = new Logger(ConsoleService.name);

  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    @Inject(EventsService) private readonly events: EventsService,
    @Inject(EventCacheService) private readonly eventCache: EventCacheService,
    @Inject(QueueService) private readonly queue: QueueService,
    @Inject(JobsService) private readonly jobs: JobsService,
  ) {}

  /**
   * Open queue, Start, Pause, Resume and Close: Postgres first (the conditional UPDATE decides), then Redis. Opening
   * emails the people who asked; closing empties the line and ends everyone in it as `left`.
   */
  async changeStatus(hostId: string, eventId: string, action: EventHostAction): Promise<HostEvent> {
    const { from, to } = stepOf(action);
    const [row] = await this.handle.db
      .update(events)
      .set({ status: to })
      .where(and(eq(events.id, eventId), eq(events.hostId, hostId), inArray(events.status, from)))
      .returning();
    if (!row) {
      await this.events.findOwned(hostId, eventId);
      throw apiError(HttpStatus.CONFLICT, 'INVALID_TRANSITION', REFUSED[action]);
    }
    const at = new Date().toISOString();
    if (action === 'close') {
      // One script: joins stop and the line empties together. Everyone who was in it ends as `left`.
      const ended = await this.queue.close(row.id);
      await this.queue.markBookings(ended, 'left');
      await this.send('event-closed', row.id, () => this.jobs.eventClosed({ eventId: row.id, at }));
    } else {
      await this.queue.setStatus(row.id, to, row.minPerPerson);
    }
    await this.eventCache.forget(row.code);
    await this.queue.publish(row.id);
    if (action === 'openQueue') await this.send('notify-queue-open', row.id, () => this.jobs.notifyQueueOpen({ eventId: row.id }));
    return this.events.hostView(row);
  }

  /** `POST /events/:id/next`: the party being served is done, and the first in line is called (QueueService.next). */
  async next(hostId: string, eventId: string): Promise<HostEvent> {
    const row = await this.ownedInRedis(hostId, eventId);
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
      if (previousNextAt !== null) await this.queue.recordServe(row.id, (now - previousNextAt) / 60_000, served.people);
      await this.queue.markBookings([served.bookingId], 'served');
    }
    if (calledBookingId) await this.queue.markBookings([calledBookingId], 'called');
    await this.queue.publish(row.id);
    if (served) await this.sendStatus(served.bookingId, 'served', at);
    if (calledBookingId) await this.sendStatus(calledBookingId, 'called', at);
    return this.events.hostView(row);
  }

  /** `POST /events/:id/no-show`: the party called did not come. The next Next calls the following one. */
  async noShow(hostId: string, eventId: string): Promise<HostEvent> {
    const row = await this.ownedInRedis(hostId, eventId);
    const outcome = await this.queue.noShow(row.id);
    if (!outcome.ok) {
      if (outcome.code === 'ALREADY_ADMITTED') {
        throw apiError(HttpStatus.CONFLICT, 'ALREADY_ADMITTED', 'Someone of this party is already in. Use Next instead.');
      }
      throw outcome.code === 'NOBODY_CALLED'
        ? apiError(HttpStatus.CONFLICT, 'NOBODY_CALLED', 'Nobody has been called.')
        : apiError(HttpStatus.CONFLICT, 'INVALID_TRANSITION', 'No-show works only while the event is live.');
    }
    await this.queue.markBookings([outcome.bookingId], 'no_show');
    await this.queue.publish(row.id);
    await this.sendStatus(outcome.bookingId, 'no_show', new Date().toISOString());
    return this.events.hostView(row);
  }

  /**
   * `POST /events/:id/queue/:bookingId/admit`: one person of the party being served is in, or not (a wrong tap). Lives in
   * Redis only until Next; the booking itself stays "called", so there is no job to send.
   */
  async admit(hostId: string, eventId: string, bookingId: string, { person, admitted }: AdmitPersonRequest): Promise<HostEvent> {
    const row = await this.ownedInRedis(hostId, eventId);
    const outcome = await this.queue.admit(row.id, bookingId, person, admitted);
    if (outcome === 'INVALID_TRANSITION') {
      throw apiError(HttpStatus.CONFLICT, 'INVALID_TRANSITION', 'People can be let in only while the event is live.');
    }
    if (outcome === 'NOBODY_CALLED') {
      throw apiError(HttpStatus.CONFLICT, 'NOBODY_CALLED', 'That party is not being served now.');
    }
    if (outcome === 'NOT_IN_QUEUE') {
      throw apiError(HttpStatus.NOT_FOUND, 'NOT_IN_QUEUE', 'That party has fewer people.');
    }
    await this.queue.publish(row.id);
    return this.events.hostView(row);
  }

  /** `POST /events/:id/queue/:bookingId/remove`: take one waiting party out of the line (it ends as a no-show). */
  async remove(hostId: string, eventId: string, bookingId: string): Promise<HostEvent> {
    const row = await this.ownedInRedis(hostId, eventId);
    const booking = await this.queue.liveBooking(bookingId);
    const outcome = booking?.eventId === row.id ? await this.queue.remove(row.id, booking.userId, bookingId) : 'NOT_IN_QUEUE';
    if (outcome === 'NOT_IN_QUEUE') {
      throw apiError(HttpStatus.NOT_FOUND, 'NOT_IN_QUEUE', 'That party is no longer waiting.');
    }
    if (outcome === 'INVALID_TRANSITION') {
      throw apiError(HttpStatus.CONFLICT, 'INVALID_TRANSITION', 'People can be removed only while the queue runs.');
    }
    await this.queue.markBookings([bookingId], 'no_show');
    await this.queue.publish(row.id);
    await this.sendStatus(bookingId, 'no_show', new Date().toISOString());
    return this.events.hostView(row);
  }

  /** The host's event, with its status in Redis (it may have lost its data, or nobody joined since the API started). */
  private async ownedInRedis(hostId: string, eventId: string) {
    const row = await this.events.findOwned(hostId, eventId);
    await this.queue.ensureStatus(row.id, row.status, row.minPerPerson);
    return row;
  }

  private sendStatus(bookingId: string, status: 'called' | 'served' | 'no_show', at: string): Promise<void> {
    return this.send('booking-status', bookingId, () => this.jobs.bookingStatus({ bookingId, status, at }));
  }

  /** Redis has already decided, so a job that is not sent only leaves Postgres behind: log it, do not fail the action. */
  private async send(job: string, id: string, sendIt: () => Promise<void>): Promise<void> {
    try {
      await sendIt();
    } catch (error) {
      this.logger.error(`${job} not sent for ${id}: ${(error as Error).message}`);
    }
  }
}
