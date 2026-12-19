import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { createObserveModule } from '@nestjs/observe';
import { validateEnv } from './config/env.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './health/health.module.js';
import { RedisModule } from './redis/redis.module.js';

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
    HealthModule,
  ],
})
export class AppModule {}
