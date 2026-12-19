import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import {
  generateOtp,
  OTP_MAX_TRIES,
  OTP_RESEND_SECONDS,
  OTP_SEND_LIMITS,
  OTP_TTL_SECONDS,
  OTP_VERIFY_LIMIT_PER_IP,
  redactContact,
  type Contact,
  type ContactChannel,
} from '@equeue/domain';
import { apiError } from '../common/api-error.js';
import type { Env } from '../config/env.js';
import { RateLimitService } from '../redis/rate-limit.service.js';
import { RedisService } from '../redis/redis.service.js';
import { EmailSender } from './email.sender.js';
import { SmsProvider } from './sms.provider.js';

/**
 * Counts one try and returns the stored hash, atomically, so two parallel guesses both count.
 * KEYS[1] = otp:{channel}:{address}. Returns nil when there is no code (expired, used or never sent).
 */
const TAKE_TRY_SCRIPT = `
if redis.call('EXISTS', KEYS[1]) == 0 then return nil end
local tries = redis.call('HINCRBY', KEYS[1], 'tries', 1)
return { redis.call('HGET', KEYS[1], 'hash'), tries }
`;

/**
 * Sign-in codes for a phone (sent by SMS) or an email address (sent by email). One Redis hash per contact,
 * `otp:{channel}:{address}` = { hash, tries, sentAt }, gone after 5 minutes. Only an HMAC of the code is stored
 * (keyed with AUTH_SECRET), so a Redis dump does not reveal codes.
 */
@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);
  private readonly secret: string;

  constructor(
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(RateLimitService) private readonly limits: RateLimitService,
    @Inject(SmsProvider) private readonly sms: SmsProvider,
    @Inject(EmailSender) private readonly email: EmailSender,
    @Inject(ConfigService) config: ConfigService<Env, true>,
  ) {
    this.secret = config.get('AUTH_SECRET', { infer: true });
  }

  /** Creates and sends a new code, replacing any earlier one. */
  async send(
    contact: Contact,
    ip: string,
  ): Promise<{ channel: ContactChannel; resendAfterSec: number; expiresInSec: number }> {
    const key = otpKey(contact);
    // The resend gate comes first, so tapping "resend" early does not use up the hourly limit.
    const sentAt = Number(await this.redis.client.hget(key, 'sentAt'));
    const waited = (Date.now() - sentAt) / 1000;
    if (sentAt && waited < OTP_RESEND_SECONDS) {
      throw apiError(HttpStatus.TOO_MANY_REQUESTS, 'RESEND_TOO_SOON', 'Wait a moment before asking for a new code.', {
        retryAfterSec: Math.ceil(OTP_RESEND_SECONDS - waited),
      });
    }
    await this.limits.hit(`otp-send:${contact.channel}:${contact.address}`, OTP_SEND_LIMITS.perContact);
    await this.limits.hit(`otp-send:ip:${ip}`, OTP_SEND_LIMITS.perIp);

    const code = generateOtp(randomInt);
    await this.redis.client
      .multi()
      .del(key)
      .hset(key, { hash: this.hash(contact, code), tries: 0, sentAt: Date.now() })
      .expire(key, OTP_TTL_SECONDS)
      .exec();

    try {
      if (contact.channel === 'email') await this.email.sendOtp(contact.address, code, OTP_TTL_SECONDS);
      else await this.sms.sendOtp(contact.address, code);
    } catch (error) {
      // No usable code was delivered: drop it, so the person can ask again straight away.
      await this.redis.client.del(key);
      const reason = error instanceof Error ? error.message : 'unknown';
      this.logger.error(`Code to ${redactContact(contact)} by ${contact.channel} failed: ${reason}`);
      throw apiError(HttpStatus.SERVICE_UNAVAILABLE, 'SEND_FAILED', 'We could not send the code. Try again shortly.');
    }
    return { channel: contact.channel, resendAfterSec: OTP_RESEND_SECONDS, expiresInSec: OTP_TTL_SECONDS };
  }

  /**
   * Checks a code. Resolves when it is right, and the code is then used up (a second verify with it fails).
   * Throws OTP_EXPIRED, OTP_TOO_MANY_TRIES or OTP_INVALID (with `triesLeft`) otherwise.
   */
  async verify(contact: Contact, code: string, ip: string): Promise<void> {
    await this.limits.hit(`otp-verify:ip:${ip}`, OTP_VERIFY_LIMIT_PER_IP);
    const key = otpKey(contact);
    const taken = (await this.redis.client.eval(TAKE_TRY_SCRIPT, 1, key)) as [string, number] | null;
    if (!taken) throw expired();

    const [storedHash, tries] = taken;
    if (tries > OTP_MAX_TRIES) {
      throw apiError(HttpStatus.TOO_MANY_REQUESTS, 'OTP_TOO_MANY_TRIES', 'Too many wrong codes. Ask for a new one.');
    }
    if (!sameHash(storedHash, this.hash(contact, code))) {
      throw apiError(HttpStatus.UNAUTHORIZED, 'OTP_INVALID', 'That code is not right.', {
        triesLeft: OTP_MAX_TRIES - tries,
      });
    }
    // Only the request that deletes the key wins: two parallel verifies with the right code sign in once.
    if ((await this.redis.client.del(key)) === 0) throw expired();
  }

  private hash(contact: Contact, code: string): string {
    return createHmac('sha256', this.secret).update(`${contact.channel}:${contact.address}:${code}`).digest('hex');
  }
}

export function otpKey(contact: Contact): string {
  return `otp:${contact.channel}:${contact.address}`;
}

function expired() {
  return apiError(HttpStatus.UNAUTHORIZED, 'OTP_EXPIRED', 'This code has expired or was already used. Ask for a new one.');
}

/** Constant-time comparison: how long it takes does not reveal how many characters matched. */
function sameHash(a: string, b: string): boolean {
  const left = Buffer.from(a, 'hex');
  const right = Buffer.from(b, 'hex');
  return left.length === right.length && timingSafeEqual(left, right);
}
