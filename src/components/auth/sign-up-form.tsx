"use client";

import { useState } from "react";
import { resendConfirmationAction, signUpAction } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useActionForm } from "@/hooks/use-action-form";
import { PASSWORD_MIN_LENGTH, signUpSchema } from "@/lib/validation/auth";
import { CheckEmail } from "./check-email";

export function SignUpForm({ next, heading }: { next: string; heading: React.ReactNode }) {
  const [sentTo, setSentTo] = useState<string>();
  const { form, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: signUpSchema,
    defaultValues: { displayName: "", email: "", password: "" },
    action: (values) => signUpAction(values, next),
    onSuccess: (_, values) => setSentTo(values.email),
  });

  if (sentTo) {
    return (
      <CheckEmail title="Check your email" resend={() => resendConfirmationAction(sentTo, next)}>
        <p>
          If this address is new here, we sent a link to{" "}
          <strong className="font-medium text-foreground">{sentTo}</strong>. Open it to finish creating your
          account.
        </p>
      </CheckEmail>
    );
  }

  return (
    <>
      {heading}
      <form onSubmit={onSubmit} noValidate className="grid gap-5">
        <FormError>{failure?.message}</FormError>
        <Field
          label="Your name"
          hint="People in your household will see this."
          error={fieldError("displayName")}
        >
          {(control) => <Input {...control} autoComplete="name" {...form.register("displayName")} />}
        </Field>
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
        <Field
          label="Password"
          hint={`At least ${PASSWORD_MIN_LENGTH} characters. A few unrelated words work well.`}
          error={fieldError("password")}
        >
          {(control) => (
            <Input {...control} type="password" autoComplete="new-password" {...form.register("password")} />
          )}
        </Field>
        <Button type="submit" isPending={isPending}>
          Create account
        </Button>
      </form>
    </>
  );
}
