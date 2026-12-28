import { Body, Controller, Get, HttpCode, Inject, Ip, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import {
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import {
  type BookingSummary,
  type JoinQueueRequest,
  JoinQueueRequestSchema,
  type MyBookingsQuery,
  MyBookingsQuerySchema,
} from '@equeue/contracts';
import type { User } from '@equeue/db';
import { BookingsService } from './bookings.service.js';

/** The visitor's side of a queue: join by code (F3), read the booking, leave it (F6). */
@ApiTags('bookings')
@ApiUnauthorizedResponse({ description: 'No session' })
@Controller()
export class BookingsController {
  constructor(@Inject(BookingsService) private readonly bookings: BookingsService) {}

  @Post('events/by-code/:code/bookings')
  @HttpCode(201)
  @ApiCreatedResponse({ description: 'BookingSummary: you are in the line; `ahead` is the parties before you' })
  @ApiNotFoundResponse({ description: 'EVENT_NOT_FOUND: no event has this code' })
  @ApiConflictResponse({ description: 'EVENT_NOT_OPEN, or ALREADY_IN_QUEUE (with your bookingId)' })
  @ApiUnprocessableEntityResponse({ description: "PARTY_TOO_LARGE: over the event's group size" })
  @ApiTooManyRequestsResponse({ description: 'RATE_LIMITED' })
  join(
    @CurrentUser() user: User,
    @Param('code') code: string,
    @Body({ schema: JoinQueueRequestSchema }) body: JoinQueueRequest,
    @Ip() ip: string,
  ): Promise<BookingSummary> {
    return this.bookings.join(user.id, code, body.partySize, ip);
  }

  @Get('bookings/:id')
  @ApiOkResponse({ description: 'BookingSummary with the live position while active' })
  @ApiNotFoundResponse({ description: 'BOOKING_NOT_FOUND: no such booking, or not yours' })
  one(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<BookingSummary> {
    return this.bookings.getOne(user.id, id);
  }

  @Post('bookings/:id/leave')
  @HttpCode(200)
  @ApiOkResponse({ description: 'BookingSummary, now left: your place is given up and you may join again' })
  @ApiNotFoundResponse({ description: 'BOOKING_NOT_FOUND: no such booking, or not yours' })
  @ApiConflictResponse({ description: 'BOOKING_NOT_ACTIVE: already served, left or ended' })
  leave(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<BookingSummary> {
    return this.bookings.leave(user.id, id);
  }

  @Get('me/bookings')
  @ApiOkResponse({ description: 'BookingSummary[]: upcoming (active) or past (finished)' })
  mine(@CurrentUser() user: User, @Query({ schema: MyBookingsQuerySchema }) query: MyBookingsQuery): Promise<BookingSummary[]> {
    return this.bookings.listMine(user.id, query.tab);
  }
}
