import type { Metadata } from "next";
import { PlannedModule } from "@/components/layout/planned-module";
import { MODULES } from "@/constants/navigation";

export const metadata: Metadata = { title: MODULES.mealPlanner.label };

export default function MealPlannerPage() {
  return <PlannedModule module={MODULES.mealPlanner} />;
}
