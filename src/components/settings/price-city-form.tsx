"use client";

import { toast } from "sonner";
import { setPriceCityAction } from "@/app/(dashboard)/settings/groceries/actions";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Select } from "@/components/ui/input";
import { useActionForm } from "@/hooks/use-action-form";
import { priceCitySchema } from "@/lib/validation/prices";

interface PriceCityFormProps {
  householdId: string;
  cities: readonly string[];
  /** Nothing while store prices are off. */
  city?: string;
}

/** Choosing a city is what turns store prices on, so it says here what that sends and to whom. */
export function PriceCityForm({ householdId, cities, city = "" }: PriceCityFormProps) {
  const { register, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: priceCitySchema,
    defaultValues: { city },
    action: (values: { city: string }) => setPriceCityAction(householdId, values),
    onSuccess: (_, chosen) =>
      toast.success(chosen.city ? `Showing prices in ${chosen.city}` : "Store prices are off"),
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-md gap-5">
      <FormError>{failure?.message}</FormError>
      <Field label="Nearest city" error={fieldError("city")}>
        {(control) => (
          <Select {...control} {...register("city")}>
            <option value="">{city ? "Turn store prices off" : "Off"}</option>
            {cities.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <p className="text-sm text-muted-foreground">
        The names of the things on your lists and in your price alerts, and this city, are sent to HuntPrice,
        which collects prices from store websites once a week. Nothing about you or your household is sent.
      </p>
      <Button type="submit" variant="secondary" isPending={isPending} className="justify-self-start">
        {city ? "Save city" : "Show prices"}
      </Button>
    </form>
  );
}
