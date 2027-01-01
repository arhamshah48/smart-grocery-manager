"use client";

import { CalendarPlus } from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { addMealsAction } from "@/app/(dashboard)/meal-planner/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import type { MealType } from "@/constants/ingredients";
import { useRequestId } from "@/hooks/use-request-id";
import { MealForm } from "./meal-form";

interface AddToPlanProps {
  householdId: string;
  recipe: { id: string; title: string; mealType: MealType };
  servings: number;
  days: string[];
  locale: string;
}

/** From a recipe's own page, for one of the next two weeks. */
export function AddToPlan({ householdId, recipe, servings, days, locale }: AddToPlanProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const request = useRequestId();
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary">
          <CalendarPlus aria-hidden />
          Plan this
        </Button>
      </DialogTrigger>
      <DialogContent title={`Plan ${recipe.title}`}>
        <MealForm
          initial={{
            day: days[0]!,
            mealType: recipe.mealType,
            servings,
            recipeId: recipe.id,
            title: recipe.title,
          }}
          days={days}
          locale={locale}
          submitLabel="Add to plan"
          action={(details) => addMealsAction(householdId, [{ id: request.idFor(details), details }])}
          onDone={({ day }) => {
            request.finish();
            setIsOpen(false);
            toast.success(`${recipe.title} is on the plan`, {
              action: {
                label: "See plan",
                onClick: () => router.push(`/meal-planner?week=${day}` as Route),
              },
            });
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
