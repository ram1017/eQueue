import { Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { createObserveModule } from '@nestjs/observe';
import { AuthModule } from './auth/auth.module.js';
import { BookingsModule } from './bookings/bookings.module.js';
import { ConsoleModule } from './console/console.module.js';
import { LiveModule } from './live/live.module.js';
import { ApiExceptionFilter } from './common/api-exception.filter.js';
import { validateEnv } from './config/env.js';
import { DatabaseModule } from './database/database.module.js';
import { EventsModule } from './events/events.module.js';
import { HealthModule } from './health/health.module.js';
import { RedisModule } from './redis/redis.module.js';
import { UsersModule } from './users/users.module.js';
import { VisitorModule } from './visitor/visitor.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    // NestJS Observe (hosted tracing and errors). Off outside production, where it needs no keys; never pass fake
    // keys. To link it: `npx @nestjs/observe link`, which writes OBSERVE_APP_KEY and OBSERVE_APP_SECRET to .env.
    ObserveModule.forRoot({
      enabled: process.env.NODE_ENV === 'production',
      appKey: process.env.OBSERVE_APP_KEY ?? '',
      appSecret: process.env.OBSERVE_APP_SECRET ?? '',
      serviceId: 'api',
      http: { ignore: ['/health', '/ready'] },
    }),
    // Reads apps/api/.env first, then the repo root .env; real environment variables win over both.
    ConfigModule.forRoot({ isGlobal: true, cache: true, envFilePath: ['.env', '../../.env'], validate: validateEnv }),
    DatabaseModule,
    RedisModule,
    // Adds the global guard: every route needs a session unless marked @Public().
    AuthModule,
    UsersModule,
    EventsModule,
    VisitorModule,
    BookingsModule,
    ConsoleModule,
    LiveModule,
    HealthModule,
  ],
  providers: [
    // Validates every @Body/@Param/@Query that declares a zod `schema`, answering 400 with the field errors.
    { provide: APP_PIPE, useClass: StandardSchemaValidationPipe },
    // Every error leaves as { statusCode, code, message }.
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class AppModule {}
