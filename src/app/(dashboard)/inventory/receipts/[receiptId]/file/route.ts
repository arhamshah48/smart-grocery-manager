import { idSchema } from "@/lib/validation/households";
import { getCurrentUser } from "@/services/auth/session";
import { requireHousehold } from "@/services/households/household-service";
import { loadReceiptFile } from "@/services/receipts/receipt-files";
import { findReceipt } from "@/services/receipts/receipt-service";

const NOT_FOUND = () => new Response("Not found", { status: 404 });

/**
 * Sends a receipt through the app, as the person who is signed in. Unlike a link from the storage
 * service, this address is no use to anyone else, so it can't leak.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/inventory/receipts/[receiptId]/file">,
) {
  if (!(await getCurrentUser())) return NOT_FOUND();
  const id = idSchema.safeParse((await params).receiptId);
  if (!id.success) return NOT_FOUND();
  const { id: householdId } = await requireHousehold();
  const receipt = await findReceipt(householdId, id.data);
  const file = receipt && (await loadReceiptFile(receipt.filePath));
  if (!file) return NOT_FOUND();

  return new Response(file, {
    headers: {
      "Content-Type": receipt.fileType,
      // A PDF can hold scripts, so it is saved rather than opened as part of this site.
      "Content-Disposition":
        receipt.fileType === "application/pdf" ? 'attachment; filename="receipt.pdf"' : "inline",
      "Cache-Control": "private, no-store",
    },
  });
}
