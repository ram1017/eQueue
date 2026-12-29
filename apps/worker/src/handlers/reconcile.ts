import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import type { BookingStatusJob, PersistBookingJob } from '@equeue/contracts';
import { and, bookings, type DbHandle, eq, eventNotify, events, inArray, max } from '@equeue/db';
import { type BookingLifecycleStatus, canBecome, type EventLifecycleStatus, queueKeys, RAISE_SEQ_SCRIPT, REBUILD_COUNTS_SCRIPT } from '@equeue/domain';
import { DB_HANDLE } from '../database.js';
import { REDIS } from '../redis.js';
import { describe } from './batch.js';
import { BookingStatusHandler } from './booking-status.js';
import { PersistBookingHandler } from './persist-booking.js';

export const RECONCILE_RULES = {
  /** A change younger than this may still have its SQS job on the way: leave it to the job. */
  graceMs: 2 * 60 * 1000,
  /** Only one run at a time (the lock frees itself if a run dies). */
  lockKey: 'reconcile:lock',
  lockTtlSec: 5 * 60,
} as const;

const ACTIVE_EVENT: EventLifecycleStatus[] = ['open', 'live', 'paused'];
const ACTIVE_BOOKING: BookingLifecycleStatus[] = ['waiting', 'called'];

/** What one run did. Logged as one object (`msg: 'reconcile'`); on Lambda the log is JSON and the alarms read it. */
export interface ReconcileReport {
  /** Another run held the lock, so this one did nothing. */
  skipped: boolean;
  /** Open, live and paused events checked. */
  events: number;
  /** Saved bookings put back into Redis (Redis had lost them). */
  restored: number;
  /** Saved bookings moved to the status Redis already had (a lost `booking-status` job). */
  statusFixed: number;
  /** Joins saved now (a lost `persist-booking` job). */
  persisted: number;
  /** Events whose people-ahead counts were rebuilt (Redis lost bookings, or the line never had counts). */
  recounted: number;
  /** Bookings of closed events ended as `left` (a lost `event-closed` job). */
  closedLeft: number;
  /** Mismatches left alone because they are most likely a change in progress (logged). */
  inconsistent: number;
  /** Events whose check threw (logged); the next run tries again. */
  failed: number;
}

/**
 * Puts bookings back in a waiting line. Only people Redis has no active booking for (`ub`), and the called one only if
 * nobody is being served. KEYS: queue, party, ub, called. ARGV, 6 per booking: kind ('w' waiting, 'c' called), userId,
 * bookingId, seq, partySize, calledAt (epoch ms). Answers the ids of the bookings it put back.
 */
const RESTORE_SCRIPT = `
local restored = {}
for i = 1, #ARGV, 6 do
  local userId, bookingId = ARGV[i + 1], ARGV[i + 2]
  if not redis.call('HGET', KEYS[3], userId) then
    if ARGV[i] == 'w' then
      redis.call('ZADD', KEYS[1], 'NX', ARGV[i + 3], userId)
      redis.call('HSET', KEYS[2], userId, ARGV[i + 4])
      redis.call('HSET', KEYS[3], userId, bookingId)
      restored[#restored + 1] = bookingId
    elseif redis.call('EXISTS', KEYS[4]) == 0 then
      redis.call('HSET', KEYS[4], 'bookingId', bookingId, 'userId', userId, 'partySize', ARGV[i + 4], 'calledAt', ARGV[i + 5])
      redis.call('HSET', KEYS[3], userId, bookingId)
      restored[#restored + 1] = bookingId
    end
  end
end
return restored
`;

/** Releases the lock only if this run still holds it (it may have expired and been taken by another run). */
const UNLOCK_SCRIPT = `
if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
return 0
`;

type SavedBooking = {
  id: string;
  eventId: string;
  userId: string;
  partySize: number;
  seq: number;
  status: BookingLifecycleStatus;
  joinedAt: Date;
  calledAt: Date | null;
};

type ActiveEvent = { id: string; status: EventLifecycleStatus; minPerPerson: number | null };

