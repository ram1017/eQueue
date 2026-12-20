---
name: auth-otp
description: One-time-code login by phone or email, session cookie and abuse limits. Use for sign-in, verify, resend, rate limits and the one-booking-per-person rules.
---
# OTP auth (phone or email)
- One field, `{ contact }`: `parseContact` (`@equeue/domain`) makes it `{ channel: "phone", address: E.164 }` (an Indian mobile) or `{ channel: "email", address: lower-case }`. A phone and an email are separate accounts (no linking).
- `POST /auth/otp/send`: resend gate (30 s), rate limits (`rl:otp-send:{channel}:{address}`, `rl:otp-send:ip:{ip}`), create a 6-digit code, store only its HMAC in `otp:{channel}:{address}` with 5 min TTL and 5 tries. Send a phone code via `SmsProvider` (vendor undecided; console in dev) and an email code via `EmailSender` (Resend's HTTP API with `RESEND_API_KEY` and `EMAIL_FROM`; console in dev without a key). A failed send deletes the code and answers 503 `SEND_FAILED`.
- `POST /auth/otp/verify`: count the try atomically (Lua), compare the HMAC in constant time, delete the key (only the request that deletes it wins), then upsert the user by phone or email (set `verified_at`) and `SignInService.signIn()`: a session row in Postgres and an httpOnly `sid` cookie. No JWTs.
- Roles: customer, host (a verified user can host; no separate signup).
- Limits enforced elsewhere but defined here: 1 booking per person per event (no cap across events), party size cap per event. Rules live in `@equeue/domain`; the join script enforces them atomically. Every rate-limit number lives in `packages/domain/src/rate-limits.ts`.
- Never log codes, full phone numbers or full emails (`redactContact`). Dev mode may print the code to the console only.
- Tests: wrong code, expired code, too many tries, resend too early, rate limit, repeat verify, email in any letter case, a phone code refused for an email, send failure. Fake `SmsProvider` and `EmailSender` in tests; never call Resend from tests.
Later (do not build now): ID checks, no-show strikes, device signals.
