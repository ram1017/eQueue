import { Inject, Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import type { Env } from '../config/env.js';

/**
 * The API's only Redis connection for commands. Later slices add the queue scripts here (or in services that use
 * `client`); controllers never touch Redis directly. Pub/sub needs its own connection and is added with F4.
 */
@Injectable()
export class RedisService implements OnApplicationShutdown {
  private readonly logger = new Logger(RedisService.name);
  readonly client: Redis;

  constructor(@Inject(ConfigService) config: ConfigService<Env, true>) {
    this.client = new Redis(config.get('REDIS_URL', { infer: true }), { maxRetriesPerRequest: 2 });
    // Without a listener ioredis prints "Unhandled error event" on every reconnect attempt.
    this.client.on('error', (error: Error) => this.logger.warn(`Redis connection: ${error.message}`));
  }

  /** One round trip, for health checks. Throws when Redis does not answer. */
  async ping(): Promise<void> {
    const reply = await this.client.ping();
    if (reply !== 'PONG') throw new Error('Redis answered PING with something other than PONG');
  }

  async onApplicationShutdown(): Promise<void> {
    // quit() waits for pending replies; when Redis is unreachable it would wait forever, so just drop the socket.
    if (this.client.status === 'ready') await this.client.quit();
    else this.client.disconnect();
  }
}
