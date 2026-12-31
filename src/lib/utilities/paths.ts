import type { Route } from "next";

export const HOME_PATH = "/dashboard" satisfies Route;

/**
 * Where to go after signing in. The value comes from the address bar, so only paths inside
 * this app are accepted. Anything else could send someone to a look-alike site.
 */
export function safeNextPath(value: unknown, fallback: Route = HOME_PATH): Route {
  if (typeof value !== "string" || !value.startsWith("/")) return fallback;
  try {
    const base = "http://internal.invalid";
    const url = new URL(value, base);
    if (url.origin !== base || value.includes("\\")) return fallback;
    // Resolving can turn "/x/..//evil.example" into "//evil.example", which browsers treat as another site.
    if (url.pathname.startsWith("//")) return fallback;
    return `${url.pathname}${url.search}` as Route;
  } catch {
    return fallback;
  }
}

export function withNext(path: Route, next: Route): Route {
  return next === HOME_PATH ? path : (`${path}?next=${encodeURIComponent(next)}` as Route);
}
