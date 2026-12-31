import type { Metadata } from "next";
import { PlannedModule } from "@/components/layout/planned-module";
import { MODULES } from "@/constants/navigation";

export const metadata: Metadata = { title: MODULES.inventory.label };

export default function InventoryPage() {
  return <PlannedModule module={MODULES.inventory} />;
}
