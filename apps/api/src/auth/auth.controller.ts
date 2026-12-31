import { Body, Controller, Headers, HttpCode, Inject, Ip, Post } from '@nestjs/common';
import { CurrentSession, Public, type SessionRecord, SessionService, SignInService } from '@nestjs/authentication';
import {
  ApiNoContentResponse,
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  type AppSession,
  type Me,
  type SendOtpRequest,
  SendOtpRequestSchema,
  type SendOtpResponse,
  type VerifyOtpRequest,
  VerifyOtpRequestSchema,
} from '@equeue/contracts';
import type { User } from '@equeue/db';
import { toMe, UsersService } from '../users/users.service.js';
import { OtpService } from './otp.service.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    @Inject(OtpService) private readonly otp: OtpService,
    @Inject(UsersService) private readonly users: UsersService,
    @Inject(SignInService) private readonly signIn: SignInService,
    @Inject(SessionService) private readonly sessions: SessionService,
  ) {}

  @Public()
  @Post('otp/send')
  @HttpCode(200)
  @ApiOkResponse({ description: 'SendOtpResponse { resendAfterSec, expiresInSec }: the code is emailed' })
  @ApiTooManyRequestsResponse({ description: 'RESEND_TOO_SOON or RATE_LIMITED, with retryAfterSec' })
  @ApiServiceUnavailableResponse({ description: 'SEND_FAILED' })
  send(@Body({ schema: SendOtpRequestSchema }) body: SendOtpRequest, @Ip() ip: string): Promise<SendOtpResponse> {
    return this.otp.send(body.email, ip);
  }

  /** Right code: creates the user on first sign-in, starts a session (Set-Cookie) and answers with Me. */
  @Public()
  @Post('otp/verify')
  @HttpCode(200)
  @ApiOkResponse({ description: 'Me, plus the session cookie. name is null for a new user: ask for it next.' })
  @ApiUnauthorizedResponse({ description: 'OTP_INVALID (with triesLeft) or OTP_EXPIRED' })
  @ApiTooManyRequestsResponse({ description: 'OTP_TOO_MANY_TRIES or RATE_LIMITED' })
  async verify(@Body({ schema: VerifyOtpRequestSchema }) body: VerifyOtpRequest, @Ip() ip: string): Promise<Me> {
    const user = await this.checkCode(body, ip);
    await this.signIn.signIn(user.id, { method: 'otp' });
    return toMe(user);
  }

  /**
   * The same for the phone app: the session's token goes in the body and no cookie is set. A route of its own, so the
   * web's answer never carries a token that a script on the page could read.
   */
  @Public()
  @Post('app/verify')
  @HttpCode(200)
  @ApiOkResponse({ description: 'AppSession { token, me }: send the token as `Authorization: Bearer`' })
  @ApiUnauthorizedResponse({ description: 'OTP_INVALID (with triesLeft) or OTP_EXPIRED' })
  @ApiTooManyRequestsResponse({ description: 'OTP_TOO_MANY_TRIES or RATE_LIMITED' })
  async verifyApp(
    @Body({ schema: VerifyOtpRequestSchema }) body: VerifyOtpRequest,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ): Promise<AppSession> {
    const user = await this.checkCode(body, ip);
    const { token } = await this.sessions.create(user.id, { metadata: { userAgent: userAgent ?? null, client: 'app' } });
    return { token, me: toMe(user) };
  }

  /** Ends the session this request came with: the browser's (and clears its cookie) or the phone app's. */
  @Post('logout')
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'Signed out' })
  async logout(@CurrentSession() session: SessionRecord): Promise<void> {
    // signOut() only knows the cookie; revoke() ends an app session, and does nothing if signOut() already ended it.
    await this.signIn.signOut();
    await this.sessions.revoke(session.id, { userId: session.userId });
  }

  /** Throws unless the code is right; creates the user on their first sign-in. */
  private async checkCode({ email, code }: VerifyOtpRequest, ip: string): Promise<User> {
    await this.otp.verify(email, code, ip);
    return this.users.upsertVerified(email);
  }
}
