/**
 * "203.0.113.9, 10.0.0.1" -> "10.0.0.1"; null when there is none. The last entry is the address the hop in front of
 * Next saw (Next's own socket locally, the load balancer in production), which a client cannot forge. Used by the /api
 * proxy and by server actions, so the API's per-network limits see the visitor, not the web server.
 */
export function lastForwardedFor(value: string | null): string | null {
  return value?.split(",").at(-1)?.trim() || null;
}
