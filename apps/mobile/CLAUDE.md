# apps/mobile (Expo, later)
- Expo (React Native) with expo-router and NativeWind. TypeScript strict.
- Reuse @equeue/contracts, @equeue/domain and token colors. Never copy business rules into screens.
- Screens mirror apps/web one to one and the design reference docs/ui/equeue-ui-reference.html (grep, do not read whole); navigation: bottom tabs Home, Search, Scan, Scheduled, Me; modals as bottom sheets. Use skill mobile-screen.
- SSE on React Native needs a library or polling fallback: ask before choosing one.
- pnpm monorepo with Metro needs explicit config: ask before changing Metro or workspace settings.
