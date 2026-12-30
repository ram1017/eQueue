# Operations: monitoring and alarms

> **Parked (2026-12-30) until a public launch.** The first deploy is a prototype for demos with a handful of users
> (`docs/deploy.md`), so none of this is set up yet; only an AWS cost alert is. It stays here, ready: see "Before a public launch"
> in `docs/improvements.md`.

What to watch in production, and the alarms to create when we deploy (AWS CloudWatch unless noted). Each alarm says
what it means and what to do first. Wire them in the deploy step; nothing here is created by code.

Send every alarm to one SNS topic that emails the owner (later: Slack or a phone app).

## Where the signals come from
- **API (ECS/App Runner):** JSON log lines in production (`main.ts`), the load balancer's metrics, `GET /health`
  (Postgres and Redis reachable), and NestJS Observe for traces and errors (`OBSERVE_APP_KEY`).
- **Worker (Lambda):** JSON log lines (`lambda.ts`), Lambda metrics (errors, duration, throttles), and SQS metrics on
  each queue and its dead-letter queue.
- **Reconcile job:** one log line per run, `{"message":{"msg":"reconcile","restored":0,"statusFixed":0,…}}`, turned into
  metrics with CloudWatch metric filters (pattern `{ $.message.msg = "reconcile" }`, value `$.message.<field>`).
- **Redis (ElastiCache or Upstash):** the provider's memory, CPU, connections and evictions.
- **Postgres (Neon):** Neon's console (connections, CPU, storage); its alerts by email.

## Alarms
| Alarm | Condition | What it means | First thing to do |
|---|---|---|---|
| Dead letters | Any `*-dlq` queue: `ApproximateNumberOfMessagesVisible > 0` for 5 min | A job failed 5 times and stopped retrying (a booking not saved, a status not written, an email not sent) | Read the message in the SQS console and the worker's log for its id; fix, then "redrive" it back to its queue |
| Jobs piling up | `persist-booking` or `booking-status`: `ApproximateAgeOfOldestMessage > 120 s` | The worker is not keeping up or is failing; Postgres falls behind Redis (visitors don't notice yet) | Lambda errors and throttles; Neon connections |
| Worker errors | Lambda `Errors > 0` for 5 min on any function | Handler crashing (bad config, Postgres down) | Lambda log; `/health` of the API for Postgres |
| API errors | Load balancer `HTTPCode_Target_5XX_Count > 1%` of requests for 5 min | Something is broken for visitors | Observe errors; API log; `/health` |
| API slow | Target response time p95 `> 1 s` for 5 min | Overloaded (see `infra/load/README.md`: one process does ~170 req/s) or Redis/Postgres slow | Add an API instance; check Redis CPU |
| API down | `/health` fails 3 times in a row (Route 53 health check or the load balancer's) | Visitors can't reach anything | Service events in ECS; the last deploy |
| Redis memory | Memory used `> 70%` | Live queues could be refused or evicted | Bigger plan; check `maxmemory-policy` is `noeviction` (never let Redis drop queue keys) |
| Redis evictions | `Evictions > 0` | Redis dropped keys: queues may be partly gone | Should never happen with `noeviction`; reconcile repairs from Postgres within a minute |
| Reconcile repairs | Metric filter `restored + statusFixed + persisted + closedLeft > 0` | Redis lost data or a job went missing, and the job repaired it | Usually nothing; if it repeats, find the cause (Redis restarts, lost SQS sends in the API log) |
| Reconcile stopped | No reconcile log line for 5 min ("missing data = breaching") | The EventBridge schedule or the function is broken: repairs no longer happen | EventBridge rule enabled? Lambda errors? |
| Reconcile failures | `failed > 0` | One event could not be checked | Worker log line `reconcile: event … not checked` |
| Emails failing | Resend dashboard: bounce or failure rate up (Resend alerts by email) | Sign-in codes or queue-open emails not arriving | Resend status page; domain DNS still verified |

## Dashboards (one CloudWatch dashboard)
Requests and 5xx by route, p95 latency, live SSE connections (log a count per instance once a minute, when we add
it), SQS age and depth per queue, Lambda errors, Redis memory and CPU, the reconcile counters.

## Drills (do each once before launch, on staging)
- **Redis lost:** `FLUSHDB` on staging Redis during a test event. Within a minute the reconcile job puts every saved
  booking back in line (seq order) and trackers refresh. Joins made in that minute still go behind them (the API
  raises the place counter from Postgres on the first join after a loss).
- **Worker down:** disable the Lambda trigger for 5 minutes during joins, then enable it. Nothing is lost: SQS keeps
  the jobs; the "jobs piling up" alarm fires.
- **Lost job:** delete a `booking-status` message by hand; reconcile writes the status after 2 minutes.
