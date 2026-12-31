"use client";

import { useState } from "react";
import { type UseFormReturn, useWatch } from "react-hook-form";
import { AmountFields } from "@/components/inventory/amount-fields";
import { useInventory } from "@/components/inventory/inventory-context";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { areUnitsAlike, formatQuantity, type MeasurementUnit } from "@/constants/units";
import type { useActionForm } from "@/hooks/use-action-form";
import { suggestProducts } from "@/lib/utilities/match-products";
import { formatMoney } from "@/lib/utilities/money";
import { type AddedByHand, wasAddedByHand } from "@/lib/utilities/receipt-review";
import { suggestAmount } from "@/lib/utilities/suggest-amount";
import type { ReceiptReview, ReceiptReviewInput } from "@/lib/validation/receipts";
import type { KnownProduct } from "@/services/inventory/inventory-service";
import type { SuggestedLine } from "@/services/receipts/prepare-review";

type ReviewForm = ReturnType<typeof useActionForm<ReceiptReviewInput, ReceiptReview, undefined>>;

interface ReviewLineProps {
  index: number;
  /** What was read. Missing for a line someone added. */
  read?: SuggestedLine;
  form: UseFormReturn<ReceiptReviewInput, unknown, ReceiptReview>;
  register: ReviewForm["register"];
  fieldError: ReviewForm["fieldError"];
  products: KnownProduct[];
  categories: { id: string; name: string }[];
  addedByHand: AddedByHand[];
  /** The list of names to choose from, shared by every line. */
  suggestionsId: string;
  onRemove: () => void;
}

const HIDDEN_FIELDS = ["name", "quantity", "unit", "lineTotal", "categoryId", "dateType"] as const;

