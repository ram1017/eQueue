# Plan: web UI first, then features, then Expo parity

Status: **proposal, waiting for owner's go**. Nothing in this plan has been built yet.

Flow (from the owner):
1. Build every page UI in Next.js (mobile + desktop), backed by mock data.
2. Add features one at a time (OTP login, events, booking, live queue, host console), wiring API and backend.
3. After each feature works on web, build the same feature in Expo.

Source of truth for screens: `docs/ui/equeue-ui-reference.html` (dark "obsidian + lime" theme, 15 screens + 6 modals, desktop and phone variants).

---

## Phase 0: foundation (before any screen)

Each step is one small PR.

| # | Step | Files (approx.) | Notes |
|---|---|---|---|
| 0.1 | **Tokens and fonts** | `packages/tokens/theme.css`, `apps/web/src/app/globals.css`, `layout.tsx` | Add the missing reference colors: soft-lime `#E6FFCE`, forest-ink `#101A15`, open `#8BF0C5`, alert `#FFA5A5`. Load Manrope, Space Grotesk and DM Mono with `next/font` (built in, no new dependency). Remove the create-next-app leftovers (Geist, light/dark `:root` vars, Arial). |
| 0.2 | **Contracts for UI data** | `packages/contracts/src/*` | Zod schemas the screens need: `Event`, `EventSummary`, `Booking`, `LiveBooking` (ahead, etaMinutes, arriveBy, status), `Me`, `HostConsole`. Contracts first, so mocks and the later API share one shape. |
| 0.3 | **API client with mock mode** | `apps/web/src/lib/api.ts`, `src/lib/mocks/*`, `.env.example` | `api.ts` returns fixtures (parsed by the contracts) when `NEXT_PUBLIC_API_MOCK=1`. Screens never know whether data is mocked, so step 2 swaps the source without touching UI. |
| 0.4 | **App shell and layouts** | `src/app/(auth)`, `(app)`, `(host)` route groups | `(auth)`: no nav. `(app)`: **bottom nav** below `md` (Home, Search, Scan, Scheduled, Me; Scan is a centre FAB) and **top nav** from `md` (logo, Enter code button, bell, avatar). `(host)`: top nav only. |
| 0.5 | **UI primitives** | `src/components/ui/*` | Button (lime / ink / ghost), Chip, PillTabs (link-based), Ticket card, StatTile, Input, OtpInput, Stepper (−/+), ProgressBar, Ring, Lane, ScreenHeader (‹ title ⋯), Skeleton, EmptyState, ErrorState, **ResponsiveModal** (bottom sheet < `md`, centred dialog ≥ `md`, focus trap, Escape). Logic (lane truncation, ring math) goes in `src/lib/` or `@equeue/domain`, not in JSX. |
| 0.6 | **Test setup** | `apps/web` config | Needs **new dev dependencies** (Vitest + React Testing Library + jsdom). Ask before adding. Tests cover Lane truncation, Ring math, OtpInput, ResponsiveModal behaviour. |

### Responsive rules (all screens)
- Design at 360 px first, then check **360, 768, 1280 and 1440 px** (1440 is the standard laptop target).
- Content is centred with a max width of `max-w-6xl` (1152 px) up to `xl`, `max-w-7xl` (1280 px) from `xl`, so 1440 px gets roomy side margins, not stretched lines. Use `xl:` for laptop refinements: larger display numerals, more padding, 3-column ticket grids where lists allow.
- `md` switches the nav (bottom → top) and modals (sheet → dialog). `lg` adds grids where the reference shows them: ticket lists in 2 columns, host stat tiles 4 across, login split into brand panel + form.
- 44 px touch targets, primary button within thumb reach on mobile, `motion-reduce:` variants on ring, lane pop and live pulse.
- Every screen has loading skeleton, empty, error-with-retry and offline states.

---

## Phase 1: all screens as UI (mock data)

Grouped so each group is one reviewable PR (about 5 files or fewer). Route names come from the reference.

