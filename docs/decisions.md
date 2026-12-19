# Decisions (add new ones at the top)

| Decision | Why | Revisit when |
|---|---|---|
| Someone else's event answers 404, not 403 (2026-12-19) | Event ids cannot be probed; the contract already said "null when missing or not yours" | Shared co-host access: then 403 for "exists, not allowed" |
| QR codes with `qrcode`, built into an SVG path on the server (2026-12-19) | Widely used, no QR code in the browser bundle; dark on white with a quiet zone scans reliably | Printable posters or a branded QR |
| Sign in with a phone (SMS) or an email; each is a separate account, no linking (2026-12-19) | Email codes reach people now, while the SMS vendor and DLT registration are pending; separate accounts keep the change small | People want one account for both: add "link email/phone" with a second verification |
| Email codes through Resend's HTTP API with plain `fetch`, no SDK; replaced a Cloudflare Email Sending worker before it shipped (2026-12-19) | Free plan (100/day, 3,000/month) is enough for testing; no worker to deploy or secret to share; one HTTP call needs no library | Volume passes the free plan, or we need inbound email or a second region |
| Sessions in an httpOnly cookie, stored in Postgres (`sessions`), via `@nestjs/authentication`; not JWTs (2026-12-19) | Revocable at once (logout, sign out everywhere); survives a Redis outage so a full queue is not logged out; the cookie also authenticates SSE | Mobile app needs tokens: add bearer tokens from the same package |
| Web calls the API through its own `/api/*` rewrite (2026-12-19) | Cookie stays first-party, no CORS; `proxy.ts` forwards only the last X-Forwarded-For entry and the API trusts one proxy hop | The API gets its own public domain |
| New users name themselves after the first OTP (`/welcome`, `PUT /me`); `Me.name` is nullable (2026-12-19) | The phone is the only thing known at first sign-in; hosts need a name in the queue | - |
| Monorepo, one Postgres | shared types and rules; no sync problems | separate teams own parts |
| NestJS API + worker | modules, built-in OpenAPI, shares code with the worker | never needed to change soon |
| Neon Postgres | serverless, pooler for Lambda, branching per PR in CI | free-tier limits or cold starts hurt |
| Drizzle ORM | schema control (partial and trigram indexes), tiny bundle | the owner struggles with SQL: switch to Prisma inside `packages/db` |
| Redis sorted set for the live queue | rank is one command | none |
| Persist via SQS + Lambda | DB hiccups cannot fail a booking; bursts scale | job volume is tiny: use an in-process queue |
| No MongoDB or Cassandra | about 17 to 170 writes/s | tens of thousands of writes/s or multi-region |
| One-time codes (phone or email), no passwords | identity and abuse control | add ID checks later |
| Expo for mobile | shares TypeScript contracts and domain rules with web | native-only features needed |
| Tailwind v4, tokens in CSS | core utilities from Tailwind, custom colors in `packages/tokens/theme.css` | brand colors change: edit that one file |
