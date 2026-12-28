import { ConsoleLogger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { APP_OPTIONS } from './app-options.js';
import { AppModule, ObserveInstrument } from './app.module.js';
import type { Env } from './config/env.js';

async function bootstrap() {
  const production = process.env.NODE_ENV === 'production';
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    ...APP_OPTIONS,
    instrument: ObserveInstrument,
    // JSON lines in production for the log collector; readable text locally.
    logger: new ConsoleLogger({ json: production, logLevels: production ? ['log', 'warn', 'error', 'fatal'] : undefined }),
  });
  // On SIGTERM (deploys), run onApplicationShutdown hooks: close the Postgres pool and the Redis connection.
  app.enableShutdownHooks();
  // Rate limits key on the caller's IP. Exactly one proxy sits in front of the API (the web app's /api proxy, or a
  // load balancer), so the client IP is the last X-Forwarded-For entry. Trusting more hops would let a client put
  // a made-up IP first and dodge the limits.
  app.set('trust proxy', 1);

  // OpenAPI at /docs (JSON at /docs-json). Clients are generated from it later.
  const document = () =>
    SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('eQueue API').setVersion('0.1').build());
  SwaggerModule.setup('docs', app, document);

  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const server = await app.listen(config.get('PORT', { infer: true }));
  // Keep idle connections longer than a load balancer does (AWS ALB: 60 s), or it sometimes gets a reset (502).
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
}
await bootstrap();
