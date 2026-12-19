import { Inject, Injectable } from '@nestjs/common';
import type { DependencyState, Readiness } from '@equeue/contracts';
import type { DbHandle } from '@equeue/db';
import { DB_HANDLE } from '../database/database.module.js';
import { RedisService } from '../redis/redis.service.js';

/** A dependency that has not answered within this time counts as down, so /ready never hangs. */
export const PROBE_TIMEOUT_MS = 1500;

@Injectable()
export class HealthService {
  constructor(
    @Inject(DB_HANDLE) private readonly db: Pick<DbHandle, 'ping'>,
    @Inject(RedisService) private readonly redis: Pick<RedisService, 'ping'>,
  ) {}

  /** Pings Postgres and Redis at the same time. */
  async readiness(): Promise<Readiness> {
    const [postgres, redis] = await Promise.all([probe(() => this.db.ping()), probe(() => this.redis.ping())]);
    return { status: postgres === 'up' && redis === 'up' ? 'ok' : 'degraded', postgres, redis };
  }
}

async function probe(ping: () => Promise<void>): Promise<DependencyState> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timed out')), PROBE_TIMEOUT_MS);
  });
  try {
    await Promise.race([ping(), timeout]);
    return 'up';
  } catch {
    return 'down';
  } finally {
    clearTimeout(timer);
  }
}
