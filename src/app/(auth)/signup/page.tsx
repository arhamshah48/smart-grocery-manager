import type { Metadata } from "next";
import Link from "next/link";
import { AuthHeading } from "@/components/auth/auth-heading";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { Button } from "@/components/ui/button";
import { safeNextPath, withNext } from "@/lib/utilities/paths";

export const metadata: Metadata = { title: "Create an account" };

export default async function SignUpPage({ searchParams }: PageProps<"/signup">) {
  const next = safeNextPath((await searchParams).next);
  const isInvited = next.startsWith("/invite/");

  return (
    <>
      <SignUpForm
        next={next}
        heading={
          <AuthHeading title="Create an account">
            {isInvited
              ? "Use the email address your invitation was sent to."
              : "Then set up your household, or join one you've been invited to."}
          </AuthHeading>
        }
      />
      <p className="border-t border-border pt-6 text-sm">
        Already have an account?{" "}
        <Button asChild variant="link" size="inline">
          <Link href={withNext("/login", next)}>Sign in</Link>
        </Button>
      </p>
    </>
  );
}
