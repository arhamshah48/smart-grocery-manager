"use client";

import { useState } from "react";
import { requestPasswordResetAction } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useActionForm } from "@/hooks/use-action-form";
import { emailOnlySchema } from "@/lib/validation/auth";
import { CheckEmail } from "./check-email";
import { useCaptcha } from "./use-captcha";

export function ForgotPasswordForm({ heading }: { heading: React.ReactNode }) {
  const [sentTo, setSentTo] = useState<string>();
  const { captcha, token } = useCaptcha();
  const { register, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: emailOnlySchema,
    defaultValues: { email: "" },
    action: async (values) => requestPasswordResetAction(values, await token()),
    onSuccess: (_, { email }) => setSentTo(email),
  });

  if (sentTo) {
    return (
      <CheckEmail
        title="Check your email"
        resend={async () => requestPasswordResetAction({ email: sentTo }, await token())}
      >
        {captcha}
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
            <Input {...control} type="email" autoComplete="email" inputMode="email" {...register("email")} />
          )}
        </Field>
        {captcha}
        <Button type="submit" isPending={isPending}>
          Send reset link
        </Button>
      </form>
    </>
  );
}
