/** The web app's port in development. Its /api proxy forwards to the API and keeps the per-network limits right. */
const WEB_DEV_PORT = 3000;

/**
 * Where the app sends its API calls: `EXPO_PUBLIC_API_URL` in a real build, else the web app on the computer that
 * serves this app. A phone cannot use "localhost" (that is the phone itself), so the computer's address comes from Expo.
 */
export function apiBaseUrl({ configured, devHost }: { configured?: string; devHost?: string }): string {
  if (configured) return configured.replace(/\/+$/, "");
  const computer = devHost?.split(":")[0];
  if (computer) return `http://${computer}:${WEB_DEV_PORT}/api`;
  throw new Error("Set EXPO_PUBLIC_API_URL to build the app, e.g. https://your-domain/api");
}
