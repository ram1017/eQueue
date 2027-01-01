import { Body, Controller, HttpCode, Inject, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiConflictResponse, ApiNotFoundResponse, ApiOkResponse, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { type AdmitPersonRequest, AdmitPersonRequestSchema, type HostEvent } from '@equeue/contracts';
import type { User } from '@equeue/db';
import { ConsoleService } from './console.service.js';

/** The host console's buttons. Each answers 200 with the console's new HostEvent. */
@ApiTags('console')
@ApiUnauthorizedResponse({ description: 'No session' })
@ApiNotFoundResponse({ description: 'EVENT_NOT_FOUND: no such event, or not yours' })
@Controller('events/:id')
export class ConsoleController {
  constructor(@Inject(ConsoleService) private readonly console: ConsoleService) {}

  @Post('open-queue')
  @HttpCode(200)
  @ApiOkResponse({ description: 'HostEvent: the queue is open; people who tapped Notify me get an email' })
  @ApiConflictResponse({ description: 'INVALID_TRANSITION: only a saved (scheduled) event' })
  openQueue(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<HostEvent> {
    return this.console.changeStatus(user.id, id, 'openQueue');
  }

  @Post('start')
  @HttpCode(200)
  @ApiOkResponse({ description: 'HostEvent: now live; Next calls people one by one' })
  @ApiConflictResponse({ description: 'INVALID_TRANSITION: only a queued (open) event' })
  start(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<HostEvent> {
    return this.console.changeStatus(user.id, id, 'start');
  }

  @Post('pause')
  @HttpCode(200)
  @ApiOkResponse({ description: 'HostEvent: paused; people can still join, waits are hidden' })
  @ApiConflictResponse({ description: 'INVALID_TRANSITION: only a live event' })
  pause(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<HostEvent> {
    return this.console.changeStatus(user.id, id, 'pause');
  }

  @Post('resume')
  @HttpCode(200)
  @ApiOkResponse({ description: 'HostEvent: live again' })
  @ApiConflictResponse({ description: 'INVALID_TRANSITION: only a paused event' })
  resume(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<HostEvent> {
    return this.console.changeStatus(user.id, id, 'resume');
  }

  @Post('close')
  @HttpCode(200)
  @ApiOkResponse({ description: 'HostEvent: closed; everyone still in line ends as left' })
  @ApiConflictResponse({ description: 'INVALID_TRANSITION: already closed, or a draft' })
  close(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<HostEvent> {
    return this.console.changeStatus(user.id, id, 'close');
  }

  @Post('next')
  @HttpCode(200)
  @ApiOkResponse({ description: 'HostEvent: the party served is done, the first in line is called (nowServing)' })
  @ApiConflictResponse({ description: 'INVALID_TRANSITION (not live) or QUEUE_EMPTY (nobody to serve or call)' })
  next(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<HostEvent> {
    return this.console.next(user.id, id);
  }

  @Post('no-show')
  @HttpCode(200)
  @ApiOkResponse({ description: 'HostEvent: the party called did not come; Next calls the following one' })
  @ApiConflictResponse({ description: 'INVALID_TRANSITION (not live), NOBODY_CALLED, or ALREADY_ADMITTED (someone of the party is in)' })
  noShow(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<HostEvent> {
    return this.console.noShow(user.id, id);
  }

  @Post('queue/:bookingId/admit')
  @HttpCode(200)
  @ApiOkResponse({ description: 'HostEvent: that person of the party being served is in (or not, to undo)' })
  @ApiNotFoundResponse({ description: 'NOT_IN_QUEUE: the party has no such person' })
  @ApiConflictResponse({ description: 'INVALID_TRANSITION (not live) or NOBODY_CALLED (that party is not being served)' })
  admit(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
    @Body({ schema: AdmitPersonRequestSchema }) body: AdmitPersonRequest,
  ): Promise<HostEvent> {
    return this.console.admit(user.id, id, bookingId, body);
  }

  @Post('queue/:bookingId/remove')
  @HttpCode(200)
  @ApiOkResponse({ description: 'HostEvent: the party is out of the line (counted as a no-show)' })
  @ApiNotFoundResponse({ description: 'NOT_IN_QUEUE: that party is not waiting any more' })
  @ApiConflictResponse({ description: 'INVALID_TRANSITION: the queue is not running (open, live or paused)' })
  remove(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
  ): Promise<HostEvent> {
    return this.console.remove(user.id, id, bookingId);
  }
}
