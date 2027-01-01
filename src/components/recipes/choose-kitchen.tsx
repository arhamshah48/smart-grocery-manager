"use client";

import Link from "next/link";
import { toast } from "sonner";
import { chooseKitchenAction } from "@/app/(dashboard)/settings/food/actions";
import { FormError } from "@/components/ui/field";
import { KITCHENS, type Kitchen } from "@/constants/ingredients";
import { useRunAction } from "@/hooks/use-run-action";

interface ChooseKitchenProps {
  householdId: string;
  canChange: boolean;
}

/** Asked once, before any recipe is shown. */
export function ChooseKitchen({ householdId, canChange }: ChooseKitchenProps) {
  const { run, isPending, error } = useRunAction();
  const choose = (kitchen: Kitchen) =>
    run(
      () => chooseKitchenAction(householdId, kitchen),
      () =>
        toast.success(`Recipes are now ${KITCHENS[kitchen].label}`, {
          description: (
            <Link href="/settings/food" className="underline underline-offset-4">
              Add allergies and what you avoid
            </Link>
          ),
        }),
    );

  return (
    <section aria-labelledby="choose-kitchen" className="grid max-w-3xl gap-5 border-t border-border py-7">
      <div className="grid gap-1">
        <h2 id="choose-kitchen" className="text-lg">
          What does your household eat?
        </h2>
        <p className="max-w-prose text-muted-foreground">
          {canChange
            ? "Recipes here never have meat, fish or eggs. Choose one to see them. You can change it at any time under What we eat."
            : "Recipes show up here once someone who can make changes chooses Vegetarian or Pure Jain."}
        </p>
      </div>
      {canChange && (
        <>
          <FormError>{error}</FormError>
          <div className="grid gap-3 sm:grid-cols-2">
            {(Object.keys(KITCHENS) as Kitchen[]).map((kitchen) => (
              <button
                key={kitchen}
                type="button"
                disabled={isPending}
                onClick={() => choose(kitchen)}
                className="grid cursor-pointer content-start gap-1.5 rounded-container border border-border bg-card p-5 text-left transition-colors hover:border-primary hover:bg-accent disabled:cursor-default disabled:opacity-60"
              >
                <span className="font-medium">{KITCHENS[kitchen].label}</span>
                <span className="text-sm text-muted-foreground">{KITCHENS[kitchen].summary}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
