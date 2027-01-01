# Improvements: what we achieved, and what comes next

One page for the record. Part 1 is what is built and measured, with the numbers. Part 2 is the list of future
improvements: the detail for each lives in `docs/scaling.md` (scale) and `docs/operations.md` (alarms). The day-by-day
story, with every problem and fix, is in `docs/dev-log.md`; the reasons behind each choice are in `docs/decisions.md`.

## Part 1: what we achieved (to 2026-12-29)

### Headline numbers
Local load test (`infra/load/`): 10,000 people join one event in 60 seconds (~167 joins a second), every 5th keeps the
live tracker open, and the host presses Next every 2 seconds. One API process, one worker, on a laptop.

| | Before the people-ahead counts | After |
|---|---|---|
| Joins accepted | 6,003 of 7,901 sent (75%) | **10,000 of 10,000 (100%)** |
| Join time p95 / p99 | 47.9 s / 55.8 s | **0.52 s / 0.57 s** |
| Host's Next p95 | 17.5 s | **0.23 s** |
| Data Redis sent the API during the rush | 2.0 GB | **13.5 MB (99.3% less)** |
| Bookings lost or duplicated | 0 | 0 |
| Live trackers dropped | 0 | 0 |

### The product (F0 to F7)
| Slice | What it gives people |
|---|---|
| F0 | Monorepo: NestJS API, Next.js web, NestJS worker, shared packages (Drizzle schema, zod contracts, pure domain rules, theme tokens) |
| F1 | Sign-in with a one-time code; server sessions in an httpOnly cookie (email only since 2026-12-28) |
| F2 | Hosts create events with a short code and a QR; drafts can be edited |
| F3 | Visitors open an event by code and join; one active booking per person per event; leave and rejoin at the back; "Notify me" before a queue opens |
| F4 | Live tracker over SSE: place in line, wait time, "be there by"; the host's Start and Next |
| F5 | Host console: pause, resume, close, no-show, remove, live list; queue-open emails |
| F6 | Leave a queue from the tracker |
| F7 | Search (typo-tolerant), suggestions on the home screen (trending, opening soon, near me), profile numbers |

### Correct under a rush
- **No double booking, no shared places.** Joining is one Redis Lua script: check status, one booking per person, party size, take the next place, all in one step. Tests: 50 people joining at the same moment get 50 different places; one person tapping Join many times gets one booking.
- **Every host action is one script too** (Next, no-show, remove, leave, close), so two taps or a join racing a close can't leave the line half-changed.
- **Postgres writes never slow a join.** Redis decides at once; the booking is saved by the worker from an SQS job. Worker writes are conditional and safe to repeat (a duplicate or late job does nothing); failures go to a dead-letter queue after 5 tries.
- **Exact wait times at any line length** (2026-12-29). "People ahead" comes from running counts kept by the scripts instead of adding up the line, so each read costs the same at place 10 or place 10,000. A test checks it against the full sum after every step of 400 random joins, Nexts, leaves and removals.

### Recovers by itself
- **Reconcile job** (every minute): if Redis loses data, saved bookings go back in line in their original order and the people-ahead counts are rebuilt; lost "save booking" and "status changed" jobs are repaired; closed events end their leftover bookings.
- **Joins right after a Redis loss** go behind everyone already saved (the place counter is raised from Postgres first).
- **Clean shutdown**: the API closes open live connections when it stops, so a restart never leaves an old process running.

### Safe to expose
- **Rate limits** per person and per network on sign-in codes, code lookups and joins (one config: `packages/domain/src/rate-limits.ts`).
- **The visitor's IP reaches the API** from both the web proxy and server actions, so one busy network can't use up everyone's limit.
- **Someone else's booking or event answers 404**, exactly like a missing one, so ids can't be probed.

### Fast enough to grow
- **Search** uses Postgres trigram indexes: contains-matching and typo tolerance ("cofee" finds "Coffee") stay fast as the events table grows.
- **Live updates** go out at most once a second per event per API instance, whatever the rush, and only to trackers whose numbers changed.

### Cleaned up
- SMS removed (no SMS route in India for now); sign-in is by email through Resend, on a verified domain.
- Mock data removed from the web app; build caches (`*.tsbuildinfo`) out of git.

## Part 2: future improvements

In rough order. Each has a signal that says "now" in `docs/scaling.md`.

1. **Prototype deploy** (`docs/deploy.md`): web and API on one EC2 server behind Caddy, worker on Lambda with SQS, reconcile on an EventBridge schedule, Upstash Redis, all in Mumbai, and Neon Postgres in Singapore (Neon has no Mumbai region). Netlify was dropped: its proxy cuts the live tracker stream.
2. **Mobile app** (Expo): sign-in, Home, event page and live tracker are built (2026-12-31), not yet confirmed on a real phone. Parked on 2027-01-01 for the phase 1 release. Next: the Scan screen (`expo-camera`), then Search, Activity, Me, Create event and the host page.
3. **Before a public launch** (parked on 2026-12-30: the prototype has only a few demo users and money is tight):
   - Monitoring and alarms: everything in `docs/operations.md` (dead letters, API errors and slowness, reconcile stopped, Redis memory, email failures), a dashboard, and the three recovery drills on a staging copy.
   - **2+ API instances** behind a load balancer for big rushes: one process tops out near 170 requests a second (join p95 0.52 s in the test, target 0.5 s). Already safe to run side by side.
   - Reconcile back to every minute (every 5 minutes in the prototype, to stay in Upstash's free tier).
4. **Fan-out per live message**: with thousands of open trackers per instance, send only to the people whose number changed.
5. **Geo index for "near me"**: PostGIS or a bounding-box index once there are thousands of open events.
6. **Paging**: search results and past bookings ("Load more").
7. **Read replica, Redis cluster, partitioned bookings**: only at much larger scale (the keys already carry the cluster hash tag).
8. **Push notifications** next to email.
9. **Drop `users.phone`** once no phone-only accounts need keeping.
10. **Predicted vs actual wait** logged per booking, to improve the estimate later.
11. **A QR or code for each person** in a booking (owner's idea, 2027-01-01): a booking for 3 gets 3 codes, and the host scans each one at the entrance, so every person is verified on their own. Today the host ticks 1, 2, 3 by hand; a scan would set the same tick. Needs a table for people in a booking (a migration) and the Scan screen for hosts.
12. **Time per group or per person, the host's choice** per event. Today it is always per person.
