import { describe, expect, it } from "vitest";
import { contentSecurityPolicy } from "@/lib/security/csp";

describe("contentSecurityPolicy", () => {
  const production = contentSecurityPolicy({ nonce: "abc", isDevelopment: false, isHttps: true });

  it("runs only scripts that carry the nonce", () => {
    const scripts = production.split("; ").find((directive) => directive.startsWith("script-src"));
    expect(scripts).toBe("script-src 'self' 'nonce-abc' 'strict-dynamic'");
  });

  it("stops other sites from framing the app", () => {
    expect(production).toContain("frame-ancestors 'none'");
  });

  it("lets the browser listen to Supabase, and talk to nobody else", () => {
    const connect = (supabaseUrl?: string) =>
      contentSecurityPolicy({ nonce: "abc", supabaseUrl, isDevelopment: false, isHttps: true })
        .split("; ")
        .find((directive) => directive.startsWith("connect-src"));
    expect(connect("https://abc.supabase.co")).toBe("connect-src 'self' wss://abc.supabase.co");
    expect(connect()).toBe("connect-src 'self'");
  });

  it("allows the CAPTCHA only when there is one", () => {
    const withCaptcha = { nonce: "abc", hasCaptcha: true, isDevelopment: false, isHttps: true };
    expect(contentSecurityPolicy(withCaptcha)).toContain("frame-src https://challenges.cloudflare.com");
    expect(production).not.toContain("cloudflare");
  });

  it("only forces HTTPS when the app is served over it", () => {
    expect(production).toContain("upgrade-insecure-requests");
    expect(contentSecurityPolicy({ nonce: "abc", isDevelopment: false, isHttps: false })).not.toContain(
      "upgrade",
    );
  });
});
