"use client";

import { Plus, X } from "lucide-react";
import { useId } from "react";
import { useFieldArray, useWatch } from "react-hook-form";
import { useInventory } from "@/components/inventory/inventory-context";
import { RowList } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import type { PurchaseFormParts } from "@/hooks/use-purchase-form";
import { findByName } from "@/lib/utilities/match-products";

interface PurchaseLinesProps {
  parts: PurchaseFormParts;
  products: { id: string; name: string; categoryId: string }[];
  categories: { id: string; name: string }[];
}

/** What was bought, as far as someone wants to write it down. Nothing here touches the inventory. */
export function PurchaseLines({ parts, products, categories }: PurchaseLinesProps) {
  const { form, register, fieldError } = parts;
  const { currencyCode } = useInventory();
  const suggestionsId = useId();
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "lines" });
  const lines = useWatch({ control: form.control, name: "lines" });
  return (
    <div className="grid gap-4">
      {fields.length > 0 && (
        <RowList>
          {fields.map(({ id }, index) => {
            const known = findByName(lines[index]?.name ?? "", products);
            const category = categories.find((candidate) => candidate.id === known?.categoryId);
            return (
              <li
                key={id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_7rem_minmax(0,11rem)_auto]"
              >
                <Field label="What" error={fieldError(`lines.${index}.name`)}>
                  {(control) => (
                    <Input
                      {...control}
                      list={suggestionsId}
                      autoComplete="off"
                      {...register(`lines.${index}.name`)}
                    />
                  )}
                </Field>
                <Button
                  variant="ghost"
                  size="icon"
                  className="mt-6.5 sm:order-last"
                  aria-label={`Remove ${lines[index]?.name || "this line"}`}
                  onClick={() => remove(index)}
                >
                  <X aria-hidden />
                </Button>
                <div className="col-span-2 grid grid-cols-2 items-start gap-3 sm:contents">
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
                  {category ? (
                    <div className="grid gap-1.5">
                      <p className="text-sm font-medium">Category</p>
                      <p className="py-2.5 lg:py-1.5 lg:text-sm">{category.name}</p>
                    </div>
                  ) : (
                    <Field label="Category" error={fieldError(`lines.${index}.categoryId`)}>
                      {(control) => (
                        <Select {...control} {...register(`lines.${index}.categoryId`)}>
                          <option value="">None</option>
                          {categories.map(({ id: categoryId, name }) => (
                            <option key={categoryId} value={categoryId}>
                              {name}
                            </option>
                          ))}
                        </Select>
                      )}
                    </Field>
                  )}
                </div>
              </li>
            );
          })}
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
        onClick={() => append({ action: "keep", name: "", lineTotal: "", categoryId: "" })}
      >
        <Plus aria-hidden />
        Add a line
      </Button>
    </div>
  );
}
