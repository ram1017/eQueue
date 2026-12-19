import { ConsoleLogger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule, ObserveInstrument } from './app.module.js';
import type { Env } from './config/env.js';

async function bootstrap() {
  const production = process.env.NODE_ENV === 'production';
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
    // JSON lines in production for the log collector; readable text locally.
    logger: new ConsoleLogger({ json: production, logLevels: production ? ['log', 'warn', 'error', 'fatal'] : undefined }),
  });
  // On SIGTERM (deploys), run onApplicationShutdown hooks: close the Postgres pool and the Redis connection.
  app.enableShutdownHooks();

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
