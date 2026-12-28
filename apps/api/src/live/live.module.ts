import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module.js';
import { EventsModule } from '../events/events.module.js';
import { QueueModule } from '../queue/queue.module.js';
import { LiveController } from './live.controller.js';
import { LiveService } from './live.service.js';

/** Live position and wait for the tracker (F4) and the live host console (F5), over SSE fed by Redis pub/sub. */
@Module({
  imports: [BookingsModule, EventsModule, QueueModule],
  controllers: [LiveController],
  providers: [LiveService],
})
export class LiveModule {}
