import type { Metadata } from "next";
import { PlannedModule } from "@/components/layout/planned-module";
import { MODULES } from "@/constants/navigation";

export const metadata: Metadata = { title: MODULES.expenses.label };

export default function ExpensesPage() {
  return <PlannedModule module={MODULES.expenses} />;
}
