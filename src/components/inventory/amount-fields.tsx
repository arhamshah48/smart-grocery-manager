"use client";

import type { UseFormRegisterReturn } from "react-hook-form";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { type MeasurementUnit, unitOptions } from "@/constants/units";
import { useInventory } from "./inventory-context";

interface AmountFieldsProps {
  label?: string;
  hint?: string;
  register: (field: "quantity" | "unit") => UseFormRegisterReturn;
  error?: string;
  /** Offers only units that convert to this one. */
  like?: MeasurementUnit;
}

export function AmountFields({ label = "Amount", hint, register, error, like }: AmountFieldsProps) {
  const { measurementSystem } = useInventory();
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] items-start gap-3">
      <Field label={label} hint={hint} error={error}>
        {(control) => <Input {...control} inputMode="decimal" autoComplete="off" {...register("quantity")} />}
      </Field>
      <Field label="Unit">
        {(control) => (
          <Select {...control} {...register("unit")}>
            {unitOptions(measurementSystem, like).map(({ value, label: name }) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </Select>
        )}
      </Field>
    </div>
  );
}
