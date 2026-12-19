import './authentication-types.js';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthenticationModule } from '@nestjs/authentication';
import type { Env } from '../config/env.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { OtpService } from './otp.service.js';
import { SessionAuth } from './session-auth.provider.js';
import { PostgresSessionStore } from './session.store.js';
import { ConsoleSmsProvider, SmsProvider } from './sms.provider.js';

/**
 * Phone OTP sign-in with server sessions in Postgres. Importing `AuthenticationModule` adds a global guard: every
 * route needs a session unless it is marked `@Public()`.
 */
@Module({
  imports: [
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        session: {
          // Signing in costs an SMS, so sessions last: 30 days at most, ended after 14 days without a visit.
          absoluteTtl: '30d',
          idleTtl: '14d',
          // Production: `__Host-sid`, Secure. Locally: plain `sid`, so phones on the LAN (http://192.168…) work too.
          cookie: { secure: config.get('NODE_ENV', { infer: true }) === 'production' },
          // The web app calls the API through its own /api proxy; these origins may still sign in and send writes.
          trustedOrigins: config.get('WEB_ORIGINS', { infer: true }),
          metadata: (request) => ({ userAgent: request.headers['user-agent'] ?? null }),
        },
      }),
    }),
    UsersModule,
  ],
  controllers: [AuthController],
  providers: [PostgresSessionStore, SessionAuth, OtpService, { provide: SmsProvider, useClass: ConsoleSmsProvider }],
})
export class AuthModule {}
