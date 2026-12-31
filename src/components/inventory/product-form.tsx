"use client";

import { toast } from "sonner";
import { updateProductAction } from "@/app/(dashboard)/inventory/actions";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { unitOptions } from "@/constants/units";
import { useActionForm } from "@/hooks/use-action-form";
import { type ProductDetails, productSchema } from "@/lib/validation/inventory";
import type { ProductStock } from "@/services/inventory/inventory-service";
import { useInventory } from "./inventory-context";

interface ProductFormProps {
  product: ProductStock;
  categories: { id: string; name: string }[];
}

export function ProductForm({ product, categories }: ProductFormProps) {
  const { measurementSystem } = useInventory();
  const { register, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: productSchema,
    defaultValues: {
      name: product.name,
      categoryId: product.categoryId,
      defaultUnit: product.defaultUnit,
      lowStockQuantity: product.lowStockQuantity === null ? "" : String(product.lowStockQuantity),
    },
    action: (values: ProductDetails) => updateProductAction(product.id, values),
    onSuccess: (_, { name }) => toast.success(`${name} saved`),
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-md gap-5">
      <FormError>{failure?.message}</FormError>
      <Field label="Name" error={fieldError("name")}>
        {(control) => <Input {...control} autoComplete="off" {...register("name")} />}
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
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
        <Field label="Totals shown in" error={fieldError("defaultUnit")}>
          {(control) => (
            <Select {...control} {...register("defaultUnit")}>
              {unitOptions(measurementSystem, product.defaultUnit).map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <Field
        label="Running low below"
        hint="In the unit above. Leave it empty if you don't want to be told."
        error={fieldError("lowStockQuantity")}
      >
        {(control) => (
          <Input {...control} inputMode="decimal" autoComplete="off" {...register("lowStockQuantity")} />
        )}
      </Field>
      <Button type="submit" isPending={isPending} className="justify-self-start">
        Save changes
      </Button>
    </form>
  );
}
