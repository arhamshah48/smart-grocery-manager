"use client";

import { createContext, type ReactNode, use } from "react";

/** What every row needs to know about the household. */
interface InventoryContextValue {
  places: { id: string; name: string }[];
  locale: string;
  measurementSystem: "metric" | "imperial";
  currencyCode: string;
  /** Viewers see the groceries without the controls. The database refuses them either way. */
  canChange: boolean;
}

const InventoryContext = createContext<InventoryContextValue | undefined>(undefined);

export function InventoryProvider({ children, ...value }: InventoryContextValue & { children: ReactNode }) {
  return <InventoryContext value={value}>{children}</InventoryContext>;
}

export function useInventory(): InventoryContextValue {
  const value = use(InventoryContext);
  if (!value) throw new Error("useInventory needs an InventoryProvider around it");
  return value;
}
