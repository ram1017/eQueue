import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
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
