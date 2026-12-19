import { HealthService, PROBE_TIMEOUT_MS } from './health.service.js';

const up = { ping: () => Promise.resolve() };
const down = { ping: () => Promise.reject(new Error('connection refused')) };
const hangs = { ping: () => new Promise<void>(() => {}) };

describe('HealthService.readiness', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is ok when Postgres and Redis both answer', async () => {
    await expect(new HealthService(up, up).readiness()).resolves.toEqual({ status: 'ok', postgres: 'up', redis: 'up' });
  });

  it('is degraded and names Postgres when it fails', async () => {
    await expect(new HealthService(down, up).readiness()).resolves.toEqual({
      status: 'degraded',
      postgres: 'down',
      redis: 'up',
    });
  });

  it('is degraded and names Redis when it fails', async () => {
    await expect(new HealthService(up, down).readiness()).resolves.toEqual({
      status: 'degraded',
      postgres: 'up',
      redis: 'down',
    });
  });

  it('counts a dependency that never answers as down instead of hanging', async () => {
    vi.useFakeTimers();
    const result = new HealthService(up, hangs).readiness();
    await vi.advanceTimersByTimeAsync(PROBE_TIMEOUT_MS);
    await expect(result).resolves.toEqual({ status: 'degraded', postgres: 'up', redis: 'down' });
  });
});
