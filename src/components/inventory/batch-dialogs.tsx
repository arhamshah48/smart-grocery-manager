"use client";

import type { ReactNode } from "react";
import { toast } from "sonner";
import {
  consumeAction,
  correctAction,
  discardAction,
  moveAction,
  updateBatchAction,
} from "@/app/(dashboard)/inventory/actions";
import { Button } from "@/components/ui/button";
import { DialogContent } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/ui/field";
import { Select } from "@/components/ui/input";
import { formatQuantity } from "@/constants/units";
import { useActionForm } from "@/hooks/use-action-form";
import { useRequestId } from "@/hooks/use-request-id";
import {
  type Amount,
  amountSchema,
  batchDetailsSchema,
  DISCARD_REASONS,
  discardSchema,
  moveSchema,
} from "@/lib/validation/inventory";
import type { InventoryItem } from "@/services/inventory/inventory-service";
import { AmountFields } from "./amount-fields";
import { PackageDateFields, PurchaseFields } from "./batch-details-fields";
import { useInventory } from "./inventory-context";
import { toastWithUndo } from "./undo-toast";

interface BatchDialogProps {
  item: InventoryItem;
  onDone: () => void;
  onCloseAutoFocus: (event: Event) => void;
}

interface FormShellProps {
  onSubmit: React.SubmitEventHandler<HTMLFormElement>;
  failure?: { message: string };
  children: ReactNode;
}

function FormShell({ onSubmit, failure, children }: FormShellProps) {
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      <FormError>{failure?.message}</FormError>
      {children}
    </form>
  );
}

export function UseDialog({ item, onDone, onCloseAutoFocus }: BatchDialogProps) {
  const { locale } = useInventory();
  const request = useRequestId();
  const { form, register, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: amountSchema,
    defaultValues: { quantity: item.unit === "item" ? "1" : "", unit: item.unit },
    action: (values: Amount) => consumeAction({ id: item.id, requestId: request.idFor(values) }, values),
    onSuccess: ({ movementId }, { quantity, unit }) => {
      request.finish();
      toastWithUndo(`Used ${formatQuantity(quantity, unit, locale)} of ${item.productName}`, movementId);
      onDone();
    },
  });
  const all = formatQuantity(item.quantity, item.unit, locale);

  return (
    <DialogContent
      title={`Use ${item.productName}`}
      description={`${all} left in ${item.locationName}.`}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <FormShell onSubmit={onSubmit} failure={failure}>
        <AmountFields register={register} error={fieldError("quantity")} like={item.unit} />
        <div className="grid gap-2 sm:grid-cols-2">
          <Button type="submit" isPending={isPending}>
            Use
          </Button>
          <Button
            variant="secondary"
            disabled={isPending}
            onClick={() => {
              form.setValue("quantity", String(item.quantity));
              form.setValue("unit", item.unit);
              void onSubmit();
            }}
          >
            Use all {all}
          </Button>
        </div>
      </FormShell>
    </DialogContent>
  );
}

