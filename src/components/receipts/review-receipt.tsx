"use client";

import { Plus } from "lucide-react";
import { type ReactNode, useId, useRef } from "react";
import { type Control, useFieldArray, type UseFormReturn, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { confirmReceiptAction } from "@/app/(dashboard)/inventory/receipts/actions";
import { useInventory } from "@/components/inventory/inventory-context";
import { RowList, Shelf } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { useActionForm } from "@/hooks/use-action-form";
import { formatMoney } from "@/lib/utilities/money";
import { type AddedByHand, compareWithTotal } from "@/lib/utilities/receipt-review";
import { optionalPrice } from "@/lib/validation/inventory";
import { type ReceiptReview, receiptReviewSchema, type ReceiptReviewInput } from "@/lib/validation/receipts";
import type { ListEntry } from "@/services/inventory/grocery-settings-service";
import type { KnownProduct } from "@/services/inventory/inventory-service";
import type { SuggestedLine } from "@/services/receipts/prepare-review";
import type { Receipt } from "@/services/receipts/receipt-service";
import { ReviewLine } from "./review-line";

type ReviewControl = Control<ReceiptReviewInput, unknown, ReceiptReview>;

interface ReviewReceiptProps {
  receipt: Pick<Receipt, "id" | "storeName" | "purchasedOn" | "taxes" | "discountTotal" | "total">;
  lines: SuggestedLine[];
  picture: ReactNode;
  products: KnownProduct[];
  categories: ListEntry[];
  addedByHand: AddedByHand[];
}

export function ReviewReceipt({
  receipt,
  lines,
  picture,
  products,
  categories,
  addedByHand,
}: ReviewReceiptProps) {
  const { currencyCode } = useInventory();
  const suggestionsId = useId();
  /** Set after someone has been told that it looks like a purchase they already saved. */
  const allowDuplicate = useRef(false);
  const otherCategory = categories.find(({ isRequired }) => isRequired)?.id ?? "";

  const { form, register, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: receiptReviewSchema,
    defaultValues: {
      storeName: receipt.storeName ?? "",
      purchasedOn: receipt.purchasedOn ?? "",
      taxes: receipt.taxes,
      discountTotal: receipt.discountTotal || "",
      total: receipt.total ?? "",
      lines: lines.map(({ itemId, action, name, quantity, unit, lineTotal, locationId, categoryId }) => ({
        ...{ itemId, action, name, quantity, unit, lineTotal, locationId, categoryId },
        dateType: "best_before",
        useByDate: "",
      })),
    },
    action: (values: ReceiptReview) => confirmReceiptAction(receipt.id, values, allowDuplicate.current),
    onSuccess: (_, values) => {
      const added = values.lines.filter(({ action }) => action === "add").length;
      toast.success(
        added === 0 ? "Purchase saved" : `Saved, and added ${added === 1 ? "1 item" : `${added} items`}`,
      );
      // The same address now shows what was saved, which starts at the top.
      document.getElementById("content")?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    },
  });
  const lineFields = useFieldArray({ control: form.control, name: "lines" });
  const taxFields = useFieldArray({ control: form.control, name: "taxes" });

  return (
    <form
      onSubmit={(event) => {
        allowDuplicate.current = false;
        return onSubmit(event);
      }}
      noValidate
    >
      <Shelf title="Receipt">
        <div className="grid items-start gap-6 sm:grid-cols-2">
          {picture}
          <div className="grid gap-5">
            <Field label="Store" error={fieldError("storeName")}>
              {(control) => <Input {...control} autoComplete="off" {...register("storeName")} />}
            </Field>
            <Field label="Date on the receipt" error={fieldError("purchasedOn")}>
              {(control) => <Input {...control} type="date" {...register("purchasedOn")} />}
            </Field>
            <Field label={`Total in ${currencyCode}`} error={fieldError("total")}>
              {(control) => (
                <Input {...control} inputMode="decimal" autoComplete="off" {...register("total")} />
              )}
            </Field>
          </div>
        </div>
      </Shelf>

      <Shelf
        title="Lines"
        count={lineFields.fields.length}
        description="Receipts don't say when food goes off or where it's kept, so add that here."
      >
        <div className="grid gap-4">
          <PlaceForTheRest form={form} />
          {lineFields.fields.length === 0 && (
            <p className="text-muted-foreground">
              No lines could be read. Add them yourself, or save a clearer photo as a new receipt.
            </p>
          )}
          {lineFields.fields.length > 0 && (
            <RowList>
              {lineFields.fields.map(({ id }, index) => (
                <ReviewLine
                  key={id}
                  index={index}
                  read={lines[index]}
                  form={form}
                  register={register}
                  fieldError={fieldError}
                  products={products}
                  categories={categories}
                  addedByHand={addedByHand}
                  suggestionsId={suggestionsId}
                  onRemove={() => lineFields.remove(index)}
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
              lineFields.append({
                action: "add",
                name: "",
                quantity: "1",
                unit: "item",
                lineTotal: "",
                locationId: "",
                categoryId: otherCategory,
                dateType: "best_before",
                useByDate: "",
              })
            }
          >
            <Plus aria-hidden />
            Add a line
          </Button>
        </div>
      </Shelf>

      <Shelf title="Discounts and tax">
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
          {taxFields.fields.map(({ id }, index) => (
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
          {taxFields.fields.length < 6 && (
            <Button
              variant="secondary"
              className="justify-self-start"
              onClick={() => taxFields.append({ label: "", amount: "" })}
            >
              <Plus aria-hidden />
              Add a tax
            </Button>
          )}
          <Comparison control={form.control} />
        </div>
      </Shelf>

      <div className="grid justify-items-start gap-4 border-t border-border pt-6 lg:pl-62">
        <FormError>
          {failure?.message ??
            (form.formState.isSubmitted &&
              !form.formState.isValid &&
              "Some answers are missing. They're marked above.")}
        </FormError>
        {failure?.code === "duplicate_purchase" && (
          <Button
            variant="secondary"
            isPending={isPending}
            onClick={() => {
              allowDuplicate.current = true;
              void onSubmit();
            }}
          >
            It&apos;s a different purchase, save it
          </Button>
        )}
        <SaveButton control={form.control} isPending={isPending} />
      </div>
    </form>
  );
}

/** One answer for everything that has no place yet, which is most of a first receipt. */
function PlaceForTheRest({ form }: { form: UseFormReturn<ReceiptReviewInput, unknown, ReceiptReview> }) {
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

/** Says whether the lines explain the total. It never stops anyone, because receipts can be odd. */
function Comparison({ control }: { control: ReviewControl }) {
  const { currencyCode, locale } = useInventory();
  const [lines, taxes, discount, total] = useWatch({
    control,
    name: ["lines", "taxes", "discountTotal", "total"],
  });
  const read = (value: string | number | undefined) => optionalPrice.safeParse(value).data ?? 0;
  if (!read(total)) return null;

  const difference = compareWithTotal({
    lines: lines.filter(({ action }) => action !== "ignore").map(({ lineTotal }) => read(lineTotal)),
    taxes: taxes.map(({ amount }) => read(amount)),
    discount: read(discount),
    total: read(total),
  });
  const amount = formatMoney(Math.abs(difference), currencyCode, locale);
  return (
    <p className="text-sm text-muted-foreground">
      {difference === 0 && "The lines add up to the total."}
      {difference > 0 &&
        `The lines come to ${amount} more than the total. A price may be wrong, or money off missing.`}
      {difference < 0 && `The lines come to ${amount} less than the total. A line or a tax may be missing.`}
    </p>
  );
}

function SaveButton({ control, isPending }: { control: ReviewControl; isPending: boolean }) {
  const lines = useWatch({ control, name: "lines" });
  const count = lines.filter(({ action }) => action === "add").length;
  return (
    <Button type="submit" isPending={isPending}>
      {count === 0 ? "Save purchase" : `Save and add ${count === 1 ? "1 item" : `${count} items`}`}
    </Button>
  );
}
