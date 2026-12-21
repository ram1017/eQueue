import { Module } from '@nestjs/common';
import { EventsModule } from '../events/events.module.js';
import { QueueModule } from '../queue/queue.module.js';
import { VisitorController } from './visitor.controller.js';
import { VisitorService } from './visitor.service.js';

/** F3: the event page behind a code, and Notify me. */
@Module({
  imports: [EventsModule, QueueModule],
  controllers: [VisitorController],
  providers: [VisitorService],
})
export class VisitorModule {}
