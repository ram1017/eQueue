---
name: add-api-endpoint
description: Add or change a NestJS API endpoint in apps/api with its zod contract and tests. Use for any new route, DTO or API behavior change.
---
# Add an API endpoint
1. State the route, method, auth (customer, host, public) and who calls it. If it changes the data model or adds a dependency, stop and ask.
2. **Contract first**: add request and response zod schemas in `packages/contracts/src/<module>.ts`, export schema and inferred type.
3. In `apps/api/src/<module>/`: controller (thin, validates with the schema, applies guards and throttling), service (logic), module wiring. Pure rules go to `@equeue/domain`, not the service.
4. Data: Postgres through `@equeue/db` (typed queries, keyset paging), live state through `RedisService`. Cache only data many users request at once.
5. Errors: stable error codes (e.g. `EVENT_CLOSED`, `BOOKING_LIMIT`), correct HTTP status.
6. Tests: service unit test plus one e2e for the happy path and the main failure (use skill write-tests).
7. Add Swagger decorators so the OpenAPI spec stays complete (clients are generated from it).
8. Run `pnpm --filter api lint test` and typecheck. Summarize in 3 lines: route, files changed, what to try by hand.
Out of scope: queue internals (use queue-engine), schema changes (use db-migration).
