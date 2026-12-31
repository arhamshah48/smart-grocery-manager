import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader, Shelf } from "@/components/layout/page";
import { canChangeGroceries } from "@/lib/permissions/roles";
import { requireHousehold } from "@/services/households/household-service";
import { listShoppingLists } from "@/services/shopping/shopping-service";

export const metadata: Metadata = { title: "Shopping lists" };

/** Opens the list that is in use, so getting to it from anywhere is one tap. */
export default async function ShoppingPage() {
  const household = await requireHousehold();
  const lists = await listShoppingLists(household.id);
  const list = lists.find(({ toBuy, inBasket }) => toBuy + inBasket > 0) ?? lists[0];
  if (list) redirect(`/shopping/${list.id}`);
  if (canChangeGroceries(household.role)) redirect("/shopping/lists");
  return (
    <>
      <PageHeader title="Shopping lists" />
      <Shelf title="Lists">
        <p className="text-muted-foreground">
          When someone in your household starts a list, it shows up here.
        </p>
      </Shelf>
    </>
  );
}
