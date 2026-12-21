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
  AWS_REGION: z.string().min(1).default('ap-south-1'),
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
