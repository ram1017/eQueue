# eQueue: virtual queue app
Hosts create events with a code; customers verified by a one-time code (SMS to a phone, or email through Resend) book a place and watch live position and ETA. Details: README.md. Architecture and data: docs/architecture.md (read it only when touching queue, booking or DB code).

## Layout
pnpm + Turborepo monorepo. apps/web (Next.js, Tailwind v4), apps/api (NestJS), apps/worker (NestJS standalone, Lambda in prod), apps/mobile (Expo, later). packages/db (Drizzle), contracts (zod), domain (pure rules), tokens (theme).

## UI reference
docs/ui/equeue-ui-reference.html is the design reference for all screens (large file: never read it whole; grep for the screen name or read a line range). Match its layout, colors and components; colors go into packages/tokens/theme.css.

## Commands
pnpm dev | build | lint | test | db:generate | db:migrate
Single package: pnpm --filter <name> <script>. Run lint, typecheck and the affected tests before saying a task is done.

## Working rules
- I (the owner) decide. For anything touching architecture, data model, a new dependency or more than ~5 files: propose a short plan and wait for my go.
- Small, reviewable diffs. One concern per change. I read every line, so explain surprising choices in one sentence.
- Every behavior change gets a test. Bug fix: write the failing test first.
- Dependency direction: apps use packages, never each other. web and mobile import only contracts, domain and tokens, never db.
- Postgres is the record, Redis is live state. Position is the Redis rank, never stored in Postgres.
- Contracts first: change packages/contracts, then API, then clients.
- Never edit committed migration SQL, never read or write .env files, never run migrations against staging or production. Use .env.example for new variables.
- Use pnpm only. No new dependency without asking.
- Tailwind utilities for styling; custom colors live in packages/tokens/theme.css only.

## Learning log (the owner is new to NestJS, Redis and Postgres)
- After every implementation, add an entry at the top of docs/dev-log.md: what was built, new ideas in plain words, challenges and blockers hit, how each was fixed, and what the owner must do next.
- End every implementation reply with a short plain-language "What happened" (3-6 lines). Explain a NestJS, Redis or Postgres term in one line the first time it shows up.
- Before starting work, skim the latest dev-log entries for open blockers.

## Skills
Use the project skills in .claude/skills when the task matches: add-api-endpoint, db-migration, queue-engine, auth-otp, worker-job, web-screen, mobile-screen, write-tests, review-and-commit.

## Models and tokens
See docs/claude-code-guide.md. Default to the cheaper model; ask me before a long task if a bigger model would help.
