# apps/web (Next.js + Tailwind v4)
Customer and host screens. Never talks to the database, only to the API.
```
src/app/
  (auth)/login, verify
  (app)/ page (home tabs), search, scheduled, past, create
  e/[code]            event page
  bookings/[id]       queue tracker (ring + box lane)
  host/[eventId]      host console
  me                  profile
src/components/  ui (button, chip, tabs, ticket, ring, lane) and feature components
src/lib/         api client, SSE hook
```
Styling: Tailwind utilities; custom colors and fonts come from `@equeue/tokens/theme.css`.
