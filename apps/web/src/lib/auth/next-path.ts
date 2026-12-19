/**
 * Where to go after signing in: the `next` the route guard added, if it is a path on this site. Anything else
 * (`https://evil.example`, `//evil.example`) falls back to home, so the login page cannot be used to redirect away.
 */
export function safeNextPath(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return "/";
  return value;
}

/** The `next` of the current page, read in the browser at the moment it is needed. */
export function currentNextPath(): string {
  return safeNextPath(new URLSearchParams(window.location.search).get("next"));
}

/** `/verify?phone=…&next=…` and friends: keeps `next` along the sign-in steps. */
export function withNext(path: string, next: string): string {
  if (next === "/") return path;
  return `${path}${path.includes("?") ? "&" : "?"}next=${encodeURIComponent(next)}`;
}
