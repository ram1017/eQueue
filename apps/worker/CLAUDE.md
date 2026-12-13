# apps/worker
- Handlers in src/handlers, one file per job type. Lambda entry (lambda.ts) and local runner (main.ts) call the same handlers.
- Idempotent always: duplicate delivery must be harmless (ON CONFLICT DO NOTHING, upserts, check-before-update).
- Process SQS records as a batch; return partial batch failures; poison messages go to the DLQ.
- Use the Neon pooled DATABASE_URL, small pool size (1-2) per Lambda container. Never open a client per record.
- No business rules here: import them from @equeue/domain. See skill worker-job.
