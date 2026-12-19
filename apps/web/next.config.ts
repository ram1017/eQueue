import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Dev only: let phones on the local network load the dev server (e.g. http://10.20.30.127:3000).
  // Without this Next blocks their dev requests, the page never hydrates and no button works.
  allowedDevOrigins: ["10.*.*.*", "192.168.*.*", "172.*.*.*"],
  // Old home tabs, folded into Upcoming and Activity. Temporary, so they can be reused later.
  async redirects() {
    return [
      { source: "/scheduled", destination: "/", permanent: false },
      { source: "/past", destination: "/activity", permanent: false },
      { source: "/create", destination: "/activity?view=hosted", permanent: false },
    ];
  },
  // Browser calls go to /api/* on this origin and are passed to the API, so its session cookie is first-party
  // (no CORS, SameSite works). Server components call API_URL directly (src/lib/api/server.ts).
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${process.env.API_URL ?? "http://localhost:4000"}/:path*` }];
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
