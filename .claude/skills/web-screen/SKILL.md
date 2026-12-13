---
name: web-screen
description: Build or change a screen in apps/web (Next.js App Router, Tailwind v4) from the wireframes: home tabs, event page, queue tracker, host console, modals.
---
# Web screen
1. Identify the screen, route and API calls. Open `docs/ui/equeue-ui-reference.html` and grep for the screen name; read only that block (the file is large). Wireframe rules: yellow/lime accent from tokens on a dark or light surface, huge numerals for position and wait, ticket-style cards, pill tabs. Home tabs: Upcoming, Search, Scheduled, Past, Create. Tracker: a ring with people ahead, minutes to go, then the lane (first 10 boxes, then dots, then the You box).
2. Server component fetches data via `src/lib/api.ts` (types from `@equeue/contracts`). Add `"use client"` only for interaction (SSE hook, forms, modals).
3. Styling: Tailwind utilities with token colors (`bg-bg`, `text-lime`, `border-line`). No hex values in components. Mobile first at 360px, 44px touch targets, `motion-reduce` variants for animation.
4. Modals: bottom sheet on small screens, centered dialog on desktop; one component, two layouts. Trap focus, close on Escape.
5. Live data: `useLiveBooking(id)` hook wraps SSE with auto-reconnect and a polling fallback. Keep logic in hooks so the mobile app can reuse it.
6. States: loading skeleton, empty, error with retry, offline.
7. Check by running `pnpm --filter web dev` at 360px, 768px, 1280px and 1440px widths (1440 is the standard laptop target); list what you verified. Component test for logic-heavy parts (lane truncation, ring math).
