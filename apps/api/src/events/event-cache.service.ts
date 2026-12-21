import { Inject, Injectable } from '@nestjs/common';
import { type DbHandle, type Event, eq, events } from '@equeue/db';
import { DB_HANDLE } from '../database/database.module.js';
import { RedisService } from '../redis/redis.service.js';

/** How long an event stays cached. Status changes (F5) delete the key, so the page is never stale after them. */
export const EVENT_CACHE_SECONDS = 5 * 60;

/** An event as visitors see it, cached as JSON in `event:{code}`. Dates are ISO strings. */
export interface PublicEvent {
  id: string;
  code: string;
  name: string;
  place: string;
  startsAt: string;
  queueOpensAt: string | null;
  status: Exclude<Event['status'], 'draft'>;
  minPerPerson: number | null;
  maxPartySize: number;
  description: string | null;
}

export const eventCacheKey = (code: string) => `event:${code}`;

/**
 * Events by code, read by many visitors at once (a crowd scanning one QR), so they are cached in Redis.
 * Drafts are never public: they are neither returned nor cached.
 */
@Injectable()
export class EventCacheService {
  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  /** `code` must already be normalized (upper case). `null` for unknown codes and drafts. */
  async byCode(code: string): Promise<PublicEvent | null> {
    const cached = await this.redis.client.get(eventCacheKey(code));
    if (cached) return JSON.parse(cached) as PublicEvent;
    const [row] = await this.handle.db.select().from(events).where(eq(events.code, code)).limit(1);
    if (!row || row.status === 'draft') return null;
    const event = toPublicEvent(row);
    await this.redis.client.set(eventCacheKey(code), JSON.stringify(event), 'EX', EVENT_CACHE_SECONDS);
    return event;
  }

  /** After a status change, so visitors do not see the old one for the rest of the 5 minutes. */
  async forget(code: string): Promise<void> {
    await this.redis.client.del(eventCacheKey(code));
  }
}

export function toPublicEvent(row: Event): PublicEvent {
  if (row.status === 'draft') throw new Error('Drafts are not public');
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    place: row.place,
    startsAt: row.startsAt.toISOString(),
    queueOpensAt: row.queueOpensAt?.toISOString() ?? null,
    status: row.status,
    minPerPerson: row.minPerPerson,
    maxPartySize: row.maxPartySize,
    description: row.details.description ?? null,
  };
}
