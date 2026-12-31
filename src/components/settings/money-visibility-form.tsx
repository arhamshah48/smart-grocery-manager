"use client";

import { toast } from "sonner";
import { setMoneyVisibilityAction } from "@/app/(dashboard)/household/actions";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Select } from "@/components/ui/input";
import { useActionForm } from "@/hooks/use-action-form";
import { type HouseholdRole, MONEY_GROUPS } from "@/lib/permissions/roles";
import { moneyVisibilitySchema } from "@/lib/validation/households";

interface MoneyVisibilityFormProps {
  householdId: string;
  moneyMinRole: HouseholdRole;
}

export function MoneyVisibilityForm({ householdId, moneyMinRole }: MoneyVisibilityFormProps) {
  const { register, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: moneyVisibilitySchema,
    defaultValues: { moneyMinRole },
    action: (values: { moneyMinRole: HouseholdRole }) => setMoneyVisibilityAction(householdId, values),
    onSuccess: () => toast.success("Saved"),
  });
  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-md gap-5">
      <FormError>{failure?.message}</FormError>
      <Field
        label="Who can see money"
        hint="Prices, purchases, receipts, spending and the budget. Everyone still sees the groceries and the shopping lists."
        error={fieldError("moneyMinRole")}
      >
        {(control) => (
          <Select {...control} {...register("moneyMinRole")}>
            {Object.entries(MONEY_GROUPS).map(([role, group]) => (
              <option key={role} value={role}>
                {group}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Button type="submit" isPending={isPending} className="justify-self-start">
        Save changes
      </Button>
    </form>
  );
}
