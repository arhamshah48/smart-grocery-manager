import { afterEach, describe, expect, it, vi } from "vitest";
import { missingEnv, siteUrl } from "@/lib/env";

afterEach(() => vi.unstubAllEnvs());

describe("missingEnv", () => {
  it("names what is missing", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "not a url");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    expect(missingEnv()).toEqual(["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]);
  });
});

describe("siteUrl", () => {
  it("prefers SITE_URL and drops the trailing slash", () => {
    vi.stubEnv("SITE_URL", "https://groceries.example.com/");
    expect(siteUrl()).toBe("https://groceries.example.com");
  });

  it("uses the lasting address in production, and each preview's own address", () => {
    vi.stubEnv("SITE_URL", "");
    vi.stubEnv("VERCEL_URL", "app-abc123.vercel.app");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "app.vercel.app");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(siteUrl()).toBe("https://app.vercel.app");
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(siteUrl()).toBe("https://app-abc123.vercel.app");
  });
});
