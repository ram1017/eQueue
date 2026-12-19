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
   * Add a LAN address to test on a phone: http://localhost:3000,http://192.168.1.20:3000
   */
  WEB_ORIGINS: z
    .string()
    .default('http://localhost:3000')
    .transform((value) => value.split(',').map((origin) => origin.trim()).filter(Boolean))
    .pipe(z.array(z.url()).min(1)),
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
