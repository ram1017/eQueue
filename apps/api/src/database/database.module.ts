import { Global, Inject, Module, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createDb, type DbHandle } from '@equeue/db';
import type { Env } from '../config/env.js';

/** Injection token for the Postgres handle: `@Inject(DB_HANDLE) handle: DbHandle`, then `handle.db` for queries. */
export const DB_HANDLE = Symbol('DB_HANDLE');

/**
 * One connection pool for the whole API, shared by every module (global). The pool connects lazily,
 * so the API still starts when Postgres is down; /health then reports it.
 */
@Global()
@Module({
  providers: [
    {
      provide: DB_HANDLE,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): DbHandle => createDb(config.get('DATABASE_URL', { infer: true })),
    },
  ],
  exports: [DB_HANDLE],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(DB_HANDLE) private readonly handle: DbHandle) {}

  async onApplicationShutdown(): Promise<void> {
    await this.handle.close();
  }
}
