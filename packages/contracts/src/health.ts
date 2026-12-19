import { z } from "zod";

/** `GET /health` (liveness): the process is up. Never touches Postgres or Redis, so a slow database cannot get a healthy process restarted. */
export const HealthSchema = z.object({ status: z.literal("ok") });
export type Health = z.infer<typeof HealthSchema>;

/** State of one dependency the API needs to serve requests. */
export const DependencyStateSchema = z.enum(["up", "down"]);
export type DependencyState = z.infer<typeof DependencyStateSchema>;

/**
 * `GET /ready` (readiness): 200 with `status: "ok"` when Postgres and Redis both answer, otherwise 503 with
 * `status: "degraded"`, so the load balancer stops sending traffic to this instance until they are back.
 */
export const ReadinessSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  postgres: DependencyStateSchema,
  redis: DependencyStateSchema,
});
export type Readiness = z.infer<typeof ReadinessSchema>;