/**
 * Scheduled job (every minute: a timer in main.ts locally, EventBridge on AWS) that repairs the gap between Redis (the
 * live line) and Postgres (the record). Every step is safe to repeat, and a change younger than `graceMs` is left to
 * its job. For each open, live or paused event:
 * 1. Redis lost the event: its status, pace and place counter come back from Postgres (never overwriting).
 * 2. A join Redis accepted but Postgres never saved (lost `persist-booking`): saved from `booking:{id}`.
 * 3. A booking Redis moved on (called, served, left...) but Postgres did not (lost `booking-status`): Postgres catches up.
 * 4. A saved active booking Redis has no record of at all (Redis lost it): put back in line, in seq order.
 * 5. The "people ahead" counts (`joined`, `front`, `gone`, each `peopleBefore`) rebuilt from every booking, after step 4
 *    put anyone back, or once for a line that never had them.
 * Then bookings still active in closed events end as `left` (lost `event-closed`).
 */
@Injectable()
export class ReconcileJob {
  private readonly logger = new Logger(ReconcileJob.name);

  constructor(
    @Inject(DB_HANDLE) private readonly dbHandle: DbHandle,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(PersistBookingHandler) private readonly persist: PersistBookingHandler,
    @Inject(BookingStatusHandler) private readonly statuses: BookingStatusHandler,
  ) {}

  async run(now = Date.now()): Promise<ReconcileReport> {
    const report: ReconcileReport = { skipped: false, events: 0, restored: 0, statusFixed: 0, persisted: 0, recounted: 0, closedLeft: 0, inconsistent: 0, failed: 0 };
    const token = randomUUID();
    const locked = await this.redis.set(RECONCILE_RULES.lockKey, token, 'EX', RECONCILE_RULES.lockTtlSec, 'NX');
    if (locked !== 'OK') return { ...report, skipped: true };
    try {
      const db = this.dbHandle.db;
      const active: ActiveEvent[] = await db
        .select({ id: events.id, status: events.status, minPerPerson: events.minPerPerson })
        .from(events)
        .where(inArray(events.status, ACTIVE_EVENT));
      report.events = active.length;
      if (active.length) {
        const ids = active.map((event) => event.id);
        const saved: SavedBooking[] = await db
          .select({
            id: bookings.id,
            eventId: bookings.eventId,
            userId: bookings.userId,
            partySize: bookings.partySize,
            seq: bookings.seq,
            status: bookings.status,
            joinedAt: bookings.joinedAt,
            calledAt: bookings.calledAt,
          })
          .from(bookings)
          .where(and(inArray(bookings.eventId, ids), inArray(bookings.status, ACTIVE_BOOKING)))
          .orderBy(bookings.seq);
        const maxSeqs = await db
          .select({ eventId: bookings.eventId, seq: max(bookings.seq) })
          .from(bookings)
          .where(inArray(bookings.eventId, ids))
          .groupBy(bookings.eventId);
        for (const event of active) {
          try {
            const rows = saved.filter((row) => row.eventId === event.id);
            const maxSeq = maxSeqs.find((row) => row.eventId === event.id)?.seq ?? 0;
            await this.reconcileEvent(event, rows, maxSeq, now, report);
          } catch (error) {
            report.failed++;
            this.logger.error(`reconcile: event ${event.id} not checked (${describe(error)})`);
          }
        }
      }
      report.closedLeft = await this.endClosedEvents();
    } finally {
      await this.redis.eval(UNLOCK_SCRIPT, 1, RECONCILE_RULES.lockKey, token);
    }
    // One line per run, also when nothing was repaired: no line for a while means the job stopped running.
    this.logger.log({ msg: 'reconcile', ...report });
    return report;
  }

