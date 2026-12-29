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

### Findings
1. **Each join and tracker read gets slower as the line grows.** `QueueService.liveState` reads everyone in front of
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

### Proposed fix for finding 1 (not built: changes the queue's read path)
The number of *parties* ahead is the Redis rank: O(log N), exact. Only the *people* count (party sizes added up)
reads the line, and it feeds just the wait estimate. Keep it exact for the first 50 parties, where the minutes matter
most ("your turn in 4 min"); further back, use parties ahead × the average party size waiting now (a running total
kept by the scripts). Every read is then O(log N), whatever the line's length.
