"use client";

import Link from "next/link";
import { useState } from "react";
import { updatePasswordAction } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useActionForm } from "@/hooks/use-action-form";
import { PASSWORD_MIN_LENGTH, updatePasswordSchema } from "@/lib/validation/auth";

export function NewPasswordForm({ heading }: { heading: React.ReactNode }) {
  const [done, setDone] = useState<{ signedOutElsewhere: boolean }>();
  const { form, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: updatePasswordSchema,
    defaultValues: { password: "" },
    action: updatePasswordAction,
    onSuccess: setDone,
  });

  if (done) {
    return (
      <div className="grid justify-items-start gap-5" role="status">
        <div className="grid gap-2">
          <h1 className="text-2xl">Password changed</h1>
          <p className="text-muted-foreground">
            {done.signedOutElsewhere
              ? "You've been signed out everywhere except here."
              : "We couldn't sign out your other devices. You can do that in Settings."}
          </p>
        </div>
        <Button asChild>
          <Link href="/dashboard">Go to the dashboard</Link>
        </Button>
      </div>
    );
  }

  return (
    <>
      {heading}
      <form onSubmit={onSubmit} noValidate className="grid gap-5">
        <FormError>{failure?.message}</FormError>
        <Field
          label="New password"
          hint={`At least ${PASSWORD_MIN_LENGTH} characters. A few unrelated words work well.`}
          error={fieldError("password")}
        >
          {(control) => (
            <Input {...control} type="password" autoComplete="new-password" {...form.register("password")} />
          )}
        </Field>
        <Button type="submit" isPending={isPending}>
          Change password
        </Button>
      </form>
    </>
  );
}
