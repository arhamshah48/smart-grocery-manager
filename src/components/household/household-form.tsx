"use client";

import { toast } from "sonner";
import { createHouseholdAction, updateHouseholdAction } from "@/app/(dashboard)/household/actions";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { DEFAULT_REGION, findRegion } from "@/constants/regions";
import { useActionForm } from "@/hooks/use-action-form";
import { weekdayNames } from "@/lib/utilities/dates";
import { type HouseholdSettings, householdSettingsSchema } from "@/lib/validation/households";

interface HouseholdFormProps {
  /** Set to edit an existing household. Left out, the form creates a new one. */
  household?: HouseholdSettings & { id: string };
}

export function HouseholdForm({ household }: HouseholdFormProps) {
  const region = findRegion(household?.countryCode ?? "") ?? DEFAULT_REGION;
  const { form, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: householdSettingsSchema,
    defaultValues: household ?? {
      name: "",
      countryCode: region.countryCode,
      timezone: region.defaultTimezone,
      measurementSystem: region.measurementSystem,
      weekStartsOn: region.weekStartsOn,
    },
    action: (values: HouseholdSettings) =>
      household ? updateHouseholdAction(household.id, values) : createHouseholdAction(values),
    onSuccess: (_, values) => {
      form.reset(values);
      toast.success("Household settings saved");
    },
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-md gap-5">
      <FormError>{failure?.message}</FormError>
      <Field label="Household name" error={fieldError("name")}>
        {(control) => (
          <Input {...control} autoComplete="off" placeholder="Maple Street" {...form.register("name")} />
        )}
      </Field>
      <Field
        label="Time zone"
        hint="Decides when something counts as expiring today."
        error={fieldError("timezone")}
      >
        {(control) => (
          <Select {...control} {...form.register("timezone")}>
            {region.timezones.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Units" error={fieldError("measurementSystem")}>
          {(control) => (
            <Select {...control} {...form.register("measurementSystem")}>
              <option value="metric">Metric (kg, L)</option>
              <option value="imperial">Imperial (lb, fl oz)</option>
            </Select>
          )}
        </Field>
        <Field label="Week starts on" error={fieldError("weekStartsOn")}>
          {(control) => (
            <Select {...control} {...form.register("weekStartsOn")}>
              {weekdayNames(region.locale).map((name, day) => (
                <option key={name} value={day}>
                  {name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <p className="text-sm text-muted-foreground">
        Set up for {region.countryName}, with prices in {region.currencyName} ({region.currencyCode}).
      </p>
      <Button type="submit" isPending={isPending} className="justify-self-start">
        {household ? "Save changes" : "Create household"}
      </Button>
    </form>
  );
}
