import { afterEach, describe, expect, it, vi } from "vitest";
import { failureFrom, isUnavailable, toErrorCode } from "@/lib/errors";

afterEach(() => vi.restoreAllMocks());

describe("toErrorCode", () => {
  it.each([
    [{ code: "P0001", message: "last_owner" }, "last_owner"],
    [{ code: "P0001", message: "something new" }, "unexpected"],
    [{ code: "P0001", message: "constructor" }, "unexpected"],
    [{ code: "42501", message: "permission denied" }, "forbidden"],
    [{ code: "PGRST116" }, "not_found"],
    [{ code: "invalid_credentials" }, "invalid_credentials"],
    [{ code: "over_email_send_rate_limit", status: 429 }, "rate_limited"],
    [{ status: 429 }, "rate_limited"],
    [{ name: "AuthRetryableFetchError", message: "fetch failed" }, "unavailable"],
    [{ message: "TypeError: fetch failed" }, "unavailable"],
    [{ message: "TimeoutError: The operation was aborted due to timeout" }, "unavailable"],
    ["a string", "unexpected"],
    [null, "unexpected"],
  ])("reads %j as %s", (error, expected) => {
    expect(toErrorCode(error)).toBe(expected);
  });
});

describe("isUnavailable", () => {
  it("tells an outage from a refusal", () => {
    expect(isUnavailable({ status: 503 })).toBe(true);
    expect(isUnavailable({ status: 401, message: "Invalid JWT" })).toBe(false);
  });
});

describe("failureFrom", () => {
  it("logs surprises without their text, which could hold personal details", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = failureFrom("households.create", {
      code: "XX000",
      message: "Key (email)=(person@example.com) broke",
      details: "person@example.com",
    });
    expect(result).toMatchObject({ ok: false, code: "unexpected" });
    expect(log).toHaveBeenCalledOnce();
    expect(JSON.stringify(log.mock.calls)).not.toContain("person@example.com");
  });

  it("doesn't log ordinary refusals", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    failureFrom("auth.signIn", { code: "invalid_credentials" });
    expect(log).not.toHaveBeenCalled();
  });
});
