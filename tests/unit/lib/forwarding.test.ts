import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { attempt } from "@/lib/attempt";
import { success } from "@/lib/errors";
import { fetchForwarding, visitorAddress } from "@/lib/supabase/fetch";

const sent = vi.fn<typeof fetch>(async () => new Response());
beforeEach(() => vi.stubGlobal("fetch", sent));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  sent.mockClear();
});

describe("telling Supabase who is asking", () => {
  const publicHeaders = { apikey: "public", authorization: "Bearer public" };
  const headersFor = async (path: string, address: string | undefined = "203.0.113.7") => {
    await fetchForwarding(address)(`https://abc.supabase.co${path}`, { headers: publicHeaders });
    return new Headers(sent.mock.lastCall![1]!.headers);
  };

  it("uses the secret key for sign-in requests only", async () => {
    vi.stubEnv("SUPABASE_SECRET_KEY", "secret");
    const signIn = await headersFor("/auth/v1/token?grant_type=password");
    expect([signIn.get("apikey"), signIn.get("sb-forwarded-for"), signIn.get("authorization")]).toEqual([
      "secret",
      "203.0.113.7",
      null,
    ]);
    for (const path of [
      "/rest/v1/purchases",
      "/rest/v1/rpc/x?next=/auth/v1/token",
      "/storage/v1/object/receipts/a.jpg",
      "/auth/v1/user",
      "/auth/v1/admin/users",
      "/auth/v1/token/../admin/users",
    ]) {
      const headers = await headersFor(path);
      expect(headers.get("apikey"), path).toBe("public");
      expect(headers.get("sb-forwarded-for"), path).toBeNull();
    }
  });

  it("changes nothing without a key or an address", async () => {
    expect((await headersFor("/auth/v1/token")).get("apikey")).toBe("public");
    vi.stubEnv("SUPABASE_SECRET_KEY", "secret");
    expect(fetchForwarding(undefined)).toBe(fetchForwarding(undefined));
    expect(visitorAddress(new Headers())).toBeUndefined();
    expect(visitorAddress(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
  });
});

describe("attempt", () => {
  it("passes answers on, and answers itself when nothing comes back", async () => {
    expect(await attempt(async () => success(1))).toEqual({ ok: true, data: 1 });
    expect(await attempt(() => Promise.reject(new TypeError("Failed to fetch")))).toMatchObject({
      ok: false,
      code: "unavailable",
    });
  });

  it("lets Next.js change page", async () => {
    const redirect = Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;push;/login;307;" });
    await expect(attempt(() => Promise.reject(redirect))).rejects.toBe(redirect);
  });
});