| Group | Screens / routes | Modals | Reference function |
|---|---|---|---|
| A. Auth | `/login` (phone), `/verify` (OTP) | none | `login()` |
| B. Home tabs | `/` Upcoming, `/search`, `/scheduled`, `/past`, `/create` (shared layout: greeting, Join CTA card with code input, pill tabs) | Enter code | `home()` |
| C. Event + booking | `/e/[code]` (image, tiles: in queue / est. wait / max group, Book a slot) | Confirm booking, Booking limit reached | `event()` |
| D. Live queue | `/bookings/[id]` tracker: Live chip, minutes to go + people ahead, progress bar, lane (first 10 boxes, then dots, then You) | Leave queue, Your turn | `tracker()`, `liveScr()` |
| E. Host | `/events/new`, `/events/[id]/done` (code + QR), `/host/[eventId]` (4 tiles, Next up + Call next, queue list, Pause / Close) | Share event | `create()`, `created()`, `consoleScr()` |
| F. Profile | `/me` (avatar, verified chip, 3 stat tiles, settings rows, Log out) | none | `profile()` |

Done for each group: lint + typecheck pass, component tests for any logic, manually checked at 360, 768, 1280 and 1440 px with a list of what was checked.

---

## Phase 2: features, one vertical slice at a time

Each slice follows **contracts → API → worker (if needed) → web wiring → tests → Expo**. The mock for that slice is switched off when the real endpoint lands.

| # | Feature | Skills | Web screens it brings to life |
|---|---|---|---|
| F0 | Backend skeleton: Nest API boots, health check, local Postgres + Redis, first migration | add-api-endpoint, db-migration | none |
| F1 | OTP login + JWT session + route guard | auth-otp | A |
| F2 | Create event, code + QR, My events | add-api-endpoint, db-migration | E (create, done), B Create tab |
| F3 | Code lookup + booking (Redis join, persist job, limits) | queue-engine, worker-job | C, Enter code modal |
| F4 | Live position + ETA over SSE (`useLiveBooking`) | queue-engine | D |
| F5 | Host console: call next, serve, skip, pause, close | queue-engine, worker-job | E (console) |
| F6 | My bookings tabs, leave queue, Your turn | add-api-endpoint | B tabs, D modals |
| F7 | Profile stats, search | add-api-endpoint | F, B Search |

---

## Phase 3: Expo parity after each feature

**M0 (once, before the first mobile screen):** scaffold `apps/mobile` with expo-router + NativeWind, decide how tokens reach React Native (README open item), and decide where shared client code lives (see Q5).

Then after every Fn is merged on web, run the `mobile-screen` skill for that feature's screens and record parity in a table (feature, web done, mobile done, differences).

Proposed process change (not applied yet, needs your go):
- Add to root `CLAUDE.md`, Working rules: *"A feature is done on web when its flow works end to end with tests. Only then start its Expo version with the mobile-screen skill; record it in docs/plans/parity.md."*
- Extend the existing `mobile-screen` skill (instead of creating a new one) with: read the feature's web PR first, reuse the shared hooks package, fill the parity row.

---

## Owner decisions (2026-12-14)

1. Brand on screens: **eQueue** (ignore "Qline" in the reference).
2. One live screen at `/bookings/[id]`: tracker layout (ring, lane) plus the steps row.
3. Dark theme only for v1; light theme decided later.
4. Test dependencies are added only when a step first needs them (step 0.6 waits until then).
5. `packages/client`: explained, waiting for decision (see below).
6. QR: placeholder in Phase 1, libraries picked in F2/F3.
7. Search: one main search box that matches event name **and** code. No places for now.

### Design direction
- The reference HTML is a **guide to the look**, not code to copy. It may contain mistakes; do not port its CSS.
- Build with **Tailwind utilities**, custom values only through `packages/tokens/theme.css`. Nothing may break at 360, 768, 1280 or 1440 px.
- Richer look, same philosophy (dark obsidian, lime accent, huge numerals, ticket cards, pill tabs). Add tasteful motion and effects where they help: subtle radial glows on panels, glass-like cards, live pulse, ring/progress transitions, lane pop-and-shift, sheet slide-up, button press and hover states, skeleton shimmer. All animation has a `motion-reduce:` fallback, and CSS/Tailwind only (no animation library without asking).

### Open: `packages/client`
Would hold the code both web and Expo run: the typed API client (fetch + contracts parsing, auth token), and framework-light React hooks (`useLiveBooking`, `useMyBookings`, `useOtpTimer`). UI stays per app. Without it, mobile would copy these files from web.
