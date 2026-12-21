import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module.js';
import { QueueModule } from '../queue/queue.module.js';
import { LiveController } from './live.controller.js';
import { LiveService } from './live.service.js';

/** F4: live position and wait for the tracker, over Server-Sent Events fed by Redis pub/sub. */
@Module({
  imports: [BookingsModule, QueueModule],
  controllers: [LiveController],
  providers: [LiveService],
})
export class LiveModule {}
