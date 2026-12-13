# apps/web (Next.js App Router, Tailwind v4)
- Server components by default; add "use client" only for interactivity (SSE, forms, animation).
- Data only from the API via src/lib/api.ts, typed with @equeue/contracts. Never import @equeue/db.
- Styling: Tailwind utilities. Colors and fonts come from tokens (bg-bg, text-lime, border-line). Do not hard-code hex values in components.
- Mobile first: design for 360px width, then scale up; every page must also look right at 768, 1280 and 1440px (standard laptop; use `xl:` for laptop refinements, content max-w-7xl). Touch targets 44px. Respect prefers-reduced-motion.
- Screens follow the design reference docs/ui/equeue-ui-reference.html (large: grep for the screen, read only that part) and the wireframes in docs/ (home tabs, event page, tracker, host console, modals as sheets on mobile and dialogs on desktop). Use skill web-screen.
- Keep components small and reusable: ui/ (Button, Chip, Tabs, Ticket, Ring, Lane) then feature components. Anything reusable on mobile should keep logic in hooks, not JSX.
