import type { Metadata } from "next";
import Link from "next/link";
import { AuthHeading } from "@/components/auth/auth-heading";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";

export const metadata: Metadata = { title: "Reset your password" };

export default async function ForgotPasswordPage({ searchParams }: PageProps<"/forgot-password">) {
  const { notice } = await searchParams;
  return (
    <>
      <ForgotPasswordForm
        heading={
          <>
            <AuthHeading title="Reset your password">
              We&apos;ll email you a link to choose a new one.
            </AuthHeading>
            {notice === "link-expired" && (
              <FormError>That link has expired or was already used. Ask for a new one below.</FormError>
            )}
          </>
        }
      />
      <Button asChild variant="link" size="inline" className="justify-self-start">
        <Link href="/login">Back to sign in</Link>
      </Button>
    </>
  );
}
