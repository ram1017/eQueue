import { Body, Controller, Get, Inject, Put } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiOkResponse, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import {
  type Me,
  type MeStats,
  type UpdateMeRequest,
  UpdateMeRequestSchema,
  type UpdateNotifyEmailRequest,
  UpdateNotifyEmailRequestSchema,
} from '@equeue/contracts';
import type { User } from '@equeue/db';
import { toMe, UsersService } from './users.service.js';

/** The signed-in person. Every route here needs a session (the global guard answers 401 otherwise). */
@ApiTags('me')
@ApiUnauthorizedResponse({ description: 'No session: sign in with /auth/otp/verify' })
@Controller('me')
export class UsersController {
  constructor(@Inject(UsersService) private readonly users: UsersService) {}

  @Get()
  @ApiOkResponse({ description: 'Me { id, name (null until set), verified, notifyEmail }' })
  me(@CurrentUser() user: User): Me {
    return toMe(user);
  }

  @Get('stats')
  @ApiOkResponse({ description: 'MeStats { bookings, attended, noShows, hosted }' })
  stats(@CurrentUser() user: User): Promise<MeStats> {
    return this.users.stats(user.id);
  }

  @Put()
  @ApiOkResponse({ description: 'The updated Me' })
  async update(@CurrentUser() user: User, @Body({ schema: UpdateMeRequestSchema }) body: UpdateMeRequest): Promise<Me> {
    return toMe(await this.users.setName(user.id, body.name));
  }

  @Put('notify-email')
  @ApiOkResponse({ description: 'The updated Me: alerts go to this email from now on' })
  async notifyEmail(
    @CurrentUser() user: User,
    @Body({ schema: UpdateNotifyEmailRequestSchema }) body: UpdateNotifyEmailRequest,
  ): Promise<Me> {
    return toMe(await this.users.setNotifyEmail(user.id, body.email));
  }
}
