import { Controller, Delete, Get, Inject, Ip, Param, ParseUUIDPipe, Put, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import {
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  type DiscoverEvent,
  type DiscoverQuery,
  DiscoverQuerySchema,
  type EventPage,
  type EventSearchQuery,
  EventSearchQuerySchema,
  type EventSummary,
  type NotifyResponse,
} from '@equeue/contracts';
import type { User } from '@equeue/db';
import { DiscoveryService } from './discovery.service.js';
import { VisitorService } from './visitor.service.js';

/** What a visitor sees of an event (F3), and finding events (F7). Signed in, like every route: identity is what makes limits fair. */
@ApiTags('visitor')
@ApiUnauthorizedResponse({ description: 'No session' })
@Controller()
export class VisitorController {
  constructor(
    @Inject(VisitorService) private readonly visitor: VisitorService,
    @Inject(DiscoveryService) private readonly discovery: DiscoveryService,
  ) {}

  @Get('events')
  @ApiOkResponse({ description: 'EventList: name or place contains q, or the code starts with it; open events when q is empty' })
  @ApiTooManyRequestsResponse({ description: 'RATE_LIMITED' })
  search(
    @CurrentUser() user: User,
    @Query({ schema: EventSearchQuerySchema }) query: EventSearchQuery,
    @Ip() ip: string,
  ): Promise<EventSummary[]> {
    return this.discovery.search(user.id, ip, query.q);
  }

  @Get('events/discover')
  @ApiOkResponse({ description: 'DiscoverList: nearby (with lat/lng), trending and opening soon, best first' })
  @ApiTooManyRequestsResponse({ description: 'RATE_LIMITED' })
  discover(
    @CurrentUser() user: User,
    @Query({ schema: DiscoverQuerySchema }) query: DiscoverQuery,
    @Ip() ip: string,
  ): Promise<DiscoverEvent[]> {
    return this.discovery.discover(user.id, ip, query);
  }

  @Get('events/by-code/:code')
  @ApiOkResponse({ description: 'EventPage: the event, people waiting, your booking and Notify me setting' })
  @ApiNotFoundResponse({ description: 'EVENT_NOT_FOUND: no event has this code (drafts included)' })
  @ApiTooManyRequestsResponse({ description: 'RATE_LIMITED: too many lookups, or too many wrong codes' })
  page(@CurrentUser() user: User, @Param('code') code: string, @Ip() ip: string): Promise<EventPage> {
    return this.visitor.eventPage(user.id, code, ip);
  }

  @Put('events/:id/notify')
  @ApiOkResponse({ description: 'NotifyResponse { notify: true }' })
  @ApiNotFoundResponse({ description: 'EVENT_NOT_FOUND' })
  @ApiConflictResponse({
    description: 'NOTIFY_NOT_ALLOWED (the queue is already open, or the event is over), NOTIFY_EMAIL_REQUIRED (set one first)',
  })
  async notifyOn(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<NotifyResponse> {
    return { notify: await this.visitor.notifyOn(user, id) };
  }

  @Delete('events/:id/notify')
  @ApiOkResponse({ description: 'NotifyResponse { notify: false }' })
  async notifyOff(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<NotifyResponse> {
    return { notify: await this.visitor.notifyOff(user.id, id) };
  }

  @Get('me/notify')
  @ApiOkResponse({ description: 'EventList: events you asked to hear about, not yet over' })
  notifyList(@CurrentUser() user: User): Promise<EventSummary[]> {
    return this.visitor.notifyList(user.id);
  }
}
