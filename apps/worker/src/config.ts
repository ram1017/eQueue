import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

/** Every environment variable the worker reads, checked once at startup. */
export const WorkerEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  /** Runtime Postgres URL: Neon's pooled URL in production (Lambda opens few connections). */
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  /** The queues main.ts reads locally (ElasticMQ). On Lambda, SQS hands the messages over; these are not used there. */
  SQS_PERSIST_BOOKING_URL: z.url().default('http://localhost:9324/000000000000/persist-booking'),
  SQS_BOOKING_STATUS_URL: z.url().default('http://localhost:9324/000000000000/booking-status'),
  SQS_EVENT_CLOSED_URL: z.url().default('http://localhost:9324/000000000000/event-closed'),
  SQS_NOTIFY_QUEUE_OPEN_URL: z.url().default('http://localhost:9324/000000000000/notify-queue-open'),
  AWS_REGION: z.string().min(1).default('ap-south-1'),
  /** Resend, for "the queue is open" emails (the same key and sender as the API). Without a key: printed (dev only). */
  RESEND_API_KEY: z.string().startsWith('re_', 'RESEND_API_KEY starts with re_').optional(),
  EMAIL_FROM: z.string().min(3).default('eQueue <onboarding@resend.dev>'),
  /** The web app's address, for links in emails. */
  WEB_URL: z.url().default('http://localhost:3000'),
  /** The live queue's Redis (the API's REDIS_URL), for the reconcile job. */
  REDIS_URL: z.url({ protocol: /^rediss?$/ }).default('redis://localhost:6379'),
  /** Local runner only: seconds between reconcile runs. On AWS an EventBridge schedule runs it instead. */
  RECONCILE_INTERVAL_SEC: z.coerce.number().int().min(10).default(60),
}).refine((env) => env.NODE_ENV !== 'production' || env.RESEND_API_KEY, {
  path: ['RESEND_API_KEY'],
  message: 'RESEND_API_KEY is required in production ("queue is open" emails)',
});
export type WorkerEnv = z.infer<typeof WorkerEnvSchema>;

/**
 * Reads the environment. Locally, values missing from the shell come from the repo's .env (the same file the API
 * uses); on Lambda they are set on the function.
 */
export function loadWorkerEnv(raw: NodeJS.ProcessEnv = process.env): WorkerEnv {
  // Scripts run from apps/worker (pnpm --filter worker ...), so the repo root is two folders up.
  const rootEnv = resolve(process.cwd(), '../../.env');
  if (raw === process.env && !raw.DATABASE_URL && existsSync(rootEnv)) process.loadEnvFile(rootEnv);
  const parsed = WorkerEnvSchema.safeParse(raw);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `  ${issue.path.join('.')}: ${issue.message}`).join('\n');
    throw new Error(`Invalid environment variables (see .env.example):\n${problems}`);
  }
  return parsed.data;
}

/** A queue on this machine (ElasticMQ in docker), which takes any credentials. */
export function isLocalUrl(url: string): boolean {
  return ['localhost', '127.0.0.1'].includes(new URL(url).hostname);
}
