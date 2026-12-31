"use client";

import { Plus } from "lucide-react";
import { useId } from "react";
import { useFieldArray, useWatch } from "react-hook-form";
import { useInventory } from "@/components/inventory/inventory-context";
import { RowList } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/input";
import type { PurchaseFormParts } from "@/hooks/use-purchase-form";
import type { SuggestedLine } from "@/lib/utilities/purchase-review";
import type { PurchaseInput } from "@/lib/validation/purchases";
import type { ListEntry } from "@/services/inventory/grocery-settings-service";
import { ReviewLine, type ReviewLineHelp } from "./review-line";

interface ReviewLinesProps extends Omit<ReviewLineHelp, "categories" | "suggestionsId"> {
  parts: PurchaseFormParts;
  /** What the form started with, in the same order. Lines that someone adds come after them. */
  suggested: SuggestedLine[];
  categories: ListEntry[];
  emptyText?: string;
}

export const toLineInputs = (lines: SuggestedLine[]): PurchaseInput["lines"] =>
  lines.map(({ itemId, action, name, quantity, unit, lineTotal, locationId, categoryId }) => ({
    ...{ itemId, action, name, quantity, unit, lineTotal, locationId, categoryId },
    dateType: "best_before",
    useByDate: "",
  }));

/** What happens with each thing that was bought. */
export function ReviewLines({
  parts,
  suggested,
  categories,
  products,
  emptyText,
  ...help
}: ReviewLinesProps) {
  const suggestionsId = useId();
  const { fields, append, remove } = useFieldArray({ control: parts.form.control, name: "lines" });
  return (
    <div className="grid gap-4">
      <PlaceForTheRest form={parts.form} />
      {fields.length === 0 && emptyText && <p className="text-muted-foreground">{emptyText}</p>}
      {fields.length > 0 && (
        <RowList>
          {fields.map(({ id }, index) => (
            <ReviewLine
              key={id}
              index={index}
              suggested={suggested[index]}
              parts={parts}
              products={products}
              categories={categories}
              suggestionsId={suggestionsId}
              onRemove={() => remove(index)}
              {...help}
            />
          ))}
        </RowList>
      )}
      <datalist id={suggestionsId}>
        {products.map(({ id, name }) => (
          <option key={id} value={name} />
        ))}
      </datalist>
      <Button
        variant="secondary"
        className="justify-self-start"
        onClick={() =>
          append({
            action: "add",
            name: "",
            quantity: "1",
            unit: "item",
            lineTotal: "",
            locationId: "",
            categoryId: categories.find(({ isRequired }) => isRequired)?.id ?? "",
            dateType: "best_before",
            useByDate: "",
          })
        }
      >
        <Plus aria-hidden />
        {help.kind === "receipt" ? "Add a line" : "Add something else you bought"}
      </Button>
    </div>
  );
}

/** One answer for everything that has no place yet, which is most of a first receipt. */
function PlaceForTheRest({ form }: Pick<PurchaseFormParts, "form">) {
  const { places } = useInventory();
  const lines = useWatch({ control: form.control, name: "lines" });
  const missing = lines.flatMap(({ action, locationId }, index) =>
    action === "add" && !locationId ? [index] : [],
  );
  if (missing.length < 2) return null;
  return (
    <Field label={`Put the ${missing.length} items without a place in`} className="max-w-md">
      {(control) => (
        <Select
          {...control}
          value=""
          onChange={(event) => {
            for (const index of missing) {
              form.setValue(`lines.${index}.locationId`, event.target.value, {
                shouldValidate: form.formState.isSubmitted,
              });
            }
          }}
        >
          <option value="" disabled>
            Choose
          </option>
          {places.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}
