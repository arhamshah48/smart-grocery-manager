"use client";

import { useState } from "react";
import { requestPasswordResetAction } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useActionForm } from "@/hooks/use-action-form";
import { emailOnlySchema } from "@/lib/validation/auth";
import { CheckEmail } from "./check-email";

export function ForgotPasswordForm({ heading }: { heading: React.ReactNode }) {
  const [sentTo, setSentTo] = useState<string>();
  const { form, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: emailOnlySchema,
    defaultValues: { email: "" },
    action: requestPasswordResetAction,
    onSuccess: (_, { email }) => setSentTo(email),
  });

  if (sentTo) {
    return (
      <CheckEmail title="Check your email" resend={() => requestPasswordResetAction({ email: sentTo })}>
        <p>
          If <strong className="font-medium text-foreground">{sentTo}</strong> has an account, a link to
          choose a new password is on its way.
        </p>
      </CheckEmail>
    );
  }

  return (
    <>
      {heading}
      <form onSubmit={onSubmit} noValidate className="grid gap-5">
        <FormError>{failure?.message}</FormError>
        <Field label="Email" error={fieldError("email")}>
          {(control) => (
            <Input
              {...control}
              type="email"
              autoComplete="email"
              inputMode="email"
              {...form.register("email")}
            />
          )}
        </Field>
        <Button type="submit" isPending={isPending}>
          Send reset link
        </Button>
      </form>
    </>
  );
}
