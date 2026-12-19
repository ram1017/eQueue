import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { DB_HANDLE } from '../src/database/database.module.js';

// Needs Postgres and Redis from infra/docker-compose.yml (DATABASE_URL and REDIS_URL in .env or the shell).
describe('health (e2e)', () => {
  let app: INestApplication<App> | undefined;

  async function boot(dbOverride?: object): Promise<INestApplication<App>> {
    const builder = Test.createTestingModule({ imports: [AppModule] });
    if (dbOverride) builder.overrideProvider(DB_HANDLE).useValue(dbOverride);
    app = (await builder.compile()).createNestApplication();
    await app.init();
    return app;
  }

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it('GET /health answers 200 without checking dependencies', async () => {
    const server = (await boot()).getHttpServer();
    await request(server).get('/health').expect(200).expect({ status: 'ok' });
  });

  it('GET /ready answers 200 when Postgres and Redis are up', async () => {
    const server = (await boot()).getHttpServer();
    await request(server).get('/ready').expect(200).expect({ status: 'ok', postgres: 'up', redis: 'up' });
  });

  it('GET /ready answers 503 and names Postgres when it is down', async () => {
    const brokenDb = { ping: () => Promise.reject(new Error('connection refused')), close: () => Promise.resolve() };
    const server = (await boot(brokenDb)).getHttpServer();
    await request(server).get('/ready').expect(503).expect({ status: 'degraded', postgres: 'down', redis: 'up' });
  });
});
