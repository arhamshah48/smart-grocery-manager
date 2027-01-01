"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { addGroceriesAction } from "@/app/(dashboard)/inventory/actions";
import { Shelf } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { formatQuantity, multiplyQuantity } from "@/constants/units";
import { useActionForm } from "@/hooks/use-action-form";
import { useRequestId } from "@/hooks/use-request-id";
import { findByName, findSameProduct, suggestProducts } from "@/lib/utilities/match-products";
import { suggestAmount } from "@/lib/utilities/suggest-amount";
import { addGroceriesSchema, type NewGroceries } from "@/lib/validation/inventory";
import type { BarcodeAnswer } from "@/services/barcodes/barcode-service";
import type { ListEntry } from "@/services/inventory/grocery-settings-service";
import type { KnownProduct } from "@/services/inventory/inventory-service";
import { AmountFields } from "./amount-fields";
import { BarcodeOrigin } from "./barcode-origin";
import { PackageDateFields, PurchaseFields } from "./batch-details-fields";
import { useInventory } from "./inventory-context";
import { toastWithUndo } from "./undo-toast";

export interface AddGroceriesFormProps {
  householdId: string;
  categories: ListEntry[];
  products: KnownProduct[];
  /** Filled in when the page was opened from a product. */
  product?: KnownProduct;
  /** Filled in after scanning. Then the amount is one package, and there can be several. */
  scanned?: BarcodeAnswer;
  /** Goes back to the scanner, after adding it or giving up on it. */
  onFinished?: () => void;
  today: string;
}

export function AddGroceriesForm({
  householdId,
  categories,
  products,
  product,
  scanned,
  onFinished,
  today,
}: AddGroceriesFormProps) {
  const { places, locale, currencyCode } = useInventory();
  const details = scanned && "details" in scanned ? scanned.details : undefined;
  const pack = details?.pack ?? { quantity: 1, unit: "item" as const };
  const [recognised, setKnown] = useState(
    () => product ?? (details && findSameProduct(details.name, products)),
  );
  const suggestions = useId();
  const request = useRequestId();
  const otherCategory = categories.find(({ isRequired }) => isRequired)?.id ?? "";
  const foundCategory =
    details?.categoryId ?? categories.find(({ key }) => key && key === details?.categoryKey)?.id;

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
      productName: recognised?.name ?? details?.name ?? "",
      locationId: recognised?.locationId ?? places[0]?.id ?? "",
      categoryId: recognised?.categoryId ?? foundCategory ?? otherCategory,
      ...(product && { quantity: product.defaultUnit === "item" ? "1" : "", unit: product.defaultUnit }),
      ...(scanned && {
        ...suggestAmount(pack, recognised),
        brand: details?.brand ?? "",
        barcode: scanned.barcode,
        barcodeSource: scanned.from === "open_food_facts" ? scanned.from : ("manual" as const),
        packs: "1",
      }),
    },
    action: (values: NewGroceries) =>
      addGroceriesAction({ id: householdId, requestId: request.idFor(values) }, values),
    onSuccess: ({ movementId }, values) => {
      request.finish();
      const place = places.find(({ id }) => id === values.locationId)?.name;
      const amount = formatQuantity(
        multiplyQuantity(values.quantity, values.packs ?? 1),
        values.unit,
        locale,
      );
      toastWithUndo(`Added ${amount} of ${values.productName} to ${place}`, movementId);
      if (onFinished) {
        onFinished();
        return;
      }
      // Ready for the next thing out of the bag, which often goes in the same place. The focus
      // moves first, because a reset form has forgotten its fields until it renders again.
      form.setFocus("productName");
      form.reset({ ...blank, locationId: values.locationId, purchasedOn: values.purchasedOn ?? "" });
      setKnown(undefined);
    },
  });

  // The list of products can arrive after the form does, when the last thing was only just added.
  const isAsScanned = details !== undefined && form.watch("productName") === details.name;
  const known =
    products.find(({ id }) => id === recognised?.id) ??
    recognised ??
    (isAsScanned ? findSameProduct(details.name, products) : undefined);

  const recognise = (match: KnownProduct | undefined) => {
    if (match?.id === recognised?.id) return;
    setKnown(match);
    form.setValue("categoryId", match?.categoryId ?? foundCategory ?? otherCategory);
    if (scanned) {
      const amount = suggestAmount(pack, match);
      form.setValue("quantity", amount.quantity);
      form.setValue("unit", amount.unit);
    } else if (match) {
      form.setValue("unit", match.defaultUnit);
    }
    if (match?.locationId) form.setValue("locationId", match.locationId);
  };
  const productName = register("productName", {
    onChange: (event: { target: { value: string } }) => recognise(findByName(event.target.value, products)),
  });

  // Only when the name came from outside. Someone typing already sees the list of names.
  const similar = details && !known ? suggestProducts(details.name, products) : [];

  return (
    <form onSubmit={onSubmit} noValidate>
      {scanned && (
        <Shelf title="Scanned">
          <BarcodeOrigin answer={scanned} />
        </Shelf>
      )}
      <Shelf title="Item">
        <div className="grid max-w-md gap-5">
          <FormError>{failure?.message}</FormError>
          <Field
            label={scanned ? "What is it?" : "What did you buy?"}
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
          {similar.length > 0 && (
            <div className="-mt-2 grid gap-2 text-sm">
              <p className="text-muted-foreground">Is it something already on your list?</p>
              <div className="flex min-w-0 flex-wrap gap-2">
                {similar.map((match) => (
                  <Button
                    key={match.id}
                    variant="secondary"
                    className="max-w-full"
                    onClick={() => {
                      form.setValue("productName", match.name, { shouldValidate: true });
                      recognise(match);
                    }}
                  >
                    <span className="truncate">{match.name}</span>
                  </Button>
                ))}
              </div>
            </div>
          )}
          {scanned && (
            <Field label="How many packages" error={fieldError("packs")} className="w-1/2 pr-1.5">
              {(control) => (
                <Input {...control} inputMode="numeric" autoComplete="off" {...register("packs")} />
              )}
            </Field>
          )}
          <AmountFields
            label={scanned ? "In each" : undefined}
            hint={
              scanned && suggestAmount(pack, known).isGuess
                ? "The same as last time. Check the package."
                : undefined
            }
            register={register}
            error={fieldError("quantity")}
            like={known?.defaultUnit}
          />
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
        {onFinished ? (
          <Button variant="ghost" onClick={onFinished}>
            Scan something else
          </Button>
        ) : (
          <Button asChild variant="ghost">
            <Link href="/inventory">Back to inventory</Link>
          </Button>
        )}
      </div>
    </form>
  );
}
