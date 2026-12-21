import { validateEnv } from './env.js';

const valid = {
  DATABASE_URL: 'postgres://equeue:equeue@localhost:5432/equeue',
  REDIS_URL: 'redis://localhost:6379',
  AUTH_SECRET: 'x'.repeat(32),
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
      AWS_REGION: 'ap-south-1',
    });
  });

  it('refuses the local SQS queue in production', () => {
    const production = { ...valid, NODE_ENV: 'production', RESEND_API_KEY: 're_x', EMAIL_FROM: 'eQueue <no-reply@equeue.in>' };
    expect(() => validateEnv(production)).toThrow(/SQS_PERSIST_BOOKING_URL/);
    const realQueue = 'https://sqs.ap-south-1.amazonaws.com/123456789012/persist-booking';
    expect(() => validateEnv({ ...production, SQS_PERSIST_BOOKING_URL: realQueue })).toThrow(/SQS_BOOKING_STATUS_URL/);
    const realStatusQueue = 'https://sqs.ap-south-1.amazonaws.com/123456789012/booking-status';
    const env = validateEnv({ ...production, SQS_PERSIST_BOOKING_URL: realQueue, SQS_BOOKING_STATUS_URL: realStatusQueue });
    expect(env.SQS_PERSIST_BOOKING_URL).toBe(realQueue);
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
      SQS_PERSIST_BOOKING_URL: 'https://sqs.ap-south-1.amazonaws.com/123456789012/persist-booking',
      SQS_BOOKING_STATUS_URL: 'https://sqs.ap-south-1.amazonaws.com/123456789012/booking-status',
    });
    expect(env.EMAIL_FROM).toBe('eQueue <no-reply@equeue.in>');
  });
});
