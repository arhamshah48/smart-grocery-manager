"use client";

import { useState } from "react";
import { toast } from "sonner";
import { updateShoppingItemAction } from "@/app/(dashboard)/shopping/actions";
import { useInventory } from "@/components/inventory/inventory-context";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { unitOptions } from "@/constants/units";
import { useActionForm } from "@/hooks/use-action-form";
import { type ShoppingItemDetails, shoppingItemSchema } from "@/lib/validation/shopping";
import type { ShoppingItem } from "@/services/shopping/shopping-service";

interface EditItemProps {
  item: ShoppingItem;
  categories: { id: string; name: string }[];
  onRemove: () => void;
}

export function EditItem({ item, categories, onRemove }: EditItemProps) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" aria-label={`Edit ${item.name}`}>
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent title={`Edit ${item.name}`}>
        <EditItemForm
          item={item}
          categories={categories}
          onDone={() => setIsOpen(false)}
          onRemove={() => {
            setIsOpen(false);
            onRemove();
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function EditItemForm({ item, categories, onRemove, onDone }: EditItemProps & { onDone: () => void }) {
  const { measurementSystem } = useInventory();
  const { register, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: shoppingItemSchema,
    defaultValues: {
      name: item.name,
      quantity: item.quantity === null ? "" : String(item.quantity),
      unit: item.unit ?? "item",
      note: item.note ?? "",
      categoryId: item.productId ? "" : item.categoryId,
    },
    action: (values: ShoppingItemDetails) => updateShoppingItemAction(item.id, values),
    onSuccess: (_, { name }) => {
      toast.success(`${name} saved`);
      onDone();
    },
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      <FormError>{failure?.message}</FormError>
      <Field label="Name" error={fieldError("name")}>
        {(control) => <Input {...control} autoComplete="off" {...register("name")} />}
      </Field>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] items-start gap-3">
        <Field label="Amount" hint="Empty if it doesn't matter." error={fieldError("quantity")}>
          {(control) => (
            <Input {...control} inputMode="decimal" autoComplete="off" {...register("quantity")} />
          )}
        </Field>
        <Field label="Unit">
          {(control) => (
            <Select {...control} {...register("unit")}>
              {unitOptions(measurementSystem).map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <Field label="Note" error={fieldError("note")}>
        {(control) => <Input {...control} autoComplete="off" {...register("note")} />}
      </Field>
      {!item.productId && (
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
      <div className="grid gap-2 sm:grid-cols-2">
        <Button type="submit" isPending={isPending}>
          Save changes
        </Button>
        <Button variant="secondary" disabled={isPending} onClick={onRemove}>
          Take off the list
        </Button>
      </div>
    </form>
  );
}