export function DiscardDialog({ item, onDone, onCloseAutoFocus }: BatchDialogProps) {
  const { locale } = useInventory();
  const request = useRequestId();
  const { register, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: discardSchema,
    defaultValues: {
      quantity: String(item.quantity),
      unit: item.unit,
      reason: (item.daysLeft ?? 0) < 0 ? "past_date" : "spoiled",
    },
    action: (values) => discardAction({ id: item.id, requestId: request.idFor(values) }, values),
    onSuccess: ({ movementId }, { quantity, unit }) => {
      request.finish();
      toastWithUndo(`Threw out ${formatQuantity(quantity, unit, locale)} of ${item.productName}`, movementId);
      onDone();
    },
  });

  return (
    <DialogContent
      title={`Throw out ${item.productName}`}
      description="Kept in the history as thrown out, not used."
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <FormShell onSubmit={onSubmit} failure={failure}>
        <AmountFields register={register} error={fieldError("quantity")} like={item.unit} />
        <Field label="Why">
          {(control) => (
            <Select {...control} {...register("reason")}>
              {Object.entries(DISCARD_REASONS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Button type="submit" isPending={isPending}>
          Throw out
        </Button>
      </FormShell>
    </DialogContent>
  );
}

export function MoveDialog({ item, onDone, onCloseAutoFocus }: BatchDialogProps) {
  const { places, locale } = useInventory();
  const request = useRequestId();
  const others = places.filter(({ id }) => id !== item.locationId);
  const { register, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: moveSchema,
    defaultValues: { quantity: String(item.quantity), unit: item.unit, locationId: others[0]?.id ?? "" },
    action: (values) => moveAction({ id: item.id, requestId: request.idFor(values) }, values),
    onSuccess: ({ movementId }, { quantity, unit, locationId }) => {
      request.finish();
      const place = places.find(({ id }) => id === locationId)?.name;
      // Moving part of it starts a second batch, which is moved back by hand instead.
      if (quantity === item.quantity && unit === item.unit) {
        toastWithUndo(`Moved ${item.productName} to ${place}`, movementId);
      } else {
        toast.success(`Moved ${formatQuantity(quantity, unit, locale)} of ${item.productName} to ${place}`);
      }
      onDone();
    },
  });

  return (
    <DialogContent
      title={`Move ${item.productName}`}
      description={`Now in ${item.locationName}. The date stays the same, so edit it if freezing changes it.`}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <FormShell onSubmit={onSubmit} failure={failure}>
        <Field label="Move to" error={fieldError("locationId")}>
          {(control) => (
            <Select {...control} {...register("locationId")}>
              {others.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <AmountFields register={register} error={fieldError("quantity")} like={item.unit} />
        <Button type="submit" isPending={isPending}>
          Move
        </Button>
      </FormShell>
    </DialogContent>
  );
}

export function CorrectDialog({ item, onDone, onCloseAutoFocus }: BatchDialogProps) {
  const { locale } = useInventory();
  const request = useRequestId();
  const { register, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: amountSchema,
    defaultValues: { quantity: String(item.quantity), unit: item.unit },
    action: (values: Amount) => correctAction({ id: item.id, requestId: request.idFor(values) }, values),
    onSuccess: ({ movementId }, { quantity, unit }) => {
      request.finish();
      toastWithUndo(`${item.productName} corrected to ${formatQuantity(quantity, unit, locale)}`, movementId);
      onDone();
    },
  });

  return (
    <DialogContent
      title={`Correct the amount of ${item.productName}`}
      description="For when the number is wrong. It doesn't count as used or thrown out."
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <FormShell onSubmit={onSubmit} failure={failure}>
        <AmountFields
          label="What's really there"
          register={register}
          error={fieldError("quantity")}
          like={item.unit}
        />
        <Button type="submit" isPending={isPending}>
          Save amount
        </Button>
      </FormShell>
    </DialogContent>
  );
}

export function EditDialog({ item, onDone, onCloseAutoFocus }: BatchDialogProps) {
  const { currencyCode } = useInventory();
  const { register, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: batchDetailsSchema,
    defaultValues: {
      dateType: item.dateType === "expiry" ? "expiry" : "best_before",
      useByDate: item.useByDate ?? "",
      purchasedOn: item.purchasedOn ?? "",
      brand: item.brand ?? "",
      price: item.price === null ? "" : item.price.toFixed(2),
      notes: item.notes ?? "",
    },
    action: (values) => updateBatchAction(item.id, values),
    onSuccess: () => {
      toast.success(`${item.productName} saved`);
      onDone();
    },
  });

  return (
    <DialogContent
      title={`Edit ${item.productName}`}
      description="Only this purchase. Its name and category are on the product's page."
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <FormShell onSubmit={onSubmit} failure={failure}>
        <PackageDateFields register={register} fieldError={fieldError} />
        <PurchaseFields
          register={register}
          fieldError={fieldError}
          currencyCode={item.currencyCode ?? currencyCode}
        />
        <Button type="submit" isPending={isPending}>
          Save changes
        </Button>
      </FormShell>
    </DialogContent>
  );
}
