import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { signInAction } from "@/app/(auth)/actions";
import { SignInForm } from "@/components/auth/sign-in-form";
import { failure } from "@/lib/errors";

vi.mock("@/app/(auth)/actions", () => ({ signInAction: vi.fn(), resendConfirmationAction: vi.fn() }));
afterEach(() => vi.unstubAllEnvs());

it("sends a new token with each try, and waits for one that isn't there yet", async () => {
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "site-key");
  vi.mocked(signInAction).mockResolvedValue(failure("invalid_credentials"));
  const turnstile = { render: vi.fn(() => "widget"), reset: vi.fn(), remove: vi.fn() };
  window.turnstile = turnstile;
  const { unmount } = render(<SignInForm next="/dashboard" />);

  const script = document.querySelector<HTMLScriptElement>('script[src*="challenges.cloudflare.com"]');
  await act(async () => void script!.dispatchEvent(new Event("load")));
  const [, options] = turnstile.render.mock.calls[0] as unknown as [
    HTMLElement,
    { sitekey: string; callback: (token: string) => void },
  ];
  expect(options.sitekey).toBe("site-key");

  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Email"), "avery@example.com");
  await user.type(screen.getByLabelText("Password"), "correct horse");
  options.callback("first");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  expect(signInAction).toHaveBeenLastCalledWith(expect.anything(), "/dashboard", "first");
  expect(turnstile.reset).toHaveBeenCalledWith("widget");

  await user.click(await screen.findByRole("button", { name: "Sign in" }));
  expect(signInAction).toHaveBeenCalledTimes(1);
  await act(async () => options.callback("second"));
  expect(signInAction).toHaveBeenLastCalledWith(expect.anything(), "/dashboard", "second");

  unmount();
  expect(turnstile.remove).toHaveBeenCalledWith("widget");
});
