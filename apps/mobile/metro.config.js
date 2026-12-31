const { getDefaultConfig } = require("expo/metro-config");
const { withNativewind } = require("nativewind/metro");

// Expo finds the pnpm workspace by itself; the only addition is NativeWind, which compiles the Tailwind classes.
module.exports = withNativewind(getDefaultConfig(__dirname));