  private async reconcileEvent(event: ActiveEvent, rows: SavedBooking[], maxSeq: number, now: number, report: ReconcileReport) {
    // 1. Status, pace and place counter. HSETNX never overwrites: the host's own changes write Redis themselves.
    const stats = queueKeys.stats(event.id);
    const pipeline = this.redis.pipeline().hsetnx(stats, 'status', event.status);
    if (event.minPerPerson !== null) pipeline.hsetnx(stats, 'avg_min', String(event.minPerPerson));
    await pipeline.exec();
    if (maxSeq > 0) await this.redis.eval(RAISE_SEQ_SCRIPT, 1, queueKeys.seq(event.id), String(maxSeq));
    const activeInRedis = await this.redis.hgetall(queueKeys.userBooking(event.id));

    // 2. Joins Redis has but Postgres does not, old enough that their save job is not just slow.
    const savedIds = new Set(rows.map((row) => row.id));
    const unsaved = Object.values(activeInRedis).filter((id) => !savedIds.has(id));
    if (unsaved.length) {
      const found = await this.dbHandle.db.select({ id: bookings.id }).from(bookings).where(inArray(bookings.id, unsaved));
      const missing = unsaved.filter((id) => !found.some((row) => row.id === id));
      const records = await this.records(missing);
      const jobs: PersistBookingJob[] = [];
      missing.forEach((bookingId, i) => {
        const record = records[i]!;
        const joinedAt = Date.parse(record.joinedAt ?? '');
        if (record.eventId !== event.id || !record.userId || Number.isNaN(joinedAt)) {
          report.inconsistent++;
          this.logger.warn(`reconcile: booking ${bookingId} is active in Redis but has no usable record`);
        } else if (now - joinedAt >= RECONCILE_RULES.graceMs) {
          jobs.push({ bookingId, eventId: event.id, userId: record.userId, partySize: Number(record.partySize), seq: Number(record.seq), joinedAt: new Date(joinedAt).toISOString() });
        }
      });
      if (jobs.length) {
        await this.persist.save(jobs);
        report.persisted += jobs.length;
        this.logger.warn(`reconcile: saved ${jobs.length} join(s) whose persist-booking job was lost (event ${event.id})`);
      }
    }

    // 3 and 4. Each saved active booking against its Redis record.
    const records = await this.records(rows.map((row) => row.id));
    const restore: SavedBooking[] = [];
    for (const [i, row] of rows.entries()) {
      const record = records[i]!;
      const inRedis = Boolean(record.userId);
      const redisStatus = record.status as BookingLifecycleStatus | undefined;
      if (inRedis && redisStatus && redisStatus !== row.status) {
        const changedAt = Number(record.statusAt) || null; // records written before `statusAt` existed have none
        if (changedAt !== null && now - changedAt < RECONCILE_RULES.graceMs) continue;
        if (await this.catchUp(row, redisStatus, new Date(changedAt ?? now).toISOString())) {
          report.statusFixed++;
          this.logger.warn(`reconcile: booking ${row.id} moved ${row.status} → ${redisStatus} (its booking-status job was lost)`);
        } else report.inconsistent++;
      } else if (inRedis) {
        // Same status in both. Not in `ub` means a leave or serve is being written right now: the next run sees it.
        if (activeInRedis[row.userId] !== row.id) report.inconsistent++;
      } else if (activeInRedis[row.userId]) {
        // Redis has no record of this booking but a newer one for the same person: this one ended over a day ago.
        if (await this.catchUp(row, 'left', new Date(now).toISOString())) report.statusFixed++;
        this.logger.warn(`reconcile: booking ${row.id} replaced by a newer booking; ended as left`);
      } else {
        restore.push(row);
      }
    }
    const restored = restore.length ? await this.restore(event.id, restore, now, report) : 0;

    // 5. The counts behind "people ahead". Bookings put back have no `peopleBefore`, and a line from before the counts
    // existed has none at all. Otherwise the queue scripts keep them exact, and they are left alone.
    if (restored > 0 || !(await this.redis.hexists(stats, 'counted'))) {
      await this.rebuildCounts(event.id);
      report.recounted++;
    }
  }

  /** Runs REBUILD_COUNTS_SCRIPT with every booking of the event, then writes each waiting party's `peopleBefore`. */
  private async rebuildCounts(eventId: string): Promise<void> {
    const all = await this.dbHandle.db
      .select({ id: bookings.id, seq: bookings.seq, partySize: bookings.partySize })
      .from(bookings)
      .where(eq(bookings.eventId, eventId));
    // Active in Redis but not saved yet (a join younger than the grace period): from its Redis record.
    const savedIds = new Set(all.map((row) => row.id));
    const unsaved = Object.values(await this.redis.hgetall(queueKeys.userBooking(eventId))).filter((id) => !savedIds.has(id));
    const records = await this.records(unsaved);
    const fresh = unsaved.flatMap((id, i) => {
      const record = records[i]!;
      return record.seq ? [{ id, seq: Number(record.seq), partySize: Number(record.partySize) || 1 }] : [];
    });
    const keys = [
      queueKeys.stats(eventId),
      queueKeys.queue(eventId),
      queueKeys.party(eventId),
      queueKeys.gone(eventId),
      queueKeys.userBooking(eventId),
    ];
    const args = [...all, ...fresh].flatMap((booking) => [String(booking.seq), String(booking.partySize), booking.id]);
    const answer = (await this.redis.eval(REBUILD_COUNTS_SCRIPT, keys.length, ...keys, ...args)) as (string | number)[];
    const pipeline = this.redis.pipeline();
    for (let i = 0; i < answer.length; i += 2) {
      const bookingId = String(answer[i]);
      if (bookingId) pipeline.hset(queueKeys.booking(bookingId), 'peopleBefore', String(answer[i + 1]));
    }
    pipeline.publish(queueKeys.live(eventId), 'changed');
    await pipeline.exec();
  }

