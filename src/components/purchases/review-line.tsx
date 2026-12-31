"use client";

import { useState } from "react";
import { useWatch } from "react-hook-form";
import { AmountFields } from "@/components/inventory/amount-fields";
import { useInventory } from "@/components/inventory/inventory-context";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { areUnitsAlike, formatQuantity, type MeasurementUnit } from "@/constants/units";
import type { PurchaseFormParts } from "@/hooks/use-purchase-form";
import { cn } from "@/lib/utilities/cn";
import { findByName, suggestProducts } from "@/lib/utilities/match-products";
import { formatMoney } from "@/lib/utilities/money";
import {
  type AddedAlready,
  comesOffList,
  type SuggestedLine,
  type WantedAlready,
  wasAddedAlready,
} from "@/lib/utilities/purchase-review";
import { suggestAmount } from "@/lib/utilities/suggest-amount";
import type { KnownProduct } from "@/services/inventory/inventory-service";

export interface ReviewLineHelp {
  /** Where the lines come from, which decides the words. */
  kind: "receipt" | "shopping_list";
  products: KnownProduct[];
  categories: { id: string; name: string }[];
  addedAlready: AddedAlready[];
  /** What is on the shopping lists, for lines that will take something off. */
  wanted?: WantedAlready[];
  /** The list of names to choose from, shared by every line. */
  suggestionsId: string;
}

interface ReviewLineProps extends ReviewLineHelp {
  index: number;
  /** Missing for a line that someone added. */
  suggested?: SuggestedLine;
  parts: PurchaseFormParts;
  onRemove: () => void;
}

const WORDS = {
  receipt: {
    keep: "Only keep the price",
    ignore: "Not an item",
    guess: "The receipt doesn't say how much this was. The amount is from last time.",
  },
  shopping_list: {
    keep: "Just take it off the list",
    ignore: "Put it back on the list",
    guess: "The list doesn't say how much. The amount is from last time.",
  },
};

const HIDDEN_FIELDS = ["name", "quantity", "unit", "lineTotal", "categoryId", "dateType"] as const;

export function ReviewLine({
  kind,
  index,
  suggested,
  parts: { form, register, fieldError },
  products,
  categories,
  addedAlready,
  wanted = [],
  suggestionsId,
  onRemove,
}: ReviewLineProps) {
  const { places, locale, currencyCode, canSeeMoney } = useInventory();
  const [isEditing, setIsEditing] = useState(
    !suggested || suggested.isUncertain || suggested.quantity === "",
  );
  const line = useWatch({ control: form.control, name: `lines.${index}` });
  const purchasedOn = useWatch({ control: form.control, name: "purchasedOn" });
  if (!line) return null;

  const { action, name } = line;
  const known = findByName(name, products);
  const words = WORDS[kind];
  // Something that wasn't on the list can't come off it, or go back on.
  const isUnlisted = kind === "shopping_list" && !suggested;
  const actions = [
    { value: "add", label: "Add to inventory" },
    ...(isUnlisted && !canSeeMoney
      ? []
      : [{ value: "keep", label: isUnlisted ? WORDS.receipt.keep : words.keep }]),
    ...(isUnlisted ? [] : [{ value: "ignore", label: words.ignore }]),
  ];
  // Without a price to enter, there is nothing to say about something that is only ticked off.
  const hasDetails = action === "add" || action === "" || (action === "keep" && canSeeMoney);
  const isOpen =
    hasDetails && (isEditing || HIDDEN_FIELDS.some((field) => fieldError(`lines.${index}.${field}`)));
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
          <h3 className={cn("font-medium break-words", action === "ignore" && "text-muted-foreground")}>
            {title}
          </h3>
          {summary.length > 0 && <p className="text-sm figures">{summary.join(", ")}</p>}
          {suggested?.rawText && (
            <p className="text-sm break-words text-muted-foreground">On the receipt: {suggested.rawText}</p>
          )}
        </div>
        {hasDetails && (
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

      {suggested?.isUncertain && (
        <p className="text-sm">This line was hard to read. Check it against the receipt.</p>
      )}
      {action === "add" && suggested?.isGuess && line.quantity === suggested.quantity && (
        <p className="text-sm">{words.guess}</p>
      )}
      {action !== "ignore" && known && wasAddedAlready(known.id, purchasedOn, addedAlready) && (
        <p className="text-sm">
          {known.name} was already added to the inventory around this day. If it&apos;s the same one, choose “
          {isUnlisted ? WORDS.receipt.keep : words.keep}”.
        </p>
      )}
      {action !== "ignore" && comesOffList({ name, productId: known?.id }, purchasedOn, wanted) && (
        <p className="text-sm">This is on your shopping list. Saving takes it off.</p>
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
            {canSeeMoney && (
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
            )}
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
          {!known && (
            <Field label="Category" error={fieldError(`lines.${index}.categoryId`)}>
              {(control) => (
                <Select {...control} {...register(`lines.${index}.categoryId`)}>
                  {action === "keep" ? (
                    <option value="">None</option>
                  ) : (
                    <option value="" disabled>
                      Choose
                    </option>
                  )}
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
              {actions.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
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
      {!suggested && (
        <Button variant="secondary" className="justify-self-start" onClick={onRemove}>
          Remove this line
        </Button>
      )}
    </li>
  );
}
