# Scaling: what to change, and when

Not needed for launch. A list of the changes to make as eQueue grows, each with the signal that says "now". Numbers
come from the load test (`infra/load/README.md`) and the architecture's targets. Keep it short; move an item into a
plan when its signal fires.

## Where we are
One API process does ~170 requests/s (one CPU core; measured on a laptop, so an AWS task is similar or slower). Since
the people-ahead counts (2026-12-29) it takes the 10,000-person rush (~167 joins/s) with every join accepted, join p95
0.52 s. Redis and Postgres are far from their limits at that rate. The worker drains bookings faster than they arrive.
What is already achieved, with the numbers: `docs/improvements.md`.

## The list
| # | Change | Signal (do it when…) | Notes |
|---|---|---|---|
| 1 | ~~Constant-time "people ahead"~~ **Done 2026-12-29** | - | Running counts in the queue scripts (`docs/architecture.md`, "People-ahead counts"): exact, the same cost at any place in line. 10,000 joins in 60 s now all get in on one API process |
| 2 | **Run 2+ API instances** behind the load balancer | Any rush above ~150 joins/s, or API p95 over 500 ms | Already safe: every instance has its own Redis subscriber and fans out to its own SSE connections. Scale on CPU (target 60%) |
| 3 | **SSE connections per instance** | Over ~5,000 open trackers on one instance, or memory over 70% | Each open tracker is one HTTP connection. Add instances (row 2); keep the load balancer idle timeout above the 15 s ping |
| 4 | **Fan-out cost per live message** | Over ~5,000 open trackers per instance and a fast host | Each message costs every instance one script with a rank lookup per open tracker (no longer the whole line). Then: send only "your number changed" to the people it affects |
| 5 | **Geo index for "near me"** | Over ~5,000 open events, or the suggestions query over 100 ms | Today it reads the 200 next events and measures distance in code. Then: PostGIS `geography` column + GiST index, or a bounding-box filter on `lat`/`lng` with a plain index first (no extension) |
| 6 | **Search paging** | Searches returning over 50 results regularly | Keyset paging (`starts_at, id`), never OFFSET. The trigram indexes already keep the matching fast |
| 7 | **Past bookings paging** ("Load more") | People with over 50 past bookings | Keyset on `joined_at, id` |
| 8 | **Postgres read replica** | Neon CPU over 60% from reads (lists, search) | Neon makes read replicas in a click; send GET lists there |
| 9 | **Redis cluster** | One Redis over ~50% CPU or memory | The keys already carry the `{eventId}` hash tag, so an event's keys stay on one node and the scripts keep working. `booking:{id}` keys have no tag: fine, no script touches them with event keys |
| 10 | **Partition `bookings` by month** | Past ~100M rows | Not before; indexes on `(event_id, seq)` and `(user_id, status)` carry us far |
| 11 | **Reconcile per event** | Over ~2,000 open events at once (the minute-long run gets slow) | Today one run checks every open event. Then: shard by event id, or check only events with activity in the last hour |
| 12 | **Worker concurrency caps** | Neon connection errors from Lambda | Reserved concurrency per function × pool size 2 must stay under Neon's pooler limit |
| 13 | **Push notifications** (mobile app) | With the Expo app | Replace "keep the tracker open" for most people: fewer SSE connections |
| 14 | **Multi-region** | Customers far from Mumbai complain about latency | Big change: Redis is the live truth and must be single-writer per event. Pin each event to a region |
