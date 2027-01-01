"use client";

import { type ReactNode } from "react";
import type { UseFormRegisterReturn } from "react-hook-form";
import { toast } from "sonner";
import { saveFoodRulesAction } from "@/app/(dashboard)/settings/food/actions";
import { Shelf } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input, TextArea } from "@/components/ui/input";
import { ALLERGENS, CUISINES, DIETS, labelOf, STAPLES } from "@/constants/ingredients";
import { useActionForm } from "@/hooks/use-action-form";
import type { FoodRules } from "@/lib/recipes/types";
import { type FoodRulesInput, foodRulesSchema } from "@/lib/validation/recipes";

export function FoodRulesForm({ householdId, rules }: { householdId: string; rules: FoodRules }) {
  const { form, register, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: foodRulesSchema,
    defaultValues: {
      diets: rules.diets,
      allergies: rules.allergies,
      avoided: rules.avoided.join(", "),
      disliked: rules.disliked.join(", "),
      cuisines: rules.cuisines as FoodRulesInput["cuisines"],
      staples: rules.staples as FoodRulesInput["staples"],
      notes: rules.notes ?? "",
    },
    action: (values: FoodRulesInput) => saveFoodRulesAction(householdId, values),
    onSuccess: () => toast.success("Saved"),
  });

  return (
    <form onSubmit={onSubmit} noValidate>
      <Shelf title="Allergies" description="A recipe with any of these is never shown.">
        <Choices
          legend="Allergies"
          options={Object.entries(ALLERGENS).map(([value, label]) => ({ value, label }))}
          chosen={rules.allergies}
          field={form.register("allergies")}
        />
      </Shelf>
      <Shelf title="Diets" description="A recipe has to fit all of them.">
        <Choices
          legend="Diets"
          options={Object.entries(DIETS).map(([value, { label }]) => ({ value, label }))}
          chosen={rules.diets}
          field={form.register("diets")}
        />
        <p className="mt-3 max-w-prose text-sm text-muted-foreground">
          Jain leaves out everything that grows underground, including onion, garlic and potato, and also
          mushrooms, eggs and honey.
        </p>
      </Shelf>
      <Shelf title="Ingredients">
        <div className="grid max-w-xl gap-5">
          <Field
            label="Never use"
            hint="Another allergy, or anything nobody should be served. Put commas between them."
            error={fieldError("avoided")}
          >
            {(control) => <Input {...control} placeholder="Kiwi, pork" {...register("avoided")} />}
          </Field>
          <Field
            label="Rather not"
            hint="Recipes with these move down, and are still shown."
            error={fieldError("disliked")}
          >
            {(control) => <Input {...control} placeholder="Olives, cilantro" {...register("disliked")} />}
          </Field>
        </div>
      </Shelf>
      <Shelf title="Always in the kitchen" description="Recipes count on these without looking for them.">
        <Choices
          legend="Always in the kitchen"
          options={STAPLES.map((value) => ({ value, label: capitalise(labelOf(value)) }))}
          chosen={rules.staples}
          field={form.register("staples")}
        />
      </Shelf>
      <Shelf title="Cuisines you like" description="Their recipes come first.">
        <Choices
          legend="Cuisines you like"
          options={CUISINES.map((value) => ({ value, label: value }))}
          chosen={rules.cuisines}
          field={form.register("cuisines")}
        />
      </Shelf>
      <Shelf title="Anything else">
        <div className="grid max-w-xl gap-5">
          <Field
            label="House rules"
            hint="Only the AI in the Kitchen Assistant reads this, if it is turned on. Put allergies above, where they are checked."
            error={fieldError("notes")}
          >
            {(control) => (
              <TextArea {...control} placeholder="We don't eat after sunset" {...register("notes")} />
            )}
          </Field>
          <FormError>{failure?.message}</FormError>
          <Button type="submit" isPending={isPending} className="justify-self-start">
            Save changes
          </Button>
        </div>
      </Shelf>
    </form>
  );
}

interface ChoicesProps {
  legend: string;
  options: { value: string; label: string }[];
  chosen: readonly string[];
  field: UseFormRegisterReturn;
}

/** Any number of a few things, as boxes that are easy to hit. */
function Choices({ legend, options, chosen, field }: ChoicesProps): ReactNode {
  return (
    <fieldset>
      <legend className="sr-only">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(({ value, label }) => (
          <label
            key={value}
            className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-control border border-border bg-card px-3.5 text-sm transition-colors hover:border-foreground/25 has-checked:border-primary has-checked:bg-accent has-checked:text-accent-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 lg:min-h-9"
          >
            <input
              type="checkbox"
              value={value}
              defaultChecked={chosen.includes(value)}
              {...field}
              className="size-4 accent-primary"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
