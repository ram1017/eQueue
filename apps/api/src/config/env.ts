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
});
export type Env = z.infer<typeof EnvSchema>;

/** Passed to `ConfigModule.forRoot({ validate })`. Unknown variables are dropped. */
export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = EnvSchema.safeParse(raw);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `  ${issue.path.join('.')}: ${issue.message}`).join('\n');
    throw new Error(`Invalid environment variables (see .env.example):\n${problems}`);
  }
  return parsed.data;
}
