---
name: auth-otp
description: One-time-code login by phone or email, session cookie and abuse limits. Use for sign-in, verify, resend, rate limits and the one-booking-per-person rules.
---
# OTP auth (email)
- One field, `{ email }`: the contract trims and lower-cases it (`parseEmail` in `@equeue/domain` for the web). Sign-in by phone (SMS) was removed on 2026-12-28; old phone-only rows may exist (`users.phone` kept), with no way to sign in again.
- `POST /auth/otp/send`: resend gate (30 s), rate limits (`rl:otp-send:email:{address}`, `rl:otp-send:ip:{ip}`), create a 6-digit code, store only its HMAC in `otp:email:{address}` with 5 min TTL and 5 tries. Send it via `EmailSender` (Resend's HTTP API with `RESEND_API_KEY` and `EMAIL_FROM`; console in dev without a key). A failed send deletes the code and answers 503 `SEND_FAILED`.
- `POST /auth/otp/verify`: count the try atomically (Lua), compare the HMAC in constant time, delete the key (only the request that deletes it wins), then upsert the user by email (set `verified_at`) and `SignInService.signIn()`: a session row in Postgres and an httpOnly `sid` cookie. No JWTs.
- Roles: customer, host (a verified user can host; no separate signup).
- Limits enforced elsewhere but defined here: 1 booking per person per event (no cap across events), party size cap per event. Rules live in `@equeue/domain`; the join script enforces them atomically. Every rate-limit number lives in `packages/domain/src/rate-limits.ts`.
- Never log codes or full emails (`redactEmail`). Dev mode may print the code to the console only.
- Tests: wrong code, expired code, too many tries, resend too early, rate limit, repeat verify, email in any letter case, one address's code refused for another, send failure. Fake `EmailSender` in tests; never call Resend from tests.
Later (do not build now): ID checks, no-show strikes, device signals.
