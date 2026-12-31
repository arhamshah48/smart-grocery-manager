"use client";

import { toast } from "sonner";
import { updateDateWarningsAction } from "@/app/(dashboard)/settings/groceries/actions";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useActionForm } from "@/hooks/use-action-form";
import { type DateWarnings, dateWarningsSchema } from "@/lib/validation/inventory";

export function DateWarningsForm({ householdId, warnings }: { householdId: string; warnings: DateWarnings }) {
  const { register, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: dateWarningsSchema,
    defaultValues: warnings,
    action: (values: DateWarnings) => updateDateWarningsAction(householdId, values),
    onSuccess: () => toast.success("Date warnings saved"),
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-md gap-5">
      <FormError>{failure?.message}</FormError>
      <div className="grid grid-cols-2 items-start gap-5">
        <Field label="Soon, in days" error={fieldError("soonDays")}>
          {(control) => <Input {...control} inputMode="numeric" {...register("soonDays")} />}
        </Field>
        <Field label="Urgent, in days" error={fieldError("urgentDays")}>
          {(control) => <Input {...control} inputMode="numeric" {...register("urgentDays")} />}
        </Field>
      </div>
      <p className="text-sm text-muted-foreground">
        How long before its date something turns amber, and then orange. They only show how close the date is,
        not whether food is still good.
      </p>
      <Button type="submit" isPending={isPending} className="justify-self-start">
        Save changes
      </Button>
    </form>
  );
}
