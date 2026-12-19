import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "drizzle-kit";

// drizzle-kit runs from packages/db (root scripts use `pnpm --filter @equeue/db exec`). If the variable is not already
// set in the shell, load it from the repo's .env, so `pnpm db:migrate` works with no extra steps.
const rootEnv = resolve(process.cwd(), "../../.env");
if (!process.env.DATABASE_URL_DIRECT && existsSync(rootEnv)) process.loadEnvFile(rootEnv);

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema/index.ts",
  out: "./drizzle",
  // Migrations always use the direct (unpooled) URL. `generate` does not connect, so it may be empty then.
  dbCredentials: { url: process.env.DATABASE_URL_DIRECT ?? "" },
  strict: true,
  verbose: true,
});
