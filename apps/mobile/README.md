# apps/mobile (Expo)
React Native app for iOS and Android, using the same API as the web. Expo SDK 58, expo-router, NativeWind 5 (Tailwind classes in React Native).

**Now:** the app shell: fonts, the brand theme and five tabs (Home, Search, Scan, Activity, Me) with placeholder screens. Screens mirror `apps/web`, with two agreed differences: the event page has its own animations, and the tab bar's highlight slides to the tab you tap.

## Run
```
pnpm --filter mobile start
```
Install **Expo Go** on your phone (same Wi-Fi as the computer) and scan the QR in the terminal. `pnpm dev` does not start the mobile app.

`pnpm --filter mobile lint | typecheck | test`

## Good to know
- Colors and sizes come from `packages/tokens/theme.css`, through `src/global.css`.
- Fonts: use `font-body`, `font-body-bold`, `font-display` and `font-code`, not `font-sans` with `font-bold`. In React Native every weight is its own font.
- `nativewind` and `react-native-css` are release candidates, pinned to exact versions. Update them together, then bundle both platforms (`pnpm --filter mobile exec expo export`).
