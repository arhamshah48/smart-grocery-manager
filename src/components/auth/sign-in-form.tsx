"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { resendConfirmationAction, signInAction } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useActionForm } from "@/hooks/use-action-form";
import { attempt } from "@/lib/attempt";
import { signInSchema } from "@/lib/validation/auth";
import { useCaptcha } from "./use-captcha";

export function SignInForm({ next }: { next: string }) {
  const { captcha, token } = useCaptcha();
  const { form, register, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: signInSchema,
    defaultValues: { email: "", password: "" },
    action: async (values) => signInAction(values, next, await token()),
  });
  const [resent, setResent] = useState<string>();
  const [isResending, startResending] = useTransition();

  const resend = () =>
    startResending(async () => {
      const result = await attempt(async () =>
        resendConfirmationAction(form.getValues("email"), next, await token()),
      );
      setResent(result.ok ? "We sent a new link. Check your email." : result.message);
    });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      <FormError>{failure?.message}</FormError>
      {failure?.code === "email_not_confirmed" && (
        <p className="text-sm" role="status">
          {resent ?? (
            <Button variant="link" size="inline" onClick={resend} isPending={isResending}>
              Send a new confirmation link
            </Button>
          )}
        </p>
      )}
      <Field label="Email" error={fieldError("email")}>
        {(control) => (
          <Input {...control} type="email" autoComplete="email" inputMode="email" {...register("email")} />
        )}
      </Field>
      <Field label="Password" error={fieldError("password")}>
        {(control) => (
          <Input {...control} type="password" autoComplete="current-password" {...register("password")} />
        )}
      </Field>
      {captcha}
      <Button type="submit" isPending={isPending}>
        Sign in
      </Button>
      <Button asChild variant="link" size="inline" className="justify-self-start">
        <Link href="/forgot-password">Forgot your password?</Link>
      </Button>
    </form>
  );
}
