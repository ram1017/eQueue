import type { NestApplicationOptions } from '@nestjs/common';

/**
 * Options every Nest app here is created with (main.ts, and the e2e test that checks shutdown).
 * `forceCloseConnections`: on shutdown, close every open HTTP connection instead of waiting for it to go idle. The web
 * app's /api proxy reuses keep-alive connections and live streams reconnect over them, so they never go idle: without
 * this an old API process kept running after a restart (dev watch or deploy) and kept answering with old code.
 * In production the load balancer stops sending to an instance before it gets SIGTERM, so nothing in flight is cut.
 */
export const APP_OPTIONS = { forceCloseConnections: true } as const satisfies NestApplicationOptions;