export function ReviewLine({
  index,
  read,
  form,
  register,
  fieldError,
  products,
  categories,
  addedByHand,
  suggestionsId,
  onRemove,
}: ReviewLineProps) {
  const { places, locale, currencyCode } = useInventory();
  const [isEditing, setIsEditing] = useState(!read || read.isUncertain || read.quantity === "");
  const line = useWatch({ control: form.control, name: `lines.${index}` });
  const purchasedOn = useWatch({ control: form.control, name: "purchasedOn" });
  if (!line) return null;

  const { action, name } = line;
  const known = findByName(name, products);
  const isOpen =
    action !== "ignore" &&
    (isEditing || HIDDEN_FIELDS.some((field) => fieldError(`lines.${index}.${field}`)));
  const similar = action === "add" && !known ? suggestProducts(name, products, 2) : [];

  const recognise = (typed: string) => {
    const match = findByName(typed, products);
    if (!match || match.id === known?.id) return;
    form.setValue(`lines.${index}.categoryId`, match.categoryId);
    if (!line.locationId && match.locationId) form.setValue(`lines.${index}.locationId`, match.locationId);
    const unit = line.unit as MeasurementUnit;
    if (areUnitsAlike(unit, match.defaultUnit)) return;
    const amount = suggestAmount({ quantity: Number(line.quantity) || 1, unit }, match);
    form.setValue(`lines.${index}.quantity`, amount.quantity);
    form.setValue(`lines.${index}.unit`, amount.unit);
  };

  const title = name.trim() || "New line";
  const quantity = Number(line.quantity);
  const price = Number(line.lineTotal);
  const summary = [
    action === "add" && quantity > 0 && formatQuantity(quantity, line.unit as MeasurementUnit, locale),
    line.lineTotal !== "" && Number.isFinite(price) && formatMoney(price, currencyCode, locale),
  ].filter(Boolean);
  const date = line.dateType === "expiry" ? "Expiry date" : "Best before";

  return (
    <li className="grid gap-4 px-4 py-4">
      <div className="flex items-start justify-between gap-4">
        <div className="grid min-w-0 gap-0.5">
          <h3
            className={
              action === "ignore"
                ? "font-medium break-words text-muted-foreground"
                : "font-medium break-words"
            }
          >
            {title}
          </h3>
          {summary.length > 0 && <p className="text-sm figures">{summary.join(", ")}</p>}
          {read && (
            <p className="text-sm break-words text-muted-foreground">On the receipt: {read.rawText}</p>
          )}
        </div>
        {action !== "ignore" && (
          <Button
            variant="ghost"
            aria-expanded={isOpen}
            aria-label={`${isOpen ? "Hide details of" : "Edit"} ${title}`}
            className="-my-2 -mr-2"
            onClick={() => setIsEditing(!isOpen)}
          >
            {isOpen ? "Hide" : "Edit"}
          </Button>
        )}
      </div>

      {read?.isUncertain && (
        <p className="text-sm">This line was hard to read. Check it against the receipt.</p>
      )}
      {action === "add" && read?.isGuess && line.quantity === read.quantity && (
        <p className="text-sm">
          The receipt doesn&apos;t say how much this was. The amount is from last time.
        </p>
      )}
      {action !== "ignore" && wasAddedByHand(known?.id, purchasedOn, addedByHand) && (
        <p className="text-sm">
          {known!.name} was already added by hand around this day. If it&apos;s the same one, choose “Only
          keep the price”.
        </p>
      )}

      {isOpen && (
        <div className="grid max-w-md gap-4">
          <Field label="Name" error={fieldError(`lines.${index}.name`)}>
            {(control) => (
              <Input
                {...control}
                list={suggestionsId}
                autoComplete="off"
                {...register(`lines.${index}.name`, {
                  onChange: (event: { target: { value: string } }) => recognise(event.target.value),
                })}
              />
            )}
          </Field>
          {action !== "keep" && (
            <AmountFields
              register={(field) => register(`lines.${index}.${field}`)}
              error={fieldError(`lines.${index}.quantity`)}
              like={known?.defaultUnit}
            />
          )}
          <div className="grid grid-cols-2 items-start gap-3">
            <Field label={`Price in ${currencyCode}`} error={fieldError(`lines.${index}.lineTotal`)}>
              {(control) => (
                <Input
                  {...control}
                  inputMode="decimal"
                  autoComplete="off"
                  {...register(`lines.${index}.lineTotal`)}
                />
              )}
            </Field>
            {action !== "keep" && (
              <Field label="Kind of date">
                {(control) => (
                  <Select {...control} {...register(`lines.${index}.dateType`)}>
                    <option value="best_before">Best before</option>
                    <option value="expiry">Expiry date</option>
                  </Select>
                )}
              </Field>
            )}
          </div>
          {action !== "keep" && !known && (
            <Field label="Category" error={fieldError(`lines.${index}.categoryId`)}>
              {(control) => (
                <Select {...control} {...register(`lines.${index}.categoryId`)}>
                  {categories.map(({ id, name: category }) => (
                    <option key={id} value={id}>
                      {category}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
        </div>
      )}

      {similar.length > 0 && (
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
          <p className="text-muted-foreground">New to your list, or the same as</p>
          {similar.map((match) => (
            <Button
              key={match.id}
              variant="secondary"
              className="max-w-full"
              onClick={() => {
                recognise(match.name);
                form.setValue(`lines.${index}.name`, match.name, {
                  shouldValidate: form.formState.isSubmitted,
                });
              }}
            >
              <span className="truncate">{match.name}</span>
            </Button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 items-start gap-3 sm:grid-cols-3">
        <Field
          label="What to do"
          error={fieldError(`lines.${index}.action`)}
          className="col-span-2 sm:col-span-1"
        >
          {(control) => (
            <Select {...control} {...register(`lines.${index}.action`)}>
              <option value="" disabled>
                Choose
              </option>
              <option value="add">Add to inventory</option>
              <option value="keep">Only keep the price</option>
              <option value="ignore">Not an item</option>
            </Select>
          )}
        </Field>
        {action === "add" && (
          <>
            <Field label="Where it goes" error={fieldError(`lines.${index}.locationId`)}>
              {(control) => (
                <Select {...control} {...register(`lines.${index}.locationId`)}>
                  <option value="" disabled>
                    Choose
                  </option>
                  {places.map(({ id, name: place }) => (
                    <option key={id} value={id}>
                      {place}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label={date} error={fieldError(`lines.${index}.useByDate`)}>
              {(control) => <Input {...control} type="date" {...register(`lines.${index}.useByDate`)} />}
            </Field>
          </>
        )}
      </div>
      {!read && (
        <Button variant="secondary" className="justify-self-start" onClick={onRemove}>
          Remove this line
        </Button>
      )}
    </li>
  );
}

function findByName(name: string, products: KnownProduct[]): KnownProduct | undefined {
  const typed = name.trim().replace(/\s+/g, " ").toLowerCase();
  return products.find((product) => product.name.toLowerCase() === typed);
}
