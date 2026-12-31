"use client";

import type { UseFormRegisterReturn } from "react-hook-form";
import type { z } from "zod";
import { Field } from "@/components/ui/field";
import { Input, Select, TextArea } from "@/components/ui/input";
import type { batchDetailsSchema } from "@/lib/validation/inventory";
import { useInventory } from "./inventory-context";

export type BatchDetailsInput = z.input<typeof batchDetailsSchema>;

interface FieldsProps {
  register: (field: keyof BatchDetailsInput) => UseFormRegisterReturn;
  fieldError: (field: keyof BatchDetailsInput) => string | undefined;
}

export function PackageDateFields({ register, fieldError }: FieldsProps) {
  return (
    <div className="grid gap-1.5">
      <div className="grid grid-cols-2 items-start gap-3">
        <Field label="Kind of date">
          {(control) => (
            <Select {...control} {...register("dateType")}>
              <option value="best_before">Best before</option>
              <option value="expiry">Expiry date</option>
            </Select>
          )}
        </Field>
        <Field label="Date" error={fieldError("useByDate")}>
          {(control) => <Input {...control} type="date" {...register("useByDate")} />}
        </Field>
      </div>
      <p className="text-sm text-muted-foreground">
        Copy the one on the package. The two mean different things. Leave the date empty if there is none.
      </p>
    </div>
  );
}

export function PurchaseFields({
  register,
  fieldError,
  currencyCode,
}: FieldsProps & { currencyCode: string }) {
  const { canSeeMoney } = useInventory();
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Brand" error={fieldError("brand")}>
          {(control) => <Input {...control} autoComplete="off" {...register("brand")} />}
        </Field>
        <Field label="Bought on" error={fieldError("purchasedOn")}>
          {(control) => <Input {...control} type="date" {...register("purchasedOn")} />}
        </Field>
      </div>
      {canSeeMoney && (
        <Field
          label={`Price in ${currencyCode}`}
          hint="Kept with this one. To count it as spending, save the receipt or record the purchase."
          error={fieldError("price")}
        >
          {(control) => (
            <Input
              {...control}
              inputMode="decimal"
              autoComplete="off"
              className="sm:w-1/2"
              {...register("price")}
            />
          )}
        </Field>
      )}
      <Field label="Notes" error={fieldError("notes")}>
        {(control) => <TextArea {...control} {...register("notes")} />}
      </Field>
    </>
  );
}
