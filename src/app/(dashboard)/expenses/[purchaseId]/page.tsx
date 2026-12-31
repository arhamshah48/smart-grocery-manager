import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DeletePurchase } from "@/components/expenses/delete-purchase";
import { PageHeader, Shelf } from "@/components/layout/page";
import { PurchaseSummary } from "@/components/purchases/purchase-summary";
import { Button } from "@/components/ui/button";
import { canChangeGroceries } from "@/lib/permissions/roles";
import { formatCalendarDate, todayIn } from "@/lib/utilities/calendar";
import { idSchema } from "@/lib/validation/households";
import { requireUser } from "@/services/auth/session";
import { requireHousehold } from "@/services/households/household-service";
import { canDeletePurchase, findPurchase } from "@/services/purchases/purchase-service";

export const metadata: Metadata = { title: "Purchase" };

export default async function PurchasePage({ params }: PageProps<"/expenses/[purchaseId]">) {
  const purchaseId = idSchema.safeParse((await params).purchaseId);
  if (!purchaseId.success) notFound();
  const [user, household] = await Promise.all([requireUser(), requireHousehold()]);
  // The database hides purchases from people who can't see money.
  const purchase = await findPurchase(household.id, purchaseId.data);
  if (!purchase) notFound();

  const day = formatCalendarDate(purchase.purchasedOn, {
    locale: household.locale,
    today: todayIn(household.timezone),
  });
  const { receiptId, recordedBy } = purchase;
  const origin = { receipt: " from a receipt", shopping_list: " from a shopping list", manual: "" };
  return (
    <>
      <PageHeader
        title={purchase.storeName ?? "Purchase"}
        description={`Bought ${day}. Recorded${origin[purchase.source]}${recordedBy ? ` by ${recordedBy.name}` : ""}.`}
        action={
          canChangeGroceries(household.role) && (
            <Button asChild>
              <Link href={`/expenses/${purchase.id}/edit`}>Edit</Link>
            </Button>
          )
        }
      />
      <Shelf
        title="Purchase"
        action={
          receiptId && (
            <Button asChild variant="link" size="inline">
              <Link href={`/inventory/receipts/${receiptId}`}>See the receipt</Link>
            </Button>
          )
        }
      >
        <PurchaseSummary purchase={purchase} locale={household.locale} />
      </Shelf>
      {canChangeGroceries(household.role) &&
        canDeletePurchase(purchase, { userId: user.id, role: household.role }) && (
          <Shelf title="Delete" description="The groceries stay.">
            <DeletePurchase purchaseId={purchase.id} hasReceipt={receiptId !== null} />
          </Shelf>
        )}
    </>
  );
}
