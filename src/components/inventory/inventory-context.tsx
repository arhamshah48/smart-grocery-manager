"use client";

import { createContext, type ReactNode, use } from "react";
import type { InventorySettings } from "./inventory-settings";

const InventoryContext = createContext<InventorySettings | undefined>(undefined);

export function InventoryProvider({ children, ...settings }: InventorySettings & { children: ReactNode }) {
  return <InventoryContext value={settings}>{children}</InventoryContext>;
}

export function useInventory(): InventorySettings {
  const settings = use(InventoryContext);
  if (!settings) throw new Error("useInventory needs an InventoryProvider around it");
  return settings;
}
