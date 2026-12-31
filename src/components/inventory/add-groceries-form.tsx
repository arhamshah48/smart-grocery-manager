"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { addGroceriesAction } from "@/app/(dashboard)/inventory/actions";
import { Shelf } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { formatQuantity } from "@/constants/units";
import { useActionForm } from "@/hooks/use-action-form";
import { useRequestId } from "@/hooks/use-request-id";
import { addGroceriesSchema, type NewGroceries } from "@/lib/validation/inventory";
import type { KnownProduct } from "@/services/inventory/inventory-service";
import { AmountFields } from "./amount-fields";
import { PackageDateFields, PurchaseFields } from "./batch-details-fields";
import { useInventory } from "./inventory-context";
import { toastWithUndo } from "./undo-toast";

interface AddGroceriesFormProps {
  householdId: string;
  categories: { id: string; name: string; isRequired: boolean }[];
  products: KnownProduct[];
  /** Filled in when the page was opened from a product. */
  product?: KnownProduct;
  today: string;
}

export function AddGroceriesForm({
  householdId,
  categories,
  products,
  product,
  today,
}: AddGroceriesFormProps) {
  const { places, locale, currencyCode } = useInventory();
  const [known, setKnown] = useState(product);
  const suggestions = useId();
  const request = useRequestId();
  const otherCategory = categories.find(({ isRequired }) => isRequired)?.id ?? "";

  const blank = {
    productName: "",
    quantity: "1",
    unit: "item" as const,
    categoryId: otherCategory,
    dateType: "best_before" as const,
    useByDate: "",
    purchasedOn: today,
    brand: "",
    price: "",
    notes: "",
  };
  const { form, register, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: addGroceriesSchema,
    defaultValues: {
      ...blank,
      locationId: product?.locationId ?? places[0]?.id ?? "",
      ...(product && {
        productName: product.name,
        quantity: product.defaultUnit === "item" ? "1" : "",
        unit: product.defaultUnit,
        categoryId: product.categoryId,
      }),
    },
    action: (values: NewGroceries) =>
      addGroceriesAction({ id: householdId, requestId: request.idFor(values) }, values),
    onSuccess: ({ movementId }, values) => {
      request.finish();
      const place = places.find(({ id }) => id === values.locationId)?.name;
      const amount = formatQuantity(values.quantity, values.unit, locale);
      toastWithUndo(`Added ${amount} of ${values.productName} to ${place}`, movementId);
      // Ready for the next thing out of the bag, which often goes in the same place. The focus
      // moves first, because a reset form has forgotten its fields until it renders again.
      form.setFocus("productName");
      form.reset({ ...blank, locationId: values.locationId, purchasedOn: values.purchasedOn ?? "" });
      setKnown(undefined);
    },
  });

  const productName = register("productName", {
    onChange: (event: { target: { value: string } }) => {
      const typed = event.target.value.trim().replace(/\s+/g, " ").toLowerCase();
      const match = products.find(({ name }) => name.toLowerCase() === typed);
      if (match?.id === known?.id) return;
      setKnown(match);
      form.setValue("categoryId", match?.categoryId ?? otherCategory);
      if (!match) return;
      form.setValue("unit", match.defaultUnit);
      if (match.locationId) form.setValue("locationId", match.locationId);
    },
  });

  return (
    <form onSubmit={onSubmit} noValidate>
      <Shelf title="Item">
        <div className="grid max-w-md gap-5">
          <FormError>{failure?.message}</FormError>
          <Field
            label="What did you buy?"
            error={fieldError("productName")}
            hint={
              known &&
              (known.quantity > 0
                ? `You have ${formatQuantity(known.quantity, known.defaultUnit, locale)}. This is kept as a separate purchase, with its own date.`
                : "You've had this before, so its history continues.")
            }
          >
            {(control) => (
              <Input
                {...control}
                list={suggestions}
                autoComplete="off"
                autoCapitalize="sentences"
                {...productName}
              />
            )}
          </Field>
          <datalist id={suggestions}>
            {products.map(({ id, name }) => (
              <option key={id} value={name} />
            ))}
          </datalist>
          <AmountFields register={register} error={fieldError("quantity")} like={known?.defaultUnit} />
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Where it goes" error={fieldError("locationId")}>
              {(control) => (
                <Select {...control} {...register("locationId")}>
                  {places.map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            {!known && (
              <Field label="Category" error={fieldError("categoryId")}>
                {(control) => (
                  <Select {...control} {...register("categoryId")}>
                    {categories.map(({ id, name }) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            )}
          </div>
        </div>
      </Shelf>
      <Shelf title="Date">
        <div className="max-w-md">
          <PackageDateFields register={register} fieldError={fieldError} />
        </div>
      </Shelf>
      <Shelf title="Purchase" description="Optional.">
        <div className="grid max-w-md gap-5">
          <PurchaseFields register={register} fieldError={fieldError} currencyCode={currencyCode} />
        </div>
      </Shelf>
      <div className="flex flex-wrap gap-2 border-t border-border pt-6 lg:pl-62">
        <Button type="submit" isPending={isPending}>
          Add to inventory
        </Button>
        <Button asChild variant="ghost">
          <Link href="/inventory">Back to inventory</Link>
        </Button>
      </div>
    </form>
  );
}
