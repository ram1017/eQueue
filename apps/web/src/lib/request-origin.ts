import { headers } from "next/headers";

/**
 * This site's origin as the visitor reached it ("http://localhost:3000", "https://equeue.in"), for links that leave
 * the browser: QR codes and shared links. Behind a proxy it trusts `x-forwarded-proto` and `x-forwarded-host`.
 */
export async function requestOrigin(): Promise<string> {
  const list = await headers();
  const host = list.get("x-forwarded-host") ?? list.get("host") ?? "localhost:3000";
  // Development is plain http, also from a phone on the LAN (http://192.168…:3000).
  const proto = list.get("x-forwarded-proto") ?? (process.env.NODE_ENV === "production" ? "https" : "http");
  return `${proto.split(",")[0]?.trim()}://${host}`;
}
