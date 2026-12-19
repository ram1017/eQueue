import { Body, Controller, HttpCode, Inject, Ip, Post } from '@nestjs/common';
import { Public, SignInService } from '@nestjs/authentication';
import {
  ApiNoContentResponse,
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  type Me,
  type SendOtpRequest,
  SendOtpRequestSchema,
  type SendOtpResponse,
  type VerifyOtpRequest,
  VerifyOtpRequestSchema,
} from '@equeue/contracts';
import { toE164 } from '@equeue/domain';
import { toMe, UsersService } from '../users/users.service.js';
import { OtpService } from './otp.service.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    @Inject(OtpService) private readonly otp: OtpService,
    @Inject(UsersService) private readonly users: UsersService,
    @Inject(SignInService) private readonly signIn: SignInService,
  ) {}

  @Public()
  @Post('otp/send')
  @HttpCode(200)
  @ApiOkResponse({ description: 'SendOtpResponse { resendAfterSec, expiresInSec }' })
  @ApiTooManyRequestsResponse({ description: 'RESEND_TOO_SOON or RATE_LIMITED, with retryAfterSec' })
  @ApiServiceUnavailableResponse({ description: 'SMS_FAILED' })
  send(@Body({ schema: SendOtpRequestSchema }) body: SendOtpRequest, @Ip() ip: string): Promise<SendOtpResponse> {
    return this.otp.send(e164(body.phone), ip);
  }

  /** Right code: creates the user on first sign-in, starts a session (Set-Cookie) and answers with Me. */
  @Public()
  @Post('otp/verify')
  @HttpCode(200)
  @ApiOkResponse({ description: 'Me, plus the session cookie. name is null for a new user: ask for it next.' })
  @ApiUnauthorizedResponse({ description: 'OTP_INVALID (with triesLeft) or OTP_EXPIRED' })
  @ApiTooManyRequestsResponse({ description: 'OTP_TOO_MANY_TRIES or RATE_LIMITED' })
  async verify(@Body({ schema: VerifyOtpRequestSchema }) body: VerifyOtpRequest, @Ip() ip: string): Promise<Me> {
    const phone = e164(body.phone);
    await this.otp.verify(phone, body.code, ip);
    const user = await this.users.upsertVerified(phone);
    await this.signIn.signIn(user.id, { method: 'otp' });
    return toMe(user);
  }

  /** Ends this browser's session and clears the cookie. */
  @Post('logout')
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'Signed out' })
  async logout(): Promise<void> {
    await this.signIn.signOut();
  }
}

/** The schema already checked the digits, so this cannot fail. */
function e164(digits: string): string {
  const phone = toE164(digits);
  if (!phone) throw new Error('PhoneSchema let an invalid phone through');
  return phone;
}
