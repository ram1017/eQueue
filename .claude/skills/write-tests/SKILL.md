---
name: write-tests
description: Choose and write the right tests for a change: unit for domain, Jest for Nest, e2e for API flows, concurrency tests for the queue, component tests for UI logic.
---
# Tests
- `packages/domain`: Vitest, table-driven, no mocks.
- `apps/api` and `apps/worker`: Jest. Service unit tests mock Redis and DB boundaries. E2E: real Postgres and Redis from docker compose, one happy path and one failure per endpoint.
- Queue changes: add a concurrency test (50 simultaneous joins, expect unique ranks, limits respected, no duplicates).
- Bug fix: reproduce with a failing test first, then fix.
- UI: test logic (lane truncation, ring math, hooks), not styling.
- Keep tests fast and independent; use factories, not shared state. Run only the affected package, then `pnpm test` once at the end.
