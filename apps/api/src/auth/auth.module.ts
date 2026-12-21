import './authentication-types.js';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthenticationModule } from '@nestjs/authentication';
import type { Env } from '../config/env.js';
import { UsersModule } from '../users/users.module.js';
import { trustedWebOrigins } from '../config/trusted-origins.js';
import { AuthController } from './auth.controller.js';
import { ConsoleEmailSender, EmailSender, ResendEmailSender } from './email.sender.js';
import { OtpService } from './otp.service.js';
import { SessionAuth } from './session-auth.provider.js';
import { PostgresSessionStore } from './session.store.js';
import { ConsoleSmsProvider, SmsProvider } from './sms.provider.js';

/**
 * OTP sign-in by phone (SMS) or email with server sessions in Postgres. Importing `AuthenticationModule` adds a global guard: every
 * route needs a session unless it is marked `@Public()`.
 */
@Module({
  imports: [
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        session: {
          // Signing in costs an SMS or email, so sessions last: 30 days at most, ended after 14 days without a visit.
          absoluteTtl: '30d',
          idleTtl: '14d',
          // Production: `__Host-sid`, Secure. Locally: plain `sid`, so phones on the LAN (http://192.168…) work too.
          cookie: { secure: config.get('NODE_ENV', { infer: true }) === 'production' },
          // The web app calls the API through its own /api proxy; these origins may still sign in and send writes.
          // In development, this computer's LAN addresses too, so phones on the same Wi-Fi can sign in.
          trustedOrigins: trustedWebOrigins(config.get('WEB_ORIGINS', { infer: true }), config.get('NODE_ENV', { infer: true })),
          metadata: (request) => ({ userAgent: request.headers['user-agent'] ?? null }),
        },
      }),
    }),
    UsersModule,
  ],
  controllers: [AuthController],
  providers: [
    PostgresSessionStore,
    SessionAuth,
    OtpService,
    { provide: SmsProvider, useClass: ConsoleSmsProvider },
    {
      // Resend when a key is configured (always in production: env validation requires it), else the console.
      provide: EmailSender,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        config.get('RESEND_API_KEY', { infer: true }) ? new ResendEmailSender(config) : new ConsoleEmailSender(config),
    },
  ],
})
export class AuthModule {}