  /** Moves a saved booking to `status` the way its lost job would have (through `called` first if that was lost too). */
  private async catchUp(row: SavedBooking, status: BookingLifecycleStatus, at: string): Promise<boolean> {
    if (status === 'waiting') return false;
    if (!canBecome(row.status, status) && canBecome(row.status, 'called') && canBecome('called', status)) {
      await this.statuses.apply({ bookingId: row.id, status: 'called', at });
    }
    return this.statuses.apply({ bookingId: row.id, status, at } satisfies BookingStatusJob);
  }

  /** Redis lost these bookings: back in line by seq (the called one back in `called`), then one live update. */
  private async restore(eventId: string, rows: SavedBooking[], now: number, report: ReportCounts): Promise<number> {
    const args = rows.flatMap((row) => [
      row.status === 'called' ? 'c' : 'w',
      row.userId,
      row.id,
      String(row.seq),
      String(row.partySize),
      String(row.calledAt?.getTime() ?? now),
    ]);
    const keys = [queueKeys.queue(eventId), queueKeys.party(eventId), queueKeys.userBooking(eventId), queueKeys.called(eventId)];
    const restored = (await this.redis.eval(RESTORE_SCRIPT, keys.length, ...keys, ...args)) as string[];
    const skipped = rows.length - restored.length;
    if (skipped) {
      report.inconsistent += skipped;
      this.logger.warn(`reconcile: ${skipped} booking(s) of event ${eventId} not restored (person or "now serving" already taken)`);
    }
    if (!restored.length) return 0;
    const pipeline = this.redis.pipeline();
    for (const row of rows.filter((candidate) => restored.includes(candidate.id))) {
      pipeline.hset(queueKeys.booking(row.id), {
        eventId,
        userId: row.userId,
        partySize: String(row.partySize),
        seq: String(row.seq),
        joinedAt: row.joinedAt.toISOString(),
        aheadAtJoin: '0', // not saved in Postgres; only the tracker's progress ring uses it
        status: row.status,
        statusAt: String(now),
      });
    }
    pipeline.publish(queueKeys.live(eventId), 'changed');
    await pipeline.exec();
    report.restored += restored.length;
    this.logger.warn(`reconcile: restored ${restored.length} booking(s) of event ${eventId} into Redis`);
    return restored.length;
  }

  /** Bookings still active in closed events end as `left`, and their "Notify me" rows go: what `event-closed` does. */
  private async endClosedEvents(): Promise<number> {
    return this.dbHandle.db.transaction(async (tx) => {
      const closed = tx.select({ id: events.id }).from(events).where(eq(events.status, 'closed'));
      const ended = await tx
        .update(bookings)
        .set({ status: 'left' })
        .where(and(inArray(bookings.eventId, closed), inArray(bookings.status, ACTIVE_BOOKING)))
        .returning({ id: bookings.id });
      await tx.delete(eventNotify).where(inArray(eventNotify.eventId, closed));
      return ended.length;
    });
  }

  /** `booking:{id}` records, in the order asked (empty object when missing). */
  private async records(bookingIds: string[]): Promise<Record<string, string>[]> {
    if (!bookingIds.length) return [];
    const pipeline = this.redis.pipeline();
    for (const id of bookingIds) pipeline.hgetall(queueKeys.booking(id));
    const results = (await pipeline.exec()) ?? [];
    return results.map(([error, value]) => {
      if (error) throw error;
      return value as Record<string, string>;
    });
  }
}

type ReportCounts = Pick<ReconcileReport, 'restored' | 'inconsistent'>;
