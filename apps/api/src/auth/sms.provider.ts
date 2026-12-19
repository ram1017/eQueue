import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { redactPhone } from '@equeue/domain';
import type { Env } from '../config/env.js';

/**
 * Sends the sign-in code. The vendor is not chosen yet (README open items), so code depends on this abstract class
 * and the module picks the implementation. A real provider throws on failure; the caller answers SEND_FAILED.
 */
export abstract class SmsProvider {
  abstract sendOtp(phoneE164: string, code: string): Promise<void>;
}

/**
 * Development only: prints the code to the API's console instead of sending an SMS. Refuses to start in production,
 * where it would leave everyone unable to sign in and put codes in the logs.
 */
@Injectable()
export class ConsoleSmsProvider extends SmsProvider {
  private readonly logger = new Logger('SMS');

  constructor(@Inject(ConfigService) config: ConfigService<Env, true>) {
    super();
    if (config.get('NODE_ENV', { infer: true }) === 'production') {
      throw new Error('ConsoleSmsProvider cannot run in production: configure a real SMS provider');
    }
  }

  sendOtp(phoneE164: string, code: string): Promise<void> {
    this.logger.warn(`[dev] sign-in code for ${redactPhone(phoneE164)}: ${code}`);
    return Promise.resolve();
  }
}
