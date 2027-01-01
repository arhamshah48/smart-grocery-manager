import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AddGroceriesForm } from "@/components/inventory/add-groceries-form";
import { InventoryProvider } from "@/components/inventory/inventory-context";
import type { InventorySettings } from "@/components/inventory/inventory-settings";

vi.mock("@/app/(dashboard)/inventory/actions", () => ({ addGroceriesAction: vi.fn(), undoAction: vi.fn() }));

it("recognises something that was only just added, once the list catches up", () => {
  const settings = {
    places: [{ id: "fridge", name: "Refrigerator" }],
    locale: "en-CA",
    measurementSystem: "metric",
    currencyCode: "CAD",
    canChange: true,
    canSeeMoney: true,
  } satisfies InventorySettings;
  type Props = Parameters<typeof AddGroceriesForm>[0];
  const form = (products: Props["products"]) => (
    <InventoryProvider {...settings}>
      <AddGroceriesForm
        householdId="h"
        categories={[]}
        products={products}
        today="2027-01-01"
        scanned={
          {
            barcode: "0068700011825",
            from: "household",
            details: { name: "Milk", pack: { quantity: 2, unit: "l" } },
          } as Props["scanned"]
        }
      />
    </InventoryProvider>
  );
  const { rerender } = render(form([]));
  expect(screen.queryByText(/You have/)).toBeNull();
  const milk = { id: "milk", name: "Milk", quantity: 4, defaultUnit: "l" } as Props["products"][number];
  rerender(form([milk]));
  expect(screen.getByText(/You have 4 L\./)).toBeVisible();
  expect(screen.queryByText(/already on your list/)).toBeNull();
});
