import { Body, Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  type CreateEventRequest,
  CreateEventRequestSchema,
  type EventSummary,
  type HostEvent,
  type UpdateEventRequest,
  UpdateEventRequestSchema,
} from '@equeue/contracts';
import type { User } from '@equeue/db';
import { EventsService } from './events.service.js';

/** The host's side of events (F2). Any signed-in person can host: there is no separate host sign-up. */
@ApiTags('events')
@ApiUnauthorizedResponse({ description: 'No session' })
@Controller()
export class EventsController {
  constructor(@Inject(EventsService) private readonly events: EventsService) {}

  @Post('events')
  @HttpCode(201)
  @ApiCreatedResponse({ description: 'EventSummary with the new code. intent=draft stays hidden; publish opens now or saves for later.' })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED or STARTS_IN_PAST' })
  create(@CurrentUser() user: User, @Body({ schema: CreateEventRequestSchema }) body: CreateEventRequest): Promise<EventSummary> {
    return this.events.create(user.id, body);
  }

  @Put('events/:id')
  @ApiOkResponse({ description: 'HostEvent: the draft as saved (or published, with intent=publish)' })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED or STARTS_IN_PAST' })
  @ApiNotFoundResponse({ description: 'EVENT_NOT_FOUND: no such event, or not yours' })
  @ApiConflictResponse({ description: 'NOT_A_DRAFT: only drafts can be edited' })
  update(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: UpdateEventRequestSchema }) body: UpdateEventRequest,
  ): Promise<HostEvent> {
    return this.events.updateDraft(user.id, id, body);
  }

  @Post('events/:id/start')
  @HttpCode(200)
  @ApiOkResponse({ description: 'HostEvent: now live; Next calls people one by one' })
  @ApiNotFoundResponse({ description: 'EVENT_NOT_FOUND: no such event, or not yours' })
  @ApiConflictResponse({ description: 'INVALID_TRANSITION: only a queued (open) event can be started' })
  start(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<HostEvent> {
    return this.events.start(user.id, id);
  }

  @Post('events/:id/next')
  @HttpCode(200)
  @ApiOkResponse({ description: 'HostEvent: the party served is done, the first in line is called (nowServing)' })
  @ApiNotFoundResponse({ description: 'EVENT_NOT_FOUND: no such event, or not yours' })
  @ApiConflictResponse({ description: 'INVALID_TRANSITION (not live) or QUEUE_EMPTY (nobody to serve or call)' })
  next(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<HostEvent> {
    return this.events.next(user.id, id);
  }

  @Get('me/events')
  @ApiOkResponse({ description: 'EventList: your events, drafts included, soonest first' })
  mine(@CurrentUser() user: User): Promise<EventSummary[]> {
    return this.events.listForHost(user.id);
  }

  @Get('me/events/:id')
  @ApiOkResponse({ description: 'HostEvent: details for the host console, with the first 100 waiting and nowServing' })
  @ApiNotFoundResponse({ description: 'EVENT_NOT_FOUND: no such event, or not yours' })
  one(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<HostEvent> {
    return this.events.getForHost(user.id, id);
  }
}
