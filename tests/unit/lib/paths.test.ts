import { describe, expect, it } from "vitest";
import { safeNextPath, withNext } from "@/lib/utilities/paths";

describe("safeNextPath", () => {
  it.each(["/household", "/household/activity?page=2", "/invite/abc"])("keeps %s", (path) => {
    expect(safeNextPath(path)).toBe(path);
  });

  it.each([
    "https://evil.example",
    "//evil.example",
    "///evil.example",
    "/\\evil.example",
    "/x/..//evil.example",
    "/\t/evil.example",
    "javascript:alert(1)",
    "household",
    "",
    null,
    undefined,
    ["/household"],
  ])("replaces %j with the dashboard", (value) => {
    expect(safeNextPath(value)).toBe("/dashboard");
  });
});

describe("withNext", () => {
  it("escapes the address to return to", () => {
    expect(withNext("/login", "/household/activity?page=2" as "/household")).toBe(
      "/login?next=%2Fhousehold%2Factivity%3Fpage%3D2",
    );
  });

  it("leaves out the dashboard, which is where people go anyway", () => {
    expect(withNext("/login", "/dashboard")).toBe("/login");
  });
});
