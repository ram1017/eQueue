# apps/mobile (Expo)
React Native app for iOS and Android, using the same API as the web. Expo SDK 58, expo-router, NativeWind 5 (Tailwind classes in React Native).

**Now:** sign-in (email, code, name), staying signed in, log out, the Home screen, the event page (join, Notify me) and the live tracker. The Search, Scan, Activity and Me tabs are still placeholders. Screens mirror `apps/web`, with two agreed differences: the event page and the full-screen live tracker have their own look and animations, and the tab bar's highlight slides to the tab you tap.

## Run
```
pnpm --filter mobile start
```
Install **Expo Go** on your phone (same Wi-Fi as the computer) and scan the QR in the terminal. Run `pnpm dev` too: the app calls the web app's `/api` on your computer (port 3000). `pnpm dev` does not start the mobile app.

`pnpm --filter mobile lint | typecheck | test`

## Good to know
- Live updates: `src/lib/live`. `useLiveBooking(booking)` follows one booking while its screen is in front and the app is open.
- Sign-in: `src/lib/auth/session.ts` holds the session (encrypted on the phone) and the API client. `src/app/_layout.tsx` decides which screens a person may see.
- The API address is found automatically in development. A real build needs `EXPO_PUBLIC_API_URL`, e.g. `https://your-domain/api`.
- Colors and sizes come from `packages/tokens/theme.css`, through `src/global.css`.
- Fonts: use `font-body`, `font-body-medium`, `font-body-semibold`, `font-display`, `font-display-bold` and `font-code`, not `font-sans` with `font-bold`. In React Native every weight is its own font.
- `nativewind` and `react-native-css` are release candidates, pinned to exact versions. Update them together, then bundle both platforms (`pnpm --filter mobile exec expo export`).
