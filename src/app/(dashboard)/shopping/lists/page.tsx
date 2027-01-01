import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EditableList } from "@/components/layout/editable-list";
import { Shelf } from "@/components/layout/page";
import { ShoppingHeader } from "@/components/shopping/shopping-header";
import { priceCityOf } from "@/constants/price-cities";
import { canChangeGroceries } from "@/lib/permissions/roles";
import { requireHousehold } from "@/services/households/household-service";
import { listShoppingLists } from "@/services/shopping/shopping-service";
import { createShoppingListAction, removeShoppingListAction, renameShoppingListAction } from "../actions";

export const metadata: Metadata = { title: "Edit shopping lists" };

export default async function EditShoppingListsPage() {
  const household = await requireHousehold();
  if (!canChangeGroceries(household.role)) redirect("/shopping");
  const lists = await listShoppingLists(household.id);
  return (
    <>
      <ShoppingHeader lists={lists} canChange hasPrices={Boolean(priceCityOf(household))} />
      <Shelf
        title="Your lists"
        description={
          lists.length > 0 ? "Everyone in the household shares them." : "Start one, such as Groceries."
        }
      >
        <EditableList
          entries={lists}
          noun="list"
          removeDescription="Everything on it goes too. What you bought from it stays in the inventory and in expenses."
          add={createShoppingListAction.bind(null, household.id)}
          rename={renameShoppingListAction}
          remove={removeShoppingListAction}
        />
      </Shelf>
    </>
  );
}
