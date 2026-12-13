# apps/api (NestJS)
REST + SSE API and the only gateway to Postgres and Redis. Runs on port 4000.
```
src/
  auth/      OTP send/verify, JWT, guards
  users/     /me, my bookings by tab
  events/    create, start, call-next, cache by code
  bookings/  book, leave, Lua join script
  live/      SSE stream, Redis pub/sub subscriber
  eta/       position and wait calculation (uses @equeue/domain)
  common/    throttler, filters, config
```
Run: `pnpm --filter api dev`. OpenAPI docs at `/docs` once Swagger is wired.
