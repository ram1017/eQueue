# Decisions (add new ones at the top)

| Decision | Why | Revisit when |
|---|---|---|
| Monorepo, one Postgres | shared types and rules; no sync problems | separate teams own parts |
| NestJS API + worker | modules, built-in OpenAPI, shares code with the worker | never needed to change soon |
| Neon Postgres | serverless, pooler for Lambda, branching per PR in CI | free-tier limits or cold starts hurt |
| Drizzle ORM | schema control (partial and trigram indexes), tiny bundle | the owner struggles with SQL: switch to Prisma inside `packages/db` |
| Redis sorted set for the live queue | rank is one command | none |
| Persist via SQS + Lambda | DB hiccups cannot fail a booking; bursts scale | job volume is tiny: use an in-process queue |
| No MongoDB or Cassandra | about 17 to 170 writes/s | tens of thousands of writes/s or multi-region |
| Phone OTP, no passwords | identity and abuse control | add ID checks later |
| Expo for mobile | shares TypeScript contracts and domain rules with web | native-only features needed |
| Tailwind v4, tokens in CSS | core utilities from Tailwind, custom colors in `packages/tokens/theme.css` | brand colors change: edit that one file |
