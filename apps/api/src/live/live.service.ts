import { BeforeApplicationShutdown, Inject, Injectable, Logger, type MessageEvent } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { Observable, type Subscriber } from 'rxjs';
import { type BookingSummary, LIVE_BOOKING_EVENT } from '@equeue/contracts';
import type { Event } from '@equeue/db';
import { isActiveBooking } from '@equeue/domain';
import { type BookingRecord, BookingsService, toBookingSummary } from '../bookings/bookings.service.js';
import { queueKeys } from '../queue/queue-keys.js';
import { type LiveState, QueueService } from '../queue/queue.service.js';
import { RedisService } from '../redis/redis.service.js';

/** A quiet stream gets a `ping` this often, so proxies and load balancers do not close it. */
export const PING_INTERVAL_MS = 15_000;

/** One open tracker. */
interface Watcher {
  record: BookingRecord;
  event: Event;
  subscriber: Subscriber<MessageEvent>;
  /** What was sent last (see `changeKey`): a message goes out only when it changes. */
  last: string | null;
}

/**
 * Live trackers (`GET /bookings/:id/live`). Each API instance has ONE Redis subscriber; it listens on `live:{eventId}`
 * for every event that has a tracker open here. A message means "this line changed": the instance reads the line
 * once and sends each of its trackers in that event its new numbers, only when they changed.
 */
@Injectable()
export class LiveService implements BeforeApplicationShutdown {
  private readonly logger = new Logger(LiveService.name);
  /** Pub/sub needs its own connection: a subscribed connection can run no other commands. */
  private readonly subscriber: Redis;
  private readonly watchers = new Map<string, Set<Watcher>>();
  /** Events being refreshed now, and those that changed again meanwhile (refreshed once more right after). */
  private readonly refreshing = new Set<string>();
  private readonly changedAgain = new Set<string>();
  private readonly ping: NodeJS.Timeout;

  constructor(
    @Inject(RedisService) redis: RedisService,
    @Inject(QueueService) private readonly queue: QueueService,
    @Inject(BookingsService) private readonly bookings: BookingsService,
  ) {
    this.subscriber = redis.client.duplicate();
    this.subscriber.on('error', (error: Error) => this.logger.warn(`Redis subscriber: ${error.message}`));
    this.subscriber.on('message', (channel: string) => this.onMessage(channel));
    this.ping = setInterval(() => this.pingAll(), PING_INTERVAL_MS);
    this.ping.unref();
  }

  /** The tracker's stream: the booking now, then each change. It ends once the booking is finished. */
  watch(record: BookingRecord, event: Event): Observable<MessageEvent> {
    return new Observable<MessageEvent>((subscriber) => {
      const watcher: Watcher = { record, event, subscriber, last: null };
      // Listen first, then read the first numbers: a change in between is then not missed.
      void this.add(watcher)
        .then(async () => {
          if (!subscriber.closed) this.send(watcher, await this.bookings.summarize(record, event));
        })
        .catch((error: unknown) => subscriber.error(error));
      return () => this.remove(watcher);
    });
  }

  private async add(watcher: Watcher): Promise<void> {
    const eventId = watcher.record.eventId;
    let set = this.watchers.get(eventId);
    if (!set) {
      set = new Set();
      this.watchers.set(eventId, set);
      set.add(watcher);
      await this.subscriber.subscribe(queueKeys.live(eventId));
      return;
    }
    set.add(watcher);
  }

  private remove(watcher: Watcher): void {
    const eventId = watcher.record.eventId;
    const set = this.watchers.get(eventId);
    if (!set?.delete(watcher) || set.size > 0) return;
    this.watchers.delete(eventId);
    this.subscriber.unsubscribe(queueKeys.live(eventId)).catch((error: Error) => this.logger.warn(error.message));
  }

  private onMessage(channel: string): void {
    for (const eventId of this.watchers.keys()) {
      if (queueKeys.live(eventId) === channel) this.refresh(eventId);
    }
  }

  /** At most one refresh per event at a time; changes during one are covered by one more right after it. */
  private refresh(eventId: string): void {
    if (this.refreshing.has(eventId)) {
      this.changedAgain.add(eventId);
      return;
    }
    this.refreshing.add(eventId);
    this.sendAll(eventId)
      .catch((error: Error) => this.logger.error(`Live update for event ${eventId} failed: ${error.message}`))
      .finally(() => {
        this.refreshing.delete(eventId);
        if (this.changedAgain.delete(eventId) && this.watchers.has(eventId)) this.refresh(eventId);
      });
  }

  /** Reads the line once for every tracker of the event here. */
  private async sendAll(eventId: string): Promise<void> {
    const watchers = [...(this.watchers.get(eventId) ?? [])];
    if (!watchers.length) return;
    const state = await this.queue.liveState(eventId, 'all');
    const now = Date.now();
    const summaries = watchers.map((watcher) => toBookingSummary(watcher.record, watcher.event, state, now));
    // Active by its record, but out of the line: it just finished. Its Redis record says how.
    const gone = watchers.flatMap((watcher, i) => (inLine(state, watcher.record.id) ? [] : [i]));
    const statuses = await this.queue.liveStatuses(gone.map((i) => watchers[i]!.record.id));
    gone.forEach((index, j) => {
      const status = statuses[j];
      const watcher = watchers[index]!;
      if (status) summaries[index] = toBookingSummary({ ...watcher.record, status }, watcher.event, null, now);
    });
    watchers.forEach((watcher, i) => this.send(watcher, summaries[i]!));
  }

  private send(watcher: Watcher, summary: BookingSummary): void {
    const key = changeKey(summary);
    if (key !== watcher.last) {
      watcher.last = key;
      watcher.subscriber.next({ type: LIVE_BOOKING_EVENT, data: summary });
    }
    if (!isActiveBooking(summary.status)) watcher.subscriber.complete();
  }

  private pingAll(): void {
    for (const set of this.watchers.values()) {
      for (const watcher of set) watcher.subscriber.next({ type: 'ping', data: '' });
    }
  }

  /** Ends every stream, so shutdown does not wait for trackers that would stay open for hours. */
  beforeApplicationShutdown(): void {
    clearInterval(this.ping);
    // Completing runs the stream's teardown, which deletes the watcher: safe while iterating a Set or a Map.
    for (const set of this.watchers.values()) {
      for (const watcher of set) watcher.subscriber.complete();
    }
    this.subscriber.disconnect();
  }
}

function inLine(state: LiveState, bookingId: string): boolean {
  return state.serving?.bookingId === bookingId || state.waiting.some((party) => party.bookingId === bookingId);
}

/** What the tracker shows. `arriveBy` is left out: it moves with the clock, and follows `etaMinutes` anyway. */
function changeKey(summary: BookingSummary): string {
  return JSON.stringify([summary.status, summary.ahead, summary.etaMinutes, summary.event.status]);
}
