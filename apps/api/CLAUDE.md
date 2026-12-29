# apps/api (NestJS)
- One Nest module per folder in src/ (auth, users, events, bookings, live, eta, common). Controllers are thin; logic in services; pure rules come from @equeue/domain.
- Validate every request and response with zod schemas from @equeue/contracts. No `any`. Return typed errors with stable error codes.
- Database through @equeue/db only. Redis through one injectable RedisService. No raw client use in controllers.
- The booking join is ONE Lua script (atomic): see skill queue-engine. Persist to Postgres goes through the SQS job, not inline.
- SSE streams: one Redis subscriber per API instance, fan out to connections in memory. Clean up on disconnect.
- Throttle OTP, code lookup and booking. Auth via a server session in an httpOnly cookie (`@nestjs/authentication`, sessions in Postgres) and its global guard; `@Public()` opens a route. Roles: customer, host.
- Sign-in codes go by email only (`EmailSender`: Resend with `RESEND_API_KEY`, console in dev). Never call Resend outside this class (the worker has its own `AlertEmailSender`). SMS was removed on 2026-12-28.
- Tests: Jest, one spec per service, e2e per module for happy path and the main failure. Use skill write-tests.
- Port 4000. Config via @nestjs/config, never process.env in services.
