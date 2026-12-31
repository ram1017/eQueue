# packages/tokens
Design tokens. `theme.css` holds the Tailwind v4 `@theme` colors and fonts for web. Mobile imports the same file (`apps/mobile/src/global.css`; NativeWind 5 reads Tailwind v4 themes), so there is no JS copy. Change brand colors here only. One exception: the splash screen in `apps/mobile/app.json` cannot read CSS and repeats `--color-bg`.
