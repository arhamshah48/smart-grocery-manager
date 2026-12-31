import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthHeading } from "@/components/auth/auth-heading";
import { NewPasswordForm } from "@/components/auth/new-password-form";
import { getCurrentUser } from "@/services/auth/session";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage() {
  // The emailed link signs people in before it brings them here.
  const user = await getCurrentUser();
  if (!user) redirect("/forgot-password?notice=link-expired");

  return (
    <NewPasswordForm heading={<AuthHeading title="Choose a new password">For {user.email}</AuthHeading>} />
  );
}
