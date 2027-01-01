import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resendConfirmationAction, signInAction } from "@/app/(auth)/actions";
import { SignInForm } from "@/components/auth/sign-in-form";
import { failure, success } from "@/lib/errors";

vi.mock("@/app/(auth)/actions", () => ({ signInAction: vi.fn(), resendConfirmationAction: vi.fn() }));

beforeEach(() => vi.clearAllMocks());

async function signIn(email = "avery@example.com", password = "correct horse") {
  const user = userEvent.setup();
  render(<SignInForm next="/household" />);
  if (email) await user.type(screen.getByLabelText("Email"), email);
  if (password) await user.type(screen.getByLabelText("Password"), password);
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  return user;
}

describe("SignInForm", () => {
  it("points out empty fields without asking the server", async () => {
    await signIn("", "");
    const email = screen.getByLabelText("Email");
    expect(email).toHaveAttribute("aria-invalid", "true");
    expect(email).toHaveAccessibleDescription(/email/i);
    expect(signInAction).not.toHaveBeenCalled();
  });

  it("sends the details and where to go next", async () => {
    vi.mocked(signInAction).mockResolvedValue(undefined);
    await signIn();
    expect(signInAction).toHaveBeenCalledWith(
      { email: "avery@example.com", password: "correct horse" },
      "/household",
      undefined,
    );
  });

  it("announces a refusal and keeps what was typed", async () => {
    vi.mocked(signInAction).mockResolvedValue(failure("invalid_credentials"));
    await signIn();
    expect(await screen.findByText(/don't match an account/)).toBeVisible();
    expect(screen.getByLabelText("Email")).toHaveValue("avery@example.com");
  });

  it("explains when the request never arrives", async () => {
    vi.mocked(signInAction).mockRejectedValue(new TypeError("Failed to fetch"));
    await signIn();
    expect(await screen.findByText(/can't reach the server/)).toBeVisible();
  });

  it("offers a new link to people who haven't confirmed their address", async () => {
    vi.mocked(signInAction).mockResolvedValue(failure("email_not_confirmed"));
    vi.mocked(resendConfirmationAction).mockResolvedValue(success());
    const user = await signIn();
    await user.click(await screen.findByRole("button", { name: "Send a new confirmation link" }));
    expect(resendConfirmationAction).toHaveBeenCalledWith("avery@example.com", "/household", undefined);
    expect(await screen.findByText(/We sent a new link/)).toBeVisible();
  });
});
