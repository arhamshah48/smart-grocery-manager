"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { removeBudgetAction, setBudgetAction } from "@/app/(dashboard)/expenses/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useActionForm } from "@/hooks/use-action-form";
import { budgetSchema } from "@/lib/validation/purchases";

interface BudgetDialogProps {
  householdId: string;
  budget: number | null;
  currencyCode: string;
}

export function BudgetDialog(props: BudgetDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary">{props.budget === null ? "Set a budget" : "Change budget"}</Button>
      </DialogTrigger>
      <DialogContent
        title="Monthly budget"
        description="Counts from this month on. Earlier months keep the budget they had."
      >
        <BudgetForm {...props} onDone={() => setIsOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function BudgetForm({
  householdId,
  budget,
  currencyCode,
  onDone,
}: BudgetDialogProps & { onDone: () => void }) {
  const [removeError, setRemoveError] = useState<string>();
  const [isRemoving, startRemoving] = useTransition();
  const { register, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: budgetSchema,
    defaultValues: { amount: budget === null ? "" : budget.toFixed(2) },
    action: (values: { amount: number }) => setBudgetAction(householdId, values),
    onSuccess: () => {
      toast.success("Budget saved");
      onDone();
    },
  });

  const remove = () =>
    startRemoving(async () => {
      try {
        const result = await removeBudgetAction(householdId);
        if (!result.ok) return setRemoveError(result.message);
        toast.success("Budget removed");
        onDone();
      } catch {
        setRemoveError("We can't reach the server. Check your connection and try again.");
      }
    });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      <FormError>{failure?.message ?? removeError}</FormError>
      <Field label={`Amount in ${currencyCode}`} error={fieldError("amount")}>
        {(control) => <Input {...control} inputMode="decimal" autoComplete="off" {...register("amount")} />}
      </Field>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button type="submit" isPending={isPending} disabled={isRemoving}>
          Save budget
        </Button>
        {budget !== null && (
          <Button variant="secondary" isPending={isRemoving} disabled={isPending} onClick={remove}>
            Remove budget
          </Button>
        )}
      </div>
    </form>
  );
}
