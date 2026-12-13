---
name: mobile-screen
description: Build or change a screen in apps/mobile (Expo React Native with NativeWind) mirroring the web screen. Use only after the web flow works.
---
# Mobile screen
1. Grep `docs/ui/equeue-ui-reference.html` for the screen and find the matching web screen and reuse its hooks, `@equeue/contracts` types and `@equeue/domain` rules. Do not copy business logic into the screen.
2. expo-router file route; NativeWind classes with colors from the tokens package (JS export). Bottom tabs: Home, Search, Scan, Scheduled, Me. Modals as bottom sheets.
3. Use native pieces: SafeArea, FlatList for long lists, `expo-camera` or barcode scanning for the code QR, push notifications later.
4. Live updates: SSE needs a library or polling on React Native; ask before choosing.
5. Test on iOS and Android sizes. Report differences from web in one list.
Ask before changing Metro, babel or workspace config.
