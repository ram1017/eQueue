import { z } from 'zod';

/**
 * Every environment variable the API reads, checked once at startup. A missing or malformed value stops the
 * app with a clear message instead of failing later on the first request. Services read these through
 * `ConfigService<Env, true>`, never `process.env`.
 */
export const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  /** Runtime Postgres URL: Neon's pooled URL in staging and production. */
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  /** Keys the OTP hashes stored in Redis. 32+ characters: `openssl rand -base64 32`. Replaces JWT_SECRET (sessions, not JWTs). */
  AUTH_SECRET: z.string().min(32, 'AUTH_SECRET must be at least 32 characters (openssl rand -base64 32)'),
  /**
   * Web app origins allowed to sign in and use the session cookie for POST/PUT/DELETE, comma-separated.
   * In development this computer's LAN addresses are added automatically (config/trusted-origins.ts), so a phone on the
   * same Wi-Fi works without listing them.
   */
  WEB_ORIGINS: z
    .string()
    .default('http://localhost:3000')
    .transform((value) => value.split(',').map((origin) => origin.trim()).filter(Boolean))
    .pipe(z.array(z.url()).min(1)),
  /**
   * Resend API key (https://resend.com/api-keys) for emailing sign-in codes. Unset in development: email codes are
   * printed in the API terminal instead. Required in production.
   */
  RESEND_API_KEY: z.string().startsWith('re_', 'RESEND_API_KEY starts with re_').optional(),
  /**
   * Sender of the code emails, "Name <address>". Resend's test sender works without a domain but only delivers to
   * your own Resend account's email; real users need an address on a domain verified in Resend.
   */
  EMAIL_FROM: z.string().min(3).default('eQueue <onboarding@resend.dev>'),
  /**
   * SQS queue for `persist-booking` jobs. Defaults to the local ElasticMQ queue from infra/docker-compose.yml; in
   * production the real SQS queue URL (credentials come from the server's AWS role, never from .env).
   */
  SQS_PERSIST_BOOKING_URL: z.url().default('http://localhost:9324/000000000000/persist-booking'),
  /** SQS queues for the other jobs (contracts `jobs.ts`). Same rules as SQS_PERSIST_BOOKING_URL. */
  SQS_BOOKING_STATUS_URL: z.url().default('http://localhost:9324/000000000000/booking-status'),
  SQS_EVENT_CLOSED_URL: z.url().default('http://localhost:9324/000000000000/event-closed'),
  SQS_NOTIFY_QUEUE_OPEN_URL: z.url().default('http://localhost:9324/000000000000/notify-queue-open'),
  AWS_REGION: z.string().min(1).default('ap-south-1'),
})
  .refine((env) => env.NODE_ENV !== 'production' || env.RESEND_API_KEY, {
    path: ['RESEND_API_KEY'],
    message: 'RESEND_API_KEY is required in production (email sign-in codes)',
  })
  .refine((env) => env.NODE_ENV !== 'production' || !/@resend\.dev>?$/i.test(env.EMAIL_FROM.trim()), {
    path: ['EMAIL_FROM'],
    message: "EMAIL_FROM must use your own verified domain in production (resend.dev only reaches your own inbox)",
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') return;
    for (const key of SQS_URL_KEYS) {
      if (isLocalUrl(env[key])) ctx.addIssue({ code: 'custom', path: [key], message: `${key} must be the real SQS queue URL in production` });
    }
  });
export type Env = z.infer<typeof EnvSchema>;

/** Every SQS queue the API sends to. */
const SQS_URL_KEYS = ['SQS_PERSIST_BOOKING_URL', 'SQS_BOOKING_STATUS_URL', 'SQS_EVENT_CLOSED_URL', 'SQS_NOTIFY_QUEUE_OPEN_URL'] as const;

/** A queue on this machine (ElasticMQ in docker), which takes any credentials. */
export function isLocalUrl(url: string): boolean {
  return ['localhost', '127.0.0.1'].includes(new URL(url).hostname);
}

/** Passed to `ConfigModule.forRoot({ validate })`. Unknown variables are dropped. */
export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = EnvSchema.safeParse(raw);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `  ${issue.path.join('.')}: ${issue.message}`).join('\n');
    throw new Error(`Invalid environment variables (see .env.example):\n${problems}`);
  }
  return parsed.data;
}
