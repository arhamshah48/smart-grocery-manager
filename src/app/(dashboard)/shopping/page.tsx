import type { Metadata } from "next";
import { PlannedModule } from "@/components/layout/planned-module";
import { MODULES } from "@/constants/navigation";

export const metadata: Metadata = { title: MODULES.shopping.label };

export default function ShoppingPage() {
  return <PlannedModule module={MODULES.shopping} />;
}
