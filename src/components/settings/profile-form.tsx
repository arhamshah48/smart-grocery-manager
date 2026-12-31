"use client";

import { toast } from "sonner";
import { updateProfileAction } from "@/app/(dashboard)/settings/actions";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useActionForm } from "@/hooks/use-action-form";
import { updateProfileSchema } from "@/lib/validation/auth";

export function ProfileForm({ displayName, email }: { displayName: string; email: string }) {
  const { form, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: updateProfileSchema,
    defaultValues: { displayName },
    action: updateProfileAction,
    onSuccess: () => toast.success("Profile saved"),
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-md gap-5">
      <FormError>{failure?.message}</FormError>
      <Field label="Your name" hint="People in your household see this." error={fieldError("displayName")}>
        {(control) => <Input {...control} autoComplete="name" {...form.register("displayName")} />}
      </Field>
      <div className="grid gap-1.5 text-sm">
        <span className="font-medium">Email</span>
        <span className="break-all">{email}</span>
        <span className="text-muted-foreground">Only you can see this.</span>
      </div>
      <Button type="submit" isPending={isPending} className="justify-self-start">
        Save changes
      </Button>
    </form>
  );
}
