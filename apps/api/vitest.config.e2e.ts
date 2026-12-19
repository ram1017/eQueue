import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Real Postgres and Redis from infra/docker-compose.yml. Redis database 15 is the tests' own: auth.e2e-spec
    // empties it, so dev data in database 0 is never touched. These values win over .env.
    env: {
      NODE_ENV: 'test',
      REDIS_URL: process.env.TEST_REDIS_URL ?? 'redis://localhost:6379/15',
      AUTH_SECRET: 'test-secret-that-is-at-least-32-characters',
    },
  },
});
