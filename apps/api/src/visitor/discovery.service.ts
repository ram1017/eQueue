import { Inject, Injectable } from '@nestjs/common';
import type { DiscoverEvent, DiscoverQuery, EventSummary } from '@equeue/contracts';
import { and, asc, type DbHandle, type Event, events, inArray, ne, or, sql } from '@equeue/db';
import { acceptsJoins, distanceKm, EVENT_STATUSES, normalizeEventCode, rankDiscover, SEARCH_LIMITS } from '@equeue/domain';
import { DB_HANDLE } from '../database/database.module.js';
import { toSummary } from '../events/events.service.js';
import { QueueService } from '../queue/queue.service.js';
import { RateLimitService } from '../redis/rate-limit.service.js';

/** Events anyone may find: saved (waiting to open) or joinable. Never drafts or closed ones. */
const FINDABLE = EVENT_STATUSES.filter((status) => status === 'scheduled' || acceptsJoins(status));
const JOINABLE = EVENT_STATUSES.filter(acceptsJoins);
export const SEARCH_RESULTS = 30;
/** Discover ranks at most this many candidates, soonest first (enough for one city; see the gaps in the backend map). */
const DISCOVER_CANDIDATES = 200;

/** Fuzzy matching starts at this many characters: shorter words make too few trigrams to compare. */
const FUZZY_MIN_LENGTH = 3;
/**
 * How close a word must be (0-1, pg_trgm `word_similarity`) to count as a match. Measured: typos score 0.57-0.67
 * ("caffe"/"Cafe", "bakery"/"Bake", "cofee"/"Coffee", "clinc"/"Clinic"); unrelated words with shared letters about
 * 0.5 ("dance"/"Distance"). pg_trgm's default 0.6 misses the first two. Words sharing a start ("food"/"Football",
 * 0.6) pass at any useful threshold, but rank below real substring matches.
 */
const FUZZY_THRESHOLD = 0.55;

/** `%`, `_` and `\` typed in the search box match themselves, not "anything". */
const escapeLike = (text: string) => text.replace(/[\\%_]/g, (char) => `\\${char}`);

/** F7: search by name, place or code, and the home screen's suggestions. */
@Injectable()
export class DiscoveryService {
  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    @Inject(QueueService) private readonly queue: QueueService,
    @Inject(RateLimitService) private readonly limits: RateLimitService,
  ) {}

  /**
   * `GET /events?q=`. Matches when name or place contains the words (any case), the code starts with them, or (3+
   * characters) a word in name or place is close to them, so a typo still finds the event (`word_similarity` from
   * pg_trgm; the GIN trigram indexes serve both ILIKE and `<%`). Order: exact code, real substring matches, closest
   * fuzzy match, soonest. An empty query lists open events, shortest wait first.
   */
  async search(userId: string, ip: string, q: string | undefined): Promise<EventSummary[]> {
    await this.hitLimits(userId, ip);
    const term = (q ?? '').trim();
    if (!term) {
      const rows = await this.handle.db
        .select()
        .from(events)
        .where(inArray(events.status, JOINABLE))
        .orderBy(asc(events.startsAt))
        .limit(DISCOVER_CANDIDATES);
      const summaries = await this.summaries(rows);
      return summaries.sort((a, b) => a.estWaitMinutes - b.estWaitMinutes).slice(0, SEARCH_RESULTS);
    }

    const contains = `%${escapeLike(term)}%`;
    const code = normalizeEventCode(term);
    const codeLike = /^[A-Z0-9]{1,6}$/.test(code) ? `${code}%` : null;
    const fuzzy = term.length >= FUZZY_MIN_LENGTH;
    const substring = sql`(${events.name} ILIKE ${contains} OR ${events.place} ILIKE ${contains})`;
    const closeness = sql`greatest(word_similarity(${term}, ${events.name}), word_similarity(${term}, ${events.place}))`;

    const rows = await this.handle.db.transaction(async (tx) => {
      // `<%` uses this threshold. SET LOCAL lasts only for this transaction, so pooled connections are not changed.
      if (fuzzy) await tx.execute(sql.raw(`SET LOCAL pg_trgm.word_similarity_threshold = ${FUZZY_THRESHOLD}`));
      return tx
        .select()
        .from(events)
        .where(
          and(
            inArray(events.status, FINDABLE),
            or(
              substring,
              codeLike ? sql`${events.code} LIKE ${codeLike}` : undefined,
              fuzzy ? sql`(${term} <% ${events.name} OR ${term} <% ${events.place})` : undefined,
            ),
          ),
        )
        .orderBy(
          sql`${events.code} = ${code} DESC`,
          sql`${substring} DESC`,
          ...(fuzzy ? [sql`${closeness} DESC`] : []),
          asc(events.startsAt),
        )
        .limit(SEARCH_RESULTS);
    });
    return this.summaries(rows);
  }

  /**
   * `GET /events/discover`. Candidates: findable events this person neither hosts nor is in (Redis knows the
   * bookings first). Reasons and order come from `rankDiscover` in @equeue/domain. The location is only used here.
   */
  async discover(userId: string, ip: string, query: DiscoverQuery, nowMs = Date.now()): Promise<DiscoverEvent[]> {
    await this.hitLimits(userId, ip);
    const here = query.lat !== undefined && query.lng !== undefined ? { lat: query.lat, lng: query.lng } : null;
    const rows = await this.handle.db
      .select()
      .from(events)
      .where(and(inArray(events.status, FINDABLE), ne(events.hostId, userId)))
      .orderBy(asc(events.startsAt))
      .limit(DISCOVER_CANDIDATES);
    const ids = rows.map((row) => row.id);
    const [sizes, mine] = await Promise.all([this.queue.queueSizes(ids), this.queue.activeBookingIds(ids, userId)]);

    const candidates = rows.flatMap((row, i) => {
      if (mine[i]) return [];
      const size = sizes[i];
      const summary = toSummary(row, size);
      return [
        {
          summary,
          status: row.status,
          inQueue: summary.inQueue,
          startsAtMs: row.startsAt.getTime(),
          queueOpensAtMs: row.queueOpensAt?.getTime() ?? null,
          distanceKm: here && row.lat !== null && row.lng !== null ? distanceKm(here, { lat: row.lat, lng: row.lng }) : null,
        },
      ];
    });
    return rankDiscover(candidates, nowMs).map((c) => ({
      ...c.summary,
      reason: c.reason,
      ...(c.reason === 'nearby' && c.distanceKm !== null && { distanceKm: Math.round(c.distanceKm * 10) / 10 }),
    }));
  }

  private async hitLimits(userId: string, ip: string) {
    await this.limits.hit(`search:user:${userId}`, SEARCH_LIMITS.perUser);
    await this.limits.hit(`search:ip:${ip}`, SEARCH_LIMITS.perIp);
  }

  private async summaries(rows: Event[]): Promise<EventSummary[]> {
    const sizes = await this.queue.queueSizes(rows.map((row) => row.id));
    return rows.map((row, i) => toSummary(row, sizes[i]));
  }
}
