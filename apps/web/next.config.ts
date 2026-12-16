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
