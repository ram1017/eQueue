# apps/worker (NestJS standalone)
Background jobs. Production: AWS Lambda triggered by SQS. Local: a plain Node runner reading the same queue interface.
```
src/
  handlers/  persist-booking, update-eta, no-show-sweep, reconcile
  main.ts    local runner
  lambda.ts  Lambda entry (batch of SQS records)
```
Rules: every handler is idempotent, processes batches, and sends failures to the dead-letter queue.
