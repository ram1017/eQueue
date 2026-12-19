import { Module } from '@nestjs/common';
import { EventsController } from './events.controller.js';
import { EventsService } from './events.service.js';

/** F2: create, edit drafts, and the host's own events. Visitor routes (by code, join) arrive in F3. */
@Module({
  controllers: [EventsController],
  providers: [EventsService],
})
export class EventsModule {}
