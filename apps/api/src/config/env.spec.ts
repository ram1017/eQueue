import { validateEnv } from './env.js';

const valid = {
  DATABASE_URL: 'postgres://equeue:equeue@localhost:5432/equeue',
  REDIS_URL: 'redis://localhost:6379',
  AUTH_SECRET: 'x'.repeat(32),
};

const sqs = (name: string) => `https://sqs.ap-south-1.amazonaws.com/123456789012/${name}`;
const REAL_QUEUES = {
  SQS_PERSIST_BOOKING_URL: sqs('persist-booking'),
  SQS_BOOKING_STATUS_URL: sqs('booking-status'),
  SQS_EVENT_CLOSED_URL: sqs('event-closed'),
  SQS_NOTIFY_QUEUE_OPEN_URL: sqs('notify-queue-open'),
};

describe('validateEnv', () => {
  it('accepts the minimum and fills defaults', () => {
    expect(validateEnv(valid)).toEqual({
      ...valid,
      NODE_ENV: 'development',
      PORT: 4000,
      WEB_ORIGINS: ['http://localhost:3000'],
      EMAIL_FROM: 'eQueue <onboarding@resend.dev>',
      SQS_PERSIST_BOOKING_URL: 'http://localhost:9324/000000000000/persist-booking',
      SQS_BOOKING_STATUS_URL: 'http://localhost:9324/000000000000/booking-status',
      SQS_EVENT_CLOSED_URL: 'http://localhost:9324/000000000000/event-closed',
      SQS_NOTIFY_QUEUE_OPEN_URL: 'http://localhost:9324/000000000000/notify-queue-open',
      AWS_REGION: 'ap-south-1',
    });
  });

  it('refuses every local SQS queue in production, naming each one', () => {
    const production = { ...valid, NODE_ENV: 'production', RESEND_API_KEY: 're_x', EMAIL_FROM: 'eQueue <no-reply@equeue.in>' };
    expect(() => validateEnv(production)).toThrow(
      /SQS_PERSIST_BOOKING_URL[\s\S]*SQS_BOOKING_STATUS_URL[\s\S]*SQS_EVENT_CLOSED_URL[\s\S]*SQS_NOTIFY_QUEUE_OPEN_URL/,
    );
    // Only the one left at its local default is named.
    const { SQS_EVENT_CLOSED_URL: _left, ...allButOne } = REAL_QUEUES;
    expect(() => validateEnv({ ...production, ...allButOne })).toThrow(/^(?![\s\S]*SQS_BOOKING_STATUS_URL)[\s\S]*SQS_EVENT_CLOSED_URL/);
  });

  it('turns PORT text into a number', () => {
    expect(validateEnv({ ...valid, PORT: '4100' }).PORT).toBe(4100);
  });

  it('drops variables it does not know', () => {
    expect(validateEnv({ ...valid, SOMETHING_ELSE: 'x' })).not.toHaveProperty('SOMETHING_ELSE');
  });

  it('names every missing variable', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL[\s\S]*REDIS_URL[\s\S]*AUTH_SECRET/);
  });

  it('splits WEB_ORIGINS on commas', () => {
    expect(validateEnv({ ...valid, WEB_ORIGINS: 'http://localhost:3000, http://192.168.1.20:3000' }).WEB_ORIGINS).toEqual([
      'http://localhost:3000',
      'http://192.168.1.20:3000',
    ]);
  });

  it('refuses a short AUTH_SECRET', () => {
    expect(() => validateEnv({ ...valid, AUTH_SECRET: 'short' })).toThrow(/AUTH_SECRET/);
  });

  it('rejects a URL with the wrong protocol', () => {
    expect(() => validateEnv({ ...valid, DATABASE_URL: 'mysql://localhost/db' })).toThrow(/DATABASE_URL/);
  });

  it('defaults EMAIL_FROM to the Resend test sender', () => {
    expect(validateEnv(valid).EMAIL_FROM).toBe('eQueue <onboarding@resend.dev>');
  });

  it('refuses a Resend key that does not start with re_', () => {
    expect(() => validateEnv({ ...valid, RESEND_API_KEY: 'abc' })).toThrow(/RESEND_API_KEY/);
  });

  it('requires a Resend key in production', () => {
    expect(() => validateEnv({ ...valid, NODE_ENV: 'production', EMAIL_FROM: 'eQueue <no-reply@equeue.in>' })).toThrow(
      /RESEND_API_KEY/,
    );
  });

  it('refuses the resend.dev test sender in production', () => {
    expect(() => validateEnv({ ...valid, NODE_ENV: 'production', RESEND_API_KEY: 're_123' })).toThrow(/EMAIL_FROM/);
  });

  it('accepts production with a key, an own-domain sender and a real queue', () => {
    const env = validateEnv({
      ...valid,
      NODE_ENV: 'production',
      RESEND_API_KEY: 're_123',
      EMAIL_FROM: 'eQueue <no-reply@equeue.in>',
      ...REAL_QUEUES,
    });
    expect(env.EMAIL_FROM).toBe('eQueue <no-reply@equeue.in>');
  });
});
