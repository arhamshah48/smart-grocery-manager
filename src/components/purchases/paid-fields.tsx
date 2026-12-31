"use client";

import { Plus } from "lucide-react";
import { useId } from "react";
import { useFieldArray, useWatch } from "react-hook-form";
import { useInventory } from "@/components/inventory/inventory-context";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import type { PurchaseFormParts } from "@/hooks/use-purchase-form";
import { formatMoney } from "@/lib/utilities/money";
import { compareWithTotal, sumOfParts } from "@/lib/utilities/purchase-review";
import { optionalPrice } from "@/lib/validation/inventory";
import { PAYMENT_METHODS } from "@/lib/validation/purchases";

export function StoreField({ register, fieldError, stores }: PurchaseFormParts & { stores: string[] }) {
  const storesId = useId();
  return (
    <>
      <Field label="Store" error={fieldError("storeName")}>
        {(control) => <Input {...control} list={storesId} autoComplete="off" {...register("storeName")} />}
      </Field>
      <datalist id={storesId}>
        {stores.map((store) => (
          <option key={store} value={store} />
        ))}
      </datalist>
    </>
  );
}

export function DayField({ register, fieldError, label }: PurchaseFormParts & { label: string }) {
  return (
    <Field label={label} error={fieldError("purchasedOn")}>
      {(control) => <Input {...control} type="date" {...register("purchasedOn")} />}
    </Field>
  );
}

export function TotalFields({ register, fieldError }: PurchaseFormParts) {
  const { currencyCode } = useInventory();
  return (
    <div className="grid grid-cols-2 items-start gap-3">
      <Field label={`Total in ${currencyCode}`} error={fieldError("total")}>
        {(control) => <Input {...control} inputMode="decimal" autoComplete="off" {...register("total")} />}
      </Field>
      <Field label="Paid with" error={fieldError("paymentMethod")}>
        {(control) => (
          <Select {...control} {...register("paymentMethod")}>
            <option value="">Not saying</option>
            {Object.entries(PAYMENT_METHODS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        )}
      </Field>
    </div>
  );
}

export function DiscountAndTaxFields(parts: PurchaseFormParts) {
  const { form, register, fieldError } = parts;
  const { currencyCode } = useInventory();
  const taxes = useFieldArray({ control: form.control, name: "taxes" });
  return (
    <div className="grid max-w-md gap-5">
      <Field
        label={`Money off in ${currencyCode}`}
        error={fieldError("discountTotal")}
        className="w-1/2 pr-1.5"
      >
        {(control) => (
          <Input {...control} inputMode="decimal" autoComplete="off" {...register("discountTotal")} />
        )}
      </Field>
      {taxes.fields.map(({ id }, index) => (
        <div key={id} className="grid grid-cols-2 items-start gap-3">
          <Field label="Tax" error={fieldError(`taxes.${index}.label`)}>
            {(control) => <Input {...control} autoComplete="off" {...register(`taxes.${index}.label`)} />}
          </Field>
          <Field label={`Amount in ${currencyCode}`} error={fieldError(`taxes.${index}.amount`)}>
            {(control) => (
              <Input
                {...control}
                inputMode="decimal"
                autoComplete="off"
                {...register(`taxes.${index}.amount`)}
              />
            )}
          </Field>
        </div>
      ))}
      {taxes.fields.length < 6 && (
        <Button
          variant="secondary"
          className="justify-self-start"
          onClick={() => taxes.append({ label: "", amount: "" })}
        >
          <Plus aria-hidden />
          Add a tax
        </Button>
      )}
      <Comparison form={form} />
    </div>
  );
}

const readPrice = (value: string | number | undefined) => optionalPrice.safeParse(value).data ?? 0;

/** Says whether the lines explain the total. It never stops anyone, because receipts can be odd. */
function Comparison({ form }: Pick<PurchaseFormParts, "form">) {
  const { currencyCode, locale } = useInventory();
  const [lines, taxes, discount, total] = useWatch({
    control: form.control,
    name: ["lines", "taxes", "discountTotal", "total"],
  });
  const parts = {
    lines: lines.filter(({ action }) => action !== "ignore").map(({ lineTotal }) => readPrice(lineTotal)),
    taxes: taxes.map(({ amount }) => readPrice(amount)),
    discount: readPrice(discount),
  };
  const money = (amount: number) => formatMoney(amount, currencyCode, locale);
  if (!parts.lines.some(Boolean)) return null;

  if (!readPrice(total)) {
    const sum = sumOfParts(parts);
    if (sum <= 0) return null;
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <p>The lines come to {money(sum)}.</p>
        <Button
          variant="secondary"
          onClick={() => form.setValue("total", sum.toFixed(2), { shouldValidate: true })}
        >
          Use this as the total
        </Button>
      </div>
    );
  }

  const difference = compareWithTotal({ ...parts, total: readPrice(total) });
  return (
    <p className="text-sm text-muted-foreground">
      {difference === 0 && "The lines add up to the total."}
      {difference > 0 &&
        `The lines come to ${money(difference)} more than the total. A price may be wrong, or money off missing.`}
      {difference < 0 &&
        `The lines come to ${money(-difference)} less than the total. A line or a tax may be missing.`}
    </p>
  );
}
