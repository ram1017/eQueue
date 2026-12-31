import expoConfig from "eslint-config-expo/flat.js";
import { defineConfig } from "eslint/config";

export default defineConfig([
  ...expoConfig,
  // Stated, not detected: eslint-plugin-react's detection does not work with ESLint 10 yet.
  { settings: { react: { version: "19.3" } } },
  { ignores: [".expo/**", "dist/**"] },
]);
