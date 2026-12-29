# Load test: the 10,000-person rush

A crowd joins one event at once, every 5th person keeps the live tracker open, and the host presses Next every 2 s.
Runs [k6](https://k6.io) from its Docker image (`grafana/k6`), so nothing is installed and no npm package is added.

## Run it (local stack only)
1. `docker compose -f infra/docker-compose.yml up -d`, then start the API and the worker (`pnpm dev`, or the built
   `node dist/main.js` in `apps/api` and `apps/worker`).
2. `infra/load/run.sh` (10,000 people in 60 s), or smaller: `PEOPLE=2000 RUSH_SEC=20 infra/load/run.sh`.
3. Read the summary (also saved to `infra/load/out/last-run.txt`, not committed).

`run.sh` refuses any API that is not on localhost. It seeds the people straight into the local Postgres
(`seed.sql`), runs `rush.js`, waits for the worker to save every booking, compares Redis with Postgres, and deletes
everything it made (`cleanup.sh`; `KEEP=1` keeps it to look around).

Options: `PEOPLE`, `RUSH_SEC`, `WATCH_EVERY` (every Nth person opens a tracker), `WATCH_SEC`, `NEXT_EVERY_SEC`,
`REDIS_DB` (if your `REDIS_URL` is not database 0).

### How it signs 10,000 people in without 10,000 emails
`seed.sql` creates the users and a session for each. The session token of person *i* is
`base64url(sha256("<secret>:<i>"))`, with a fresh random secret per run. The sessions table stores `sha256(token)`,
the same as the API does at sign-in. k6 works out the same token, so no token list is passed around. Each person also
sends their own made-up IP (`X-Forwarded-For: 10.x.y.z`), as if on mobile data, so the per-network join limit does
not stop the test.

## Thresholds (what "passes" means)
| Metric | Target |
|---|---|
| Join failures | under 1% |
| Join time | p95 under 500 ms, p99 under 1.5 s |
| Host's Next | p95 under 500 ms |
| Trackers dropped | none |

## Results, 2026-12-28 (this laptop: 8 cores; one API process, one worker, Docker Postgres, Redis and ElasticMQ)
| Run | Joins asked | Accepted | Join p95 | Notes |
|---|---|---|---|---|
| 200 in 10 s | 20/s | 200 (100%) | 19 ms | 40 trackers open the whole time; worker saved all 200 at once |
| 2,000 in 20 s | 100/s | 2,000 (100%) | 0.8 s | API steady at ~36 joins/s; one CPU core at 100% |
| 3,000 in 30 s | 100/s | 2,971 (99%) | 4.2 s | |
| **10,000 in 60 s** | **170/s** | **4,704 (69%)** | **44 s** | **Fails.** 31% timed out at 60 s; Next p95 2.6 s |

What held up: no booking was lost or duplicated (Postgres had every accepted join; requests that timed out on the
client side still finished and were saved), the dead-letter queue stayed empty, the worker drained its queue within
a second or two of the rush ending, and every tracker stayed connected.

## Results, 2026-12-29: after the people-ahead counts (same laptop, same setup)
The two runs below are the same rush (10,000 in 60 s, every 5th tracker open 30 s, Next every 2 s), one on the last
commit's code and one on the new code. "Redis sent" is Redis's own `total_net_output_bytes` during the rush: the
data the API had to receive and decode.

| Code | Accepted | Join p95 / p99 | Next p95 | Redis sent | Per accepted join |
|---|---|---|---|---|---|
| Before (adds up the line) | 6,003 of 7,901 sent (75%; 2,050 never sent) | 47.9 s / 55.8 s | 17.5 s | 2.0 GB (2,044,298 KB) | 340 KB |
| **After (running counts)** | **10,000 of 10,000 (100%)** | **0.52 s / 0.57 s** | **0.23 s** | **13.5 MB (13,464 KB)** | **1.3 KB** |

**99.3% less** data from Redis in total (99.6% per join), and that is against a "before" run that only got 60% of
the people in: the old cost grows with the square of the line, so all 10,000 would have cost even more.
Join p95 is still just over the 500 ms target: that is finding 2 (one API process, one CPU core), fixed by running
2+ instances. Before this run, `preAllocatedVUs` in `rush.js` was raised from 300 to 1,500: with 300, k6 could not
start its virtual users fast enough and dropped 692 joins without sending them (a limit of the test tool).

### Findings
1. **Fixed 2026-12-29 (see the table above). Each join and tracker read got slower as the line grew.** `QueueService.liveState` reads everyone in front of
   the person (their party sizes and booking ids) to add up "people ahead" for the wait. Person 5,000 reads ~15,000
   Redis values, so a rush costs O(N²). The CPU profile shows ~38% of the API's busy time decoding those Redis
   replies. Proposed fix: below.
2. **One API process tops out near ~170 requests/s** even without finding 1 (Express, sessions, Drizzle and the SQS
   call cost ~5 ms of CPU each, and Node uses one core). A 10,000-person rush in a minute needs at least 2 API
   instances. They already work side by side: each has its own Redis subscriber for live updates.
3. **Fixed: the per-network limits saw the web server, not the visitor**, for joins from a Next server action: the
   Next server called the API without passing the visitor's IP on, so all visitors shared one `rl:join:ip:` counter
   (300 a minute). Server actions now forward it the same way the `/api` proxy does (`apps/web/src/lib/api/server.ts`).
   (The load test calls the API directly, so it did not hit this; reading the code for the test found it.)

### How finding 1 was fixed
Running counts kept by the queue scripts instead of adding up the line (owner's design): `docs/architecture.md`,
"People-ahead counts". Each read is one small script, the same at any place in line, and the count stays exact.
