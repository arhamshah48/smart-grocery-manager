import type { Metadata } from "next";
import Link from "next/link";
import { AuthHeading } from "@/components/auth/auth-heading";
import { SignInForm } from "@/components/auth/sign-in-form";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import { safeNextPath, withNext } from "@/lib/utilities/paths";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next: requested, notice } = await searchParams;
  const next = safeNextPath(requested);
  const isInvited = next.startsWith("/invite/");

  return (
    <>
      <AuthHeading title={isInvited ? "Sign in to join a household" : "Sign in"}>
        {isInvited && "Use the email address your invitation was sent to."}
      </AuthHeading>
      {notice === "link-expired" && (
        <FormError>
          That link has expired or was already used. Sign in to continue, or to get a new one.
        </FormError>
      )}
      {notice === "account-deleted" && <p role="status">Your account and its data are deleted.</p>}
      <SignInForm next={next} />
      <p className="border-t border-border pt-6 text-sm">
        New here?{" "}
        <Button asChild variant="link" size="inline">
          <Link href={withNext("/signup", next)}>Create an account</Link>
        </Button>
      </p>
    </>
  );
}
