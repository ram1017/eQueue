import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { apiError } from '../common/api-error.js';
import { RedisService } from './redis.service.js';

/**
 * Counts hits per key in fixed windows, in Redis so every API instance shares the counts.
 * Atomic: the first hit of a window sets its expiry in the same script, so a crash cannot leave a key without one.
 */
const HIT_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return { count, redis.call('TTL', KEYS[1]) }
`;

export interface RateLimit {
  max: number;
  windowSeconds: number;
}

@Injectable()
export class RateLimitService {
  constructor(@Inject(RedisService) private readonly redis: RedisService) {}

  /**
   * Counts one hit on `rl:{key}`; throws 429 RATE_LIMITED (with `retryAfterSec`) once it is over `limit.max`.
   * Keys name the action and the subject, e.g. `otp-send:phone:+919876543210`, `otp-send:ip:203.0.113.7`.
   */
  async hit(key: string, limit: RateLimit): Promise<void> {
    const [count, ttl] = (await this.redis.client.eval(HIT_SCRIPT, 1, `rl:${key}`, limit.windowSeconds)) as [number, number];
    if (count > limit.max) {
      throw apiError(HttpStatus.TOO_MANY_REQUESTS, 'RATE_LIMITED', 'Too many attempts. Try again later.', {
        retryAfterSec: Math.max(ttl, 1),
      });
    }
  }

  /**
   * Throws 429 when `rl:{key}` is already at `limit.max`, without counting a hit. For limits counted only on some
   * outcomes (e.g. wrong event codes): check first, so a request over the limit learns nothing, then `hit` on that outcome.
   */
  async assertUnder(key: string, limit: RateLimit): Promise<void> {
    const [count, ttl] = await Promise.all([this.redis.client.get(`rl:${key}`), this.redis.client.ttl(`rl:${key}`)]);
    if (Number(count ?? 0) >= limit.max) {
      throw apiError(HttpStatus.TOO_MANY_REQUESTS, 'RATE_LIMITED', 'Too many attempts. Try again later.', {
        retryAfterSec: Math.max(ttl, 1),
      });
    }
  }
}
