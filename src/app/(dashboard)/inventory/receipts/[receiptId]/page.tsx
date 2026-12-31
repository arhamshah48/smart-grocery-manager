import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { InventoryProvider } from "@/components/inventory/inventory-context";
import { inventorySettings } from "@/components/inventory/inventory-settings";
import { PageHeader, Shelf } from "@/components/layout/page";
import { DeleteReceipt } from "@/components/receipts/delete-receipt";
import { FailedReceipt } from "@/components/receipts/failed-receipt";
import { PurchaseSummary } from "@/components/purchases/purchase-summary";
import { ReadReceipt } from "@/components/receipts/read-receipt";
import { ReceiptPicture } from "@/components/receipts/receipt-picture";
import { ReviewReceipt } from "@/components/receipts/review-receipt";
import { Button } from "@/components/ui/button";
import { canChangeGroceries, canManageHousehold } from "@/lib/permissions/roles";
import { formatCalendarDate, todayIn } from "@/lib/utilities/calendar";
import { idSchema } from "@/lib/validation/households";
import { requireUser } from "@/services/auth/session";
import { type Household, requireHousehold } from "@/services/households/household-service";
import { listCategories, listPlaces } from "@/services/inventory/grocery-settings-service";
import { listAddedAlready, listKnownProducts } from "@/services/inventory/inventory-service";
import { findPurchase, hasPurchaseLike, listStoreNames } from "@/services/purchases/purchase-service";
import { prepareReview } from "@/services/receipts/prepare-review";
import { findReceipt, type Receipt } from "@/services/receipts/receipt-service";
import { listWanted } from "@/services/shopping/shopping-service";

export const metadata: Metadata = { title: "Receipt" };

// Reading happens in an action on this page, and can take longer than a request usually may.
export const maxDuration = 60;

export default async function ReceiptPage({ params }: PageProps<"/inventory/receipts/[receiptId]">) {
  const receiptId = idSchema.safeParse((await params).receiptId);
  if (!receiptId.success) notFound();
  const [user, household] = await Promise.all([requireUser(), requireHousehold()]);
  // The database hides receipts from people who can't see money. They get the same answer as for
  // one that doesn't exist.
  const receipt = await findReceipt(household.id, receiptId.data);
  if (!receipt) notFound();

  const canDelete =
    canChangeGroceries(household.role) &&
    (receipt.uploadedBy === user.id || canManageHousehold(household.role));
  return (
    <>
      <ReceiptBody receipt={receipt} household={household} />
      {canDelete && receipt.status !== "processing" && (
        <Shelf
          title="Delete"
          description={receipt.status === "completed" ? "The groceries stay." : "If you don't need it."}
          className="mt-8"
        >
          <DeleteReceipt receiptId={receipt.id} isSaved={receipt.status === "completed"} />
        </Shelf>
      )}
    </>
  );
}

async function ReceiptBody({ receipt, household }: { receipt: Receipt; household: Household }) {
  const picture = <ReceiptPicture receiptId={receipt.id} fileType={receipt.fileType} />;

  switch (receipt.status) {
    case "uploaded":
    case "processing":
      return (
        <>
          <PageHeader title="Receipt" />
          <Shelf title="Reading">
            <ReadReceipt receiptId={receipt.id} />
          </Shelf>
        </>
      );
    case "failed":
      return (
        <>
          <PageHeader title="Receipt" description="This one couldn't be read." />
          <Shelf title="What happened">
            <FailedReceipt
              // A new attempt starts from the beginning, even if it fails the same way.
              key={receipt.updatedAt}
              receiptId={receipt.id}
              reason={receipt.failureReason ?? "reader_failed"}
            />
          </Shelf>
          {receipt.failureReason !== "file_missing" && (
            <Shelf title="Receipt">
              <div className="max-w-xs">{picture}</div>
            </Shelf>
          )}
        </>
      );
    case "review_required":
      return <Review receipt={receipt} household={household} picture={picture} />;
    case "completed":
      return <Saved receipt={receipt} household={household} picture={picture} />;
  }
}

interface SectionProps {
  receipt: Receipt;
  household: Household;
  picture: React.ReactNode;
}

async function Review({ receipt, household, picture }: SectionProps) {
  const [categories, places, products, addedAlready, wanted, stores, isLikelyDuplicate] = await Promise.all([
    listCategories(household.id),
    listPlaces(household.id),
    listKnownProducts(household.id),
    listAddedAlready(household.id, { ignoreReceipts: true }),
    listWanted(household),
    listStoreNames(household.id),
    hasPurchaseLike(household.id, receipt),
  ]);
  const lines = await prepareReview(household.id, receipt, {
    products,
    addedAlready,
    otherCategoryId: categories.find(({ isRequired }) => isRequired)?.id ?? "",
  });
  return (
    <>
      <PageHeader
        title="Check the receipt"
        description="A computer read this, so some of it may be wrong. Nothing is saved until you say so."
      />
      {isLikelyDuplicate && (
        <p className="mb-7 max-w-prose rounded-control border border-border bg-canvas px-4 py-3 text-sm">
          A purchase with this date and total is already saved. If this is another photo of the same receipt,
          delete it at the bottom of the page.
        </p>
      )}
      <InventoryProvider {...inventorySettings(household, places)}>
        <ReviewReceipt
          receipt={receipt}
          lines={lines}
          picture={picture}
          products={products}
          categories={categories}
          stores={stores}
          addedAlready={addedAlready}
          wanted={wanted}
        />
      </InventoryProvider>
    </>
  );
}

async function Saved({ receipt, household, picture }: SectionProps) {
  const purchase = receipt.purchaseId && (await findPurchase(household.id, receipt.purchaseId));
  if (!purchase) notFound();
  const day = formatCalendarDate(purchase.purchasedOn, {
    locale: household.locale,
    today: todayIn(household.timezone),
  });
  return (
    <>
      <PageHeader
        title={purchase.storeName ?? "Receipt"}
        description={`Bought ${day}`}
        action={
          canChangeGroceries(household.role) && (
            <Button asChild>
              <Link href="/inventory/receipts">Add another receipt</Link>
            </Button>
          )
        }
      />
      <Shelf
        title="Purchase"
        action={
          <Button asChild variant="link" size="inline">
            <Link href={`/expenses/${purchase.id}`}>See it in expenses</Link>
          </Button>
        }
      >
        <PurchaseSummary purchase={purchase} locale={household.locale} />
      </Shelf>
      <Shelf title="Receipt">
        <div className="max-w-xs">{picture}</div>
      </Shelf>
    </>
  );
}
