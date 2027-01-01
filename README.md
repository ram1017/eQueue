# eQueue: virtual queues

Hosts create an event and get a short code. Customers verify their phone or email, enter the code, book a place and watch their position and wait time update live. No physical line, and people arrive just in time. Built for temples, cafes, cloud kitchens and events.

## How it works
1. **Host** signs in with a one-time code (phone or email), creates an event (name, place, time, minutes per person or group, max group size) and gets a 6-character code and QR. Starting the event opens the queue.
2. **Customer** signs in with a one-time code (phone or email), enters or scans the code and books a slot with their group size.
3. The API adds the customer to the event's **Redis sorted set** and, in parallel, sends a persist job so the booking is saved to **Postgres**.
4. The customer's tracker page shows the people or groups ahead (groups when the event allows more than one person per booking), minutes to go and a live ring. It updates over SSE whenever the host calls the next person.
5. Host console: call next, serve, skip, pause, close.

### Rules for fairness
- A verified email is the identity: 6-digit code, valid 5 minutes, 5 tries, resend after 30 seconds, sent with [Resend](https://resend.com). (Sign-in by SMS was removed: no SMS route in India for now.)
- One booking per person per event (a person can queue in any number of events), group size capped per event (default 1, up to 10).
- Rate limits on OTP, code lookup and booking, per account and per IP; all numbers in `packages/domain/src/rate-limits.ts`.

### Estimated time
`wait = (bookings ahead + the one being served) x avg minutes per booking`. A group is served as one, so it counts once, whatever its size. Bookings are called people when the event allows one per booking, groups when it allows more. The average is a moving average (`avg = 0.3 x sample + 0.7 x avg`), seeded with the host's default, updated each time the host calls next. Samples are capped at 3x the current average.

## Tech stack
| Area | Choice |
|---|---|
| Monorepo | pnpm workspaces + Turborepo, TypeScript |
| Web | Next.js (App Router), Tailwind CSS v4, custom colors in `packages/tokens/theme.css` |
| Mobile (started) | Expo SDK 58 (React Native), NativeWind; same API and shared packages |
| API | NestJS, modular monolith, REST + SSE, OpenAPI |
| Worker | NestJS standalone app; AWS Lambda behind SQS in production, plain runner locally |
| Database | PostgreSQL on Neon, Drizzle ORM (Prisma is the fallback) |
| Live state | Redis: sorted set per event, cache, pub/sub |
| CI/CD | GitHub Actions: lint, test, build, migrate, deploy |

## Repo layout
```
apps/
  web/       Next.js app (customer and host screens)
  api/       NestJS API
  worker/    background jobs (persist booking, ETA update, sweeps)
  mobile/    Expo app (sign-in and five tabs; other screens to come)
packages/
  db/        Drizzle schema, migrations, client
  contracts/ zod schemas and shared types (API contract)
  domain/    pure TypeScript rules: ETA, limits, code generation
  tokens/    design tokens (theme.css), shared by web and mobile
infra/       docker-compose, deployment config, load tests
docs/        architecture, decisions, deploy guide, improvements (achieved + next), scaling, operations, dev log, Claude Code guide
  ui/        equeue-ui-reference.html (UI design reference)
.claude/     settings, skills, subagents for Claude Code
```
`docs/ui/equeue-ui-reference.html` is the visual reference for every screen (add the HTML file there). Each folder has its own README. Claude Code reads `CLAUDE.md` files; humans read READMEs.

## Quick start
```bash
nvm use                      # uses .nvmrc
pnpm install
cp .env.example .env
docker compose -f infra/docker-compose.yml up -d    # Postgres, Redis, local SQS (ElasticMQ :9324)
pnpm db:generate && pnpm db:migrate
pnpm dev                     # web :3000, api :4000, worker (saves bookings from the queue)
curl localhost:4000/ready    # {"status":"ok","postgres":"up","redis":"up"}
```
API docs (OpenAPI) at http://localhost:4000/docs. `/health` only says the process is up; `/ready` also checks Postgres and Redis.

## Scripts
`pnpm dev` | `pnpm build` | `pnpm lint` | `pnpm test` | `pnpm db:generate` | `pnpm db:migrate`

## Environment
| Variable | Meaning |
|---|---|
| `DATABASE_URL` | Postgres URL used at runtime (Neon pooled URL in staging and production) |
| `DATABASE_URL_DIRECT` | Direct Postgres URL, used only for migrations |
| `REDIS_URL` | Redis connection |
| `AUTH_SECRET` | keys the OTP hashes, 32+ characters (`openssl rand -base64 32`). Replaces `JWT_SECRET` |
| `RESEND_API_KEY` | Resend API key (`re_…`) for email sign-in codes. Unset in dev: email codes print in the API terminal. Required in production |
| `EMAIL_FROM` | sender of code emails, `Name <address>` (default `eQueue <onboarding@resend.dev>`, which only reaches your own Resend account's inbox). Production: an address on your verified domain |
| `WEB_ORIGINS` | web origins allowed to sign in, comma-separated (default `http://localhost:3000`) |
| `API_URL` | web app only: where the API runs (default `http://localhost:4000`) |
| `PORT` | API port, default 4000 |
| `NODE_ENV` | `development` (default), `test` or `production` |

### Email codes with Resend
1. Sign up at https://resend.com (free plan: 100 emails a day, 3,000 a month) and create an API key under **API Keys** (sending access is enough).
2. Add `RESEND_API_KEY=re_…` to `.env` and restart the API. Sign in with **the email you used for Resend**: the default sender `onboarding@resend.dev` only delivers to that address.
3. To email anyone: **Domains → Add domain**, add the DNS records Resend shows (SPF and DKIM; DMARC recommended), wait for "Verified", then set `EMAIL_FROM=eQueue <no-reply@yourdomain.com>`.
4. Check deliveries and errors under **Emails** and **Logs** in the Resend dashboard. A refused email shows the person `SEND_FAILED`; the API log has Resend's reason.

## Roadmap
Build plan: foundation and OTP login, then events and booking, then live queue and ETA, then hardening (10K-user load test, Redis-loss rebuild, alarms, deploy).
Later: Expo app, WhatsApp and push alerts, time-window slots, AI wait-time and no-show prediction, multi-counter queues, analytics.

## Open items
Redis hosting, production regions.
