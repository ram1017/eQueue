---
name: auth-otp
description: Phone OTP login, JWT session and abuse limits. Use for sign-in, verify, resend, rate limits and the one-booking-per-person rules.
---
# Phone OTP auth
- `POST /auth/otp/send`: normalize phone, check rate limits (`rl:{phone}`, `rl:{ip}`), create a 6-digit code, store only its hash in `otp:{phone}` with 5 min TTL and 5 tries, send via the SmsProvider interface (provider is undecided; keep it behind an interface, with a console implementation for dev). Resend allowed after 30 s.
- `POST /auth/otp/verify`: compare hash in constant time, count tries, on success create or find the user (set `verified_at`), issue JWT in an httpOnly, secure, sameSite cookie plus refresh. Delete the OTP key.
- Roles: customer, host (a verified user can host; no separate signup).
- Limits enforced elsewhere but defined here: 1 booking per person per event, 3 active bookings total, party size cap per event. Rules live in `@equeue/domain`; the join script enforces them atomically.
- Never log codes or full phone numbers. Dev mode may print the code to the console only.
- Tests: wrong code, expired code, too many tries, resend too early, rate limit, repeat verify.
Later (do not build now): ID checks, no-show strikes, device signals.
