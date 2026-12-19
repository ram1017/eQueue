import { type NextRequest, NextResponse } from "next/server";

/** The API's session cookie: `__Host-sid` in production (Secure), `sid` locally. */
const SESSION_COOKIES = ["__Host-sid", "sid"];
/** Pages a signed-out visitor may open. */
const PUBLIC_PATHS = ["/login", "/verify"];

/**
 * Runs before every page and every `/api/*` call (Next.js 16 "proxy", formerly middleware).
 * - `/api/*`: passes the caller's real IP to the API for its rate limits (see `forwardClientIp`).
 * - Pages: route guard. Only checks that a session cookie exists, which is cheap: whether the session is still valid
 *   is the API's call, and `getMe()` sends a stale cookie to /login. Signed-out visitors go to /login?next=….
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith("/api/")) return forwardClientIp(request);
  // Next's own files (CSS, JS, images) and files from public/ never need a session: redirecting them to /login
  // leaves a signed-out visitor with an unstyled login page whose buttons do nothing.
  if (isFile(pathname)) return NextResponse.next();

  const signedIn = SESSION_COOKIES.some((name) => request.cookies.has(name));
  const isPublic = PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  if (signedIn || isPublic) return NextResponse.next();

  const login = new URL("/login", request.url);
  if (pathname !== "/") login.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(login);
}

/**
 * The /api rewrite does not tell the API who the caller is, and it passes on any X-Forwarded-For the caller made up.
 * Keep only the last entry: the address the hop in front of us saw (Next's own socket locally, the load balancer in
 * production), which a client cannot forge. The API trusts exactly one proxy hop and reads it as the client IP.
 */
export function forwardClientIp(request: NextRequest) {
  const headers = new Headers(request.headers);
  const clientIp = lastForwardedFor(request.headers.get("x-forwarded-for"));
  if (clientIp) headers.set("x-forwarded-for", clientIp);
  else headers.delete("x-forwarded-for");
  return NextResponse.next({ request: { headers } });
}

/** "203.0.113.9, 10.0.0.1" -> "10.0.0.1"; null when there is none. */
/** `/_next/...` or anything ending in an extension (`/favicon.ico`, `/next.svg`). App routes have no dots. */
export function isFile(pathname: string): boolean {
  return pathname.startsWith("/_next/") || /\.\w+$/.test(pathname);
}

export function lastForwardedFor(value: string | null): string | null {
  return value?.split(",").at(-1)?.trim() || null;
}

// Only spares the proxy work on Next's files; `isFile` above is what actually lets them through.
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
