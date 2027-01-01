"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cookMealAction } from "@/app/(dashboard)/meal-planner/actions";
import { RowList } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { type MeasurementSystem, type MeasurementUnit, unitOptions } from "@/constants/units";
import { useActionForm } from "@/hooks/use-action-form";
import { cookSchema } from "@/lib/validation/planner";

export interface UseToCheck {
  productId: string;
  name: string;
  unit: MeasurementUnit;
  /** "4 kg" */
  inKitchen: string;
  quantity: number | null;
  /** "2 cups", when the recipe measures it in a way the kitchen doesn't. */
  recipeSays?: string;
}

interface CookFormProps {
  mealId: string;
  uses: UseToCheck[];
  system: MeasurementSystem;
  backTo: "/meal-planner";
}

/** Nothing leaves the kitchen until someone has looked at the amounts and said so. */
export function CookForm({ mealId, uses, system, backTo }: CookFormProps) {
  const router = useRouter();
  const { register, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: cookSchema,
    defaultValues: {
      uses: uses.map(({ productId, unit, quantity }) => ({
        productId,
        unit,
        quantity: quantity === null ? "" : String(quantity),
      })),
    },
    action: (values) => cookMealAction(mealId, values),
    onSuccess: () => {
      toast.success("Marked as cooked");
      router.push(backTo);
    },
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      <FormError>{failure?.message}</FormError>
      {uses.length > 0 && (
        <RowList>
          {uses.map(({ productId, name, unit, inKitchen, recipeSays }, index) => (
            <li key={productId} className="grid gap-x-6 gap-y-2 px-4 py-3 sm:grid-cols-[1fr_17rem]">
              <div>
                <p className="font-medium">{name}</p>
                <p className="text-sm text-muted-foreground">
                  You have {inKitchen}.{recipeSays && ` The recipe says ${recipeSays}.`}
                </p>
              </div>
              <div className="grid grid-cols-2 items-start gap-2">
                <input type="hidden" {...register(`uses.${index}.productId`)} />
                <Field label={`Used: ${name}`} hideLabel error={fieldError(`uses.${index}.quantity`)}>
                  {(control) => (
                    <Input
                      {...control}
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="None"
                      {...register(`uses.${index}.quantity`)}
                    />
                  )}
                </Field>
                <Field label={`Unit: ${name}`} hideLabel>
                  {(control) => (
                    <Select {...control} {...register(`uses.${index}.unit`)}>
                      {unitOptions(system, unit).map(({ value, label }) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              </div>
            </li>
          ))}
        </RowList>
      )}
      <Button type="submit" isPending={isPending} className="justify-self-start">
        {uses.length > 0 ? "Take these out and mark as cooked" : "Mark as cooked"}
      </Button>
    </form>
  );
}
