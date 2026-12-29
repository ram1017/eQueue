import { BeforeApplicationShutdown, Inject, Injectable, Logger, type MessageEvent } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { Observable, type Subscriber } from 'rxjs';
import { type BookingSummary, HOST_EVENT_LIVE, type HostEvent, LIVE_BOOKING_EVENT } from '@equeue/contracts';
import type { Event } from '@equeue/db';
import { isActiveBooking } from '@equeue/domain';
import { type BookingRecord, BookingsService, toBookingSummary } from '../bookings/bookings.service.js';
import { EventsService } from '../events/events.service.js';
import { queueKeys } from '../queue/queue-keys.js';
import { type LiveState, QueueService } from '../queue/queue.service.js';
import { RedisService } from '../redis/redis.service.js';

/** A quiet stream gets a `ping` this often, so proxies and load balancers do not close it. */
export const PING_INTERVAL_MS = 15_000;

/**
 * At most one refresh per event this often (the first change goes out at once). A rush of joins, each one a message,
 * then costs one read of the line per second per API instance, not one per join.
 */
export const MIN_REFRESH_INTERVAL_MS = 1000;

/** One open tracker or host console. `last` is what it was sent last: a message goes out only when it changes. */
interface Watcher<T> {
  subscriber: Subscriber<MessageEvent>;
  last: string | null;
  context: T;
}

type TrackerWatcher = Watcher<{ record: BookingRecord; event: Event }>;
type HostWatcher = Watcher<{ hostId: string; eventId: string }>;

/** Everyone watching one event on this API instance. */
interface EventWatchers {
  trackers: Set<TrackerWatcher>;
  hosts: Set<HostWatcher>;
}

/**
 * Live trackers (`GET /bookings/:id/live`) and host consoles (`GET /me/events/:id/live`). Each API instance has ONE
 * Redis subscriber; it listens on `live:{eventId}` for every event that has a stream open here. A message means "this
 * line changed": the instance reads the line once and sends each of its streams in that event what changed for it.
 */
@Injectable()
export class LiveService implements BeforeApplicationShutdown {
  private readonly logger = new Logger(LiveService.name);
  /** Pub/sub needs its own connection: a subscribed connection can run no other commands. */
  private readonly subscriber: Redis;
  private readonly watchers = new Map<string, EventWatchers>();
  /** Events being refreshed now, those that changed again meanwhile, and those waiting for their next turn. */
  private readonly refreshing = new Set<string>();
  private readonly changedAgain = new Set<string>();
  private readonly scheduled = new Map<string, NodeJS.Timeout>();
  private readonly lastRefresh = new Map<string, number>();
  private readonly ping: NodeJS.Timeout;

  constructor(
    @Inject(RedisService) redis: RedisService,
    @Inject(QueueService) private readonly queue: QueueService,
    @Inject(BookingsService) private readonly bookings: BookingsService,
    @Inject(EventsService) private readonly events: EventsService,
  ) {
    this.subscriber = redis.client.duplicate();
    this.subscriber.on('error', (error: Error) => this.logger.warn(`Redis subscriber: ${error.message}`));
    this.subscriber.on('message', (channel: string) => this.onMessage(channel));
    this.ping = setInterval(() => this.pingAll(), PING_INTERVAL_MS);
    this.ping.unref();
  }

  /** The tracker's stream: the booking now, then each change. It ends once the booking is finished. */
  watch(record: BookingRecord, event: Event): Observable<MessageEvent> {
    return this.stream(record.eventId, 'trackers', { record, event }, async (watcher) => {
      this.sendBooking(watcher, await this.bookings.summarize(record, event));
    });
  }

  /** The host console's stream: the console now, then each change. It ends once the event is closed. */
  watchHost(hostId: string, eventId: string): Observable<MessageEvent> {
    return this.stream(eventId, 'hosts', { hostId, eventId }, async (watcher) => {
      this.sendHost(watcher, await this.events.getForHost(hostId, eventId));
    });
  }

  private stream<K extends keyof EventWatchers>(
    eventId: string,
    kind: K,
    context: EventWatchers[K] extends Set<Watcher<infer T>> ? T : never,
    first: (watcher: Watcher<typeof context>) => Promise<void>,
  ): Observable<MessageEvent> {
    return new Observable<MessageEvent>((subscriber) => {
      const watcher = { subscriber, last: null, context } as Watcher<typeof context>;
      // Listen first, then send the first message: a change in between is then not missed.
      void this.add(eventId, kind, watcher)
        .then(async () => {
          if (!subscriber.closed) await first(watcher);
        })
        .catch((error: unknown) => subscriber.error(error));
      return () => this.remove(eventId, kind, watcher);
    });
  }

  private async add(eventId: string, kind: keyof EventWatchers, watcher: Watcher<unknown>): Promise<void> {
    let entry = this.watchers.get(eventId);
    const isNew = !entry;
    if (!entry) {
      entry = { trackers: new Set(), hosts: new Set() };
      this.watchers.set(eventId, entry);
    }
    (entry[kind] as Set<Watcher<unknown>>).add(watcher);
    if (isNew) await this.subscriber.subscribe(queueKeys.live(eventId));
  }

