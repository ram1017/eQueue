# eQueue: virtual queues

Hosts create an event and get a short code. Customers verify their phone, enter the code, book a place and watch their position and wait time update live. No physical line, and people arrive just in time. Built for temples, cafes, cloud kitchens and events.

## How it works
1. **Host** signs in with phone OTP, creates an event (name, place, time, minutes per person, max group size) and gets a 6-character code and QR. Starting the event opens the queue.
2. **Customer** signs in with phone OTP, enters or scans the code and books a slot with their group size.
3. The API adds the customer to the event's **Redis sorted set** and, in parallel, sends a persist job so the booking is saved to **Postgres**.
4. The customer's tracker page shows people ahead, minutes to go and a live ring. It updates over SSE whenever the host calls the next person.
5. Host console: call next, serve, skip, pause, close.

### Rules for fairness
- Phone OTP is the identity: 6 digits, valid 5 minutes, 5 tries, resend after 30 seconds.
- One booking per person per event, at most 3 active bookings per person, group size capped per event (default 5).
- Rate limits on OTP, code lookup and booking, by phone and by IP.

### Estimated time
`ahead = sum of group sizes before you`, `wait = ahead x avg minutes per person`. The average is a moving average (`avg = 0.3 x sample + 0.7 x avg`), seeded with the host's default, updated each time the host calls next. Samples are capped at 3x the current average.

## Tech stack
| Area | Choice |
|---|---|
| Monorepo | pnpm workspaces + Turborepo, TypeScript |
| Web | Next.js (App Router), Tailwind CSS v4, custom colors in `packages/tokens/theme.css` |
| Mobile (later) | Expo (React Native), same API and shared packages |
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
  mobile/    Expo app (later)
packages/
  db/        Drizzle schema, migrations, client
  contracts/ zod schemas and shared types (API contract)
  domain/    pure TypeScript rules: ETA, limits, code generation
  tokens/    design tokens (theme.css), shared by web and mobile
infra/       docker-compose, deployment config, load tests
docs/        architecture, decisions, Claude Code guide
  ui/        equeue-ui-reference.html (UI design reference)
.claude/     settings, skills, subagents for Claude Code
```
`docs/ui/equeue-ui-reference.html` is the visual reference for every screen (add the HTML file there). Each folder has its own README. Claude Code reads `CLAUDE.md` files; humans read READMEs.

## Quick start
```bash
nvm use                      # uses .nvmrc
pnpm install
cp .env.example .env
docker compose -f infra/docker-compose.yml up -d    # Postgres + Redis
pnpm db:generate && pnpm db:migrate
pnpm dev                     # web :3000, api :4000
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
| `WEB_ORIGINS` | web origins allowed to sign in, comma-separated (default `http://localhost:3000`) |
| `API_URL` | web app only: where the API runs (default `http://localhost:4000`) |
| `PORT` | API port, default 4000 |
| `NODE_ENV` | `development` (default), `test` or `production` |

## Roadmap
Build plan: foundation and OTP login, then events and booking, then live queue and ETA, then hardening (10K-user load test, Redis-loss rebuild, alarms, deploy).
Later: Expo app, WhatsApp and push alerts, time-window slots, AI wait-time and no-show prediction, multi-counter queues, analytics.

## Open items
SMS provider for OTP, Redis hosting, how `packages/tokens` feeds the mobile app, production regions.
