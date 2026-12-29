---
name: worker-job
description: Add or change a background job in apps/worker (persist booking, booking status, event closed, queue-open alerts, reconcile) for SQS and Lambda.
---
# Worker job
1. Name the job, its trigger (SQS message or schedule), payload schema (zod in contracts) and expected volume.
2. Handler in `apps/worker/src/handlers/<job>.ts` (existing: `persist-booking.ts`, `booking-status.ts`, `event-closed.ts`, `notify-queue-open.ts`, and the scheduled `reconcile.ts`; shared batch helpers in `batch.ts`): takes a batch, is idempotent (ON CONFLICT DO NOTHING, upsert, status checks), returns partial batch failures, lets poison messages reach the DLQ.
3. DB: one client per container with the pooled Neon URL, pool size 1-2. Batch inserts, never one query per record in a loop when a batch insert works.
4. Rules come from `@equeue/domain`; no queue logic duplicated here.
5. Local: runnable through `main.ts` against the same queue interface (ElasticMQ from infra/docker-compose.yml; add new queues to infra/elasticmq.conf); production: `lambda.ts` with reserved concurrency. Scheduled jobs (reconcile) run on a timer in `main.ts` and from an EventBridge schedule on AWS; they take a Redis lock so runs never overlap, and log one report object that the alarms read (docs/operations.md). Redis in the worker: the `REDIS` provider (ioredis, lazy connect).
6. Tests: duplicate delivery, partial failure, empty batch. Report the payload shape and failure behavior.
7. Email from the worker goes only through `AlertEmailSender` (`src/email`; Resend with `RESEND_API_KEY`, console without). Batch sends carry an idempotency key built from the job and the recipients, so a retried batch never emails twice.
