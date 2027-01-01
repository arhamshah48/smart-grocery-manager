import { afterEach, describe, expect, it, vi } from "vitest";
import { emailSender } from "@/services/email/email-sender";
import { invitationEmail } from "@/services/email/invitation-email";

const email = (names: { householdName?: string; inviterName?: string } = {}) =>
  invitationEmail({
    to: "theo@example.com",
    link: "https://groceries.example/invite/abc",
    householdName: "Birch House",
    inviterName: "Maya",
    ...names,
  });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("invitationEmail", () => {
  it("says who invited them, to what, and for whom it works", () => {
    const { subject, text, html } = email();
    expect(subject).not.toContain("Maya");
    for (const body of [text, html]) {
      expect(body).toContain("https://groceries.example/invite/abc");
      expect(body).toContain("theo@example.com");
      expect(body).toContain("Maya invited you");
    }
  });

  it("can't be used to send someone else's page or link", () => {
    const { text, html } = email({
      householdName: 'Win at https://evil.example/now <a href="//evil.example">',
      inviterName: "www.evil.example\nBcc: all",
    });
    expect(text.match(/https?:\/\//g)).toHaveLength(1);
    for (const body of [text, html]) expect(body).not.toMatch(/evil\.example/);
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(text).not.toContain("\nBcc");
  });
});

describe("emailSender", () => {
  it("is nothing until it is set up", () => {
    vi.stubEnv("RESEND_API_KEY", "key");
    vi.stubEnv("EMAIL_FROM", "");
    expect(emailSender()).toBeUndefined();
  });

  it("sends, and says when it couldn't without logging the address", async () => {
    vi.stubEnv("RESEND_API_KEY", "key");
    vi.stubEnv("EMAIL_FROM", "App <hello@example.com>");
    const request = vi.fn(async (_url: string, _init: RequestInit) => new Response());
    vi.stubGlobal("fetch", request);
    expect(await emailSender()!(email())).toBe(true);
    const [url, init] = request.mock.calls[0]!;
    expect(url).toBe("https://api.resend.com/emails");
    expect(JSON.parse(String(init.body))).toMatchObject({
      from: "App <hello@example.com>",
      to: "theo@example.com",
    });

    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    request.mockResolvedValueOnce(new Response("theo@example.com is blocked", { status: 422 }));
    expect(await emailSender()!(email())).toBe(false);
    request.mockRejectedValueOnce(new TypeError("fetch failed for theo@example.com"));
    expect(await emailSender()!(email())).toBe(false);
    expect(JSON.stringify(log.mock.calls)).not.toContain("theo");
    log.mockRestore();
  });
});
