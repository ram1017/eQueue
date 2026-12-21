import { Inject, Module, OnApplicationShutdown } from '@nestjs/common';
import { createDb, type DbHandle } from '@equeue/db';
import { loadWorkerEnv } from './config.js';
import { DB_HANDLE, WORKER_POOL_SIZE } from './database.js';
import { BookingStatusHandler } from './handlers/booking-status.js';
import { PersistBookingHandler } from './handlers/persist-booking.js';

/** The worker: no HTTP server, only job handlers. `main.ts` (local) and `lambda.ts` (AWS) both start this module. */
@Module({
  providers: [
    { provide: DB_HANDLE, useFactory: (): DbHandle => createDb(loadWorkerEnv().DATABASE_URL, { maxConnections: WORKER_POOL_SIZE }) },
    PersistBookingHandler,
    BookingStatusHandler,
  ],
  exports: [PersistBookingHandler, BookingStatusHandler],
})
export class AppModule implements OnApplicationShutdown {
  constructor(@Inject(DB_HANDLE) private readonly db: DbHandle) {}

  async onApplicationShutdown(): Promise<void> {
    await this.db.close();
  }
}
