import type { Metadata } from "next";
import { PlannedModule } from "@/components/layout/planned-module";
import { MODULES } from "@/constants/navigation";

export const metadata: Metadata = { title: MODULES.kitchenAssistant.label };

export default function KitchenAssistantPage() {
  return <PlannedModule module={MODULES.kitchenAssistant} />;
}
