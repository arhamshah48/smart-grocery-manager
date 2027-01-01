import { NextResponse, type NextRequest } from "next/server";
import { missingEnv, supabaseEnv } from "@/lib/env";
import { contentSecurityPolicy } from "@/lib/security/csp";
import { redirectWithSession, refreshSession } from "@/lib/supabase/proxy";
import { HOME_PATH, safeNextPath } from "@/lib/utilities/paths";

/** Pages for people who are signed out. Everything not listed here needs a session. */
const SIGNED_OUT_PAGES = ["/login", "/signup"];
const PUBLIC_PATHS = [
  ...SIGNED_OUT_PAGES,
  "/forgot-password",
  "/reset-password",
  "/auth/confirm",
  "/setup-required",
];

export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = contentSecurityPolicy({
    nonce,
    supabaseUrl: missingEnv().length === 0 ? supabaseEnv().url : undefined,
    hasCaptcha: Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY),
    isDevelopment: process.env.NODE_ENV === "development",
    isHttps: request.nextUrl.protocol === "https:",
  });
  // Next.js reads the nonce from this header and adds it to its own scripts.
  request.headers.set("x-nonce", nonce);
  request.headers.set("Content-Security-Policy", csp);

  const response = await route(request);
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

async function route(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;

  if (pathname === "/health") return NextResponse.next({ request: { headers: request.headers } });
  if (missingEnv().length > 0) {
    return NextResponse.rewrite(new URL("/setup-required", request.url), {
      request: { headers: request.headers },
    });
  }

  const { response, state } = await refreshSession(request);

  if (state === "signed-out" && !PUBLIC_PATHS.includes(pathname)) {
    const login = new URL("/login", request.url);
    const next = `${pathname}${search}`;
    if (next !== "/" && next !== HOME_PATH) login.searchParams.set("next", next);
    return redirectWithSession(login, response);
  }
  if (state === "signed-in" && (pathname === "/" || SIGNED_OUT_PAGES.includes(pathname))) {
    return redirectWithSession(
      new URL(safeNextPath(request.nextUrl.searchParams.get("next")), request.url),
      response,
    );
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|offline.html|.*\\.(?:svg|png|jpg|jpeg|webp|ico|txt)$).*)",
  ],
};