  private remove(eventId: string, kind: keyof EventWatchers, watcher: Watcher<unknown>): void {
    const entry = this.watchers.get(eventId);
    if (!(entry?.[kind] as Set<Watcher<unknown>> | undefined)?.delete(watcher)) return;
    if (entry!.trackers.size > 0 || entry!.hosts.size > 0) return;
    this.watchers.delete(eventId);
    this.lastRefresh.delete(eventId);
    clearTimeout(this.scheduled.get(eventId));
    this.scheduled.delete(eventId);
    this.subscriber.unsubscribe(queueKeys.live(eventId)).catch((error: Error) => this.logger.warn(error.message));
  }

  private onMessage(channel: string): void {
    for (const eventId of this.watchers.keys()) {
      if (queueKeys.live(eventId) === channel) this.refresh(eventId);
    }
  }

  /**
   * At most one refresh per event at a time, and at most one per `MIN_REFRESH_INTERVAL_MS`. A change while one runs
   * causes one more right after; changes while one is scheduled are covered by it (it reads the line as it is then).
   */
  private refresh(eventId: string): void {
    if (this.scheduled.has(eventId)) return;
    if (this.refreshing.has(eventId)) {
      this.changedAgain.add(eventId);
      return;
    }
    const wait = (this.lastRefresh.get(eventId) ?? 0) + MIN_REFRESH_INTERVAL_MS - Date.now();
    if (wait > 0) {
      const timer = setTimeout(() => {
        this.scheduled.delete(eventId);
        this.run(eventId);
      }, wait);
      timer.unref();
      this.scheduled.set(eventId, timer);
      return;
    }
    this.run(eventId);
  }

  private run(eventId: string): void {
    if (!this.watchers.has(eventId)) return;
    this.refreshing.add(eventId);
    this.lastRefresh.set(eventId, Date.now());
    this.sendAll(eventId)
      .catch((error: Error) => this.logger.error(`Live update for event ${eventId} failed: ${error.message}`))
      .finally(() => {
        this.refreshing.delete(eventId);
        if (this.changedAgain.delete(eventId)) this.refresh(eventId);
      });
  }

  /** Reads the positions once for every tracker of the event here, and the console once for its hosts. */
  private async sendAll(eventId: string): Promise<void> {
    const entry = this.watchers.get(eventId);
    if (!entry) return;
    const trackers = [...entry.trackers];
    const hosts = [...entry.hosts];
    await Promise.all([
      trackers.length ? this.sendTrackers(trackers) : null,
      // Only the event's host can open its console, so every host stream here shows the same thing.
      hosts.length ? this.events.getForHost(hosts[0]!.context.hostId, eventId).then((view) => hosts.forEach((h) => this.sendHost(h, view))) : null,
    ]);
  }

  private async sendTrackers(watchers: TrackerWatcher[]): Promise<void> {
    const eventId = watchers[0]!.context.record.eventId;
    // One script for every tracker here: rank and running counts per booking, never the whole line.
    const state = await this.queue.positions(
      eventId,
      watchers.map(({ context }) => ({ userId: context.record.userId, bookingId: context.record.id })),
    );
    const now = Date.now();
    const summaries = watchers.map(({ context }) => toBookingSummary(context.record, context.event, state, now));
    // Active by its record, but out of the line: it just finished. Its Redis record says how.
    const gone = watchers.flatMap((watcher, i) => (inLine(state, watcher.context.record.id) ? [] : [i]));
    const statuses = await this.queue.liveStatuses(gone.map((i) => watchers[i]!.context.record.id));
    gone.forEach((index, j) => {
      const status = statuses[j];
      const { record, event } = watchers[index]!.context;
      if (status) summaries[index] = toBookingSummary({ ...record, status }, event, null, now);
    });
    watchers.forEach((watcher, i) => this.sendBooking(watcher, summaries[i]!));
  }

  private sendBooking(watcher: TrackerWatcher, summary: BookingSummary): void {
    // `arriveBy` moves with the clock and follows `etaMinutes`, so it is left out of the comparison.
    this.emit(watcher, LIVE_BOOKING_EVENT, summary, [summary.status, summary.ahead, summary.etaMinutes, summary.event.status]);
    if (!isActiveBooking(summary.status)) watcher.subscriber.complete();
  }

  private sendHost(watcher: HostWatcher, view: HostEvent): void {
    this.emit(watcher, HOST_EVENT_LIVE, view, view);
    if (view.status === 'closed') watcher.subscriber.complete();
  }

  private emit(watcher: Watcher<unknown>, type: string, data: object, compared: unknown): void {
    const key = JSON.stringify(compared);
    if (key === watcher.last) return;
    watcher.last = key;
    watcher.subscriber.next({ type, data });
  }

  private pingAll(): void {
    for (const entry of this.watchers.values()) {
      for (const watcher of [...entry.trackers, ...entry.hosts]) watcher.subscriber.next({ type: 'ping', data: '' });
    }
  }

  /** Ends every stream, so shutdown does not wait for trackers that would stay open for hours. */
  beforeApplicationShutdown(): void {
    clearInterval(this.ping);
    for (const timer of this.scheduled.values()) clearTimeout(timer);
    // Completing runs the stream's teardown, which deletes the watcher: safe while iterating a Set or a Map.
    for (const entry of this.watchers.values()) {
      for (const watcher of [...entry.trackers, ...entry.hosts]) watcher.subscriber.complete();
    }
    this.subscriber.disconnect();
  }
}

function inLine(state: LiveState, bookingId: string): boolean {
  return state.serving?.bookingId === bookingId || state.places.has(bookingId);
}
