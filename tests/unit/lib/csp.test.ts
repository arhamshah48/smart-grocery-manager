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

  it("only forces HTTPS when the app is served over it", () => {
    expect(production).toContain("upgrade-insecure-requests");
    expect(contentSecurityPolicy({ nonce: "abc", isDevelopment: false, isHttps: false })).not.toContain(
      "upgrade",
    );
  });
});
