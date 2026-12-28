import { Inject, Module, OnApplicationShutdown } from '@nestjs/common';
import { createDb, type DbHandle } from '@equeue/db';
import { loadWorkerEnv } from './config.js';
import { DB_HANDLE, WORKER_POOL_SIZE } from './database.js';
import { AlertEmailSender, ConsoleAlertEmailSender, ResendAlertEmailSender } from './email/alert-email.sender.js';
import { BookingStatusHandler } from './handlers/booking-status.js';
import { EventClosedHandler } from './handlers/event-closed.js';
import { NotifyQueueOpenHandler, WEB_URL } from './handlers/notify-queue-open.js';
import { PersistBookingHandler } from './handlers/persist-booking.js';

const HANDLERS = [PersistBookingHandler, BookingStatusHandler, EventClosedHandler, NotifyQueueOpenHandler];

/** The worker: no HTTP server, only job handlers. `main.ts` (local) and `lambda.ts` (AWS) both start this module. */
@Module({
  providers: [
    { provide: DB_HANDLE, useFactory: (): DbHandle => createDb(loadWorkerEnv().DATABASE_URL, { maxConnections: WORKER_POOL_SIZE }) },
    {
      provide: AlertEmailSender,
      useFactory: (): AlertEmailSender => {
        const env = loadWorkerEnv();
        // Without a key: printed. The config refuses production without one.
        return env.RESEND_API_KEY ? new ResendAlertEmailSender(env.RESEND_API_KEY, env.EMAIL_FROM) : new ConsoleAlertEmailSender();
      },
    },
    { provide: WEB_URL, useFactory: () => loadWorkerEnv().WEB_URL },
    ...HANDLERS,
  ],
  exports: HANDLERS,
})
export class AppModule implements OnApplicationShutdown {
  constructor(@Inject(DB_HANDLE) private readonly db: DbHandle) {}

  async onApplicationShutdown(): Promise<void> {
    await this.db.close();
  }
}
