import "server-only";
import { type ActionResult, failureFrom, success } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { multiplyQuantity } from "@/constants/units";
import type {
  Amount,
  BatchDetails,
  DiscardReason,
  NewGroceries,
  ProductDetails,
} from "@/lib/validation/inventory";

/** The change that was made, which is what undoing it takes. */
type Changed = ActionResult<{ movementId: string }>;

/** `requestId` stays the same when a request is repeated, so the change is only made once. */
interface BatchRequest {
  id: string;
  requestId: string;
}

function changed(where: string, { data, error }: { data: string | null; error: unknown }): Changed {
  return error || !data ? failureFrom(where, error) : success({ movementId: data });
}

function detailsArguments({ dateType, useByDate, purchasedOn, brand, price, notes }: BatchDetails) {
  return {
    p_date_type: useByDate ? dateType : ("none" as const),
    p_use_by_date: useByDate,
    p_purchased_on: purchasedOn,
    p_brand: brand,
    p_price: price,
    p_notes: notes,
  };
}

/** Here the request's `id` is the household. A barcode is remembered, so next time it fills in the form. */
export async function addGroceries(
  { id: householdId, requestId }: BatchRequest,
  { packs = 1, ...groceries }: NewGroceries,
): Promise<Changed> {
  const supabase = await createClient();
  return changed(
    "inventory.add",
    await supabase.rpc("add_inventory_batch", {
      p_household_id: householdId,
      p_request_id: requestId,
      p_product_name: groceries.productName,
      p_category_id: groceries.categoryId,
      p_location_id: groceries.locationId,
      p_quantity: multiplyQuantity(groceries.quantity, packs),
      p_unit: groceries.unit,
      ...detailsArguments(groceries),
      p_barcode: groceries.barcode,
      p_barcode_source: groceries.barcodeSource,
      p_pack_quantity: groceries.quantity,
    }),
  );
}

export async function consumeBatch(
  { id, requestId }: BatchRequest,
  { quantity, unit }: Amount,
): Promise<Changed> {
  const supabase = await createClient();
  return changed(
    "inventory.use",
    await supabase.rpc("consume_inventory_batch", {
      p_batch_id: id,
      p_request_id: requestId,
      p_quantity: quantity,
      p_unit: unit,
    }),
  );
}

export async function discardBatch(
  { id, requestId }: BatchRequest,
  { quantity, unit, reason }: Amount & { reason: DiscardReason },
): Promise<Changed> {
  const supabase = await createClient();
  return changed(
    "inventory.discard",
    await supabase.rpc("discard_inventory_batch", {
      p_batch_id: id,
      p_request_id: requestId,
      p_quantity: quantity,
      p_unit: unit,
      p_reason: reason,
    }),
  );
}

export async function correctBatch(
  { id, requestId }: BatchRequest,
  { quantity, unit }: Amount,
): Promise<Changed> {
  const supabase = await createClient();
  return changed(
    "inventory.correct",
    await supabase.rpc("adjust_inventory_batch", {
      p_batch_id: id,
      p_request_id: requestId,
      p_quantity: quantity,
      p_unit: unit,
    }),
  );
}

export async function moveBatch(
  { id, requestId }: BatchRequest,
  { quantity, unit, locationId }: Amount & { locationId: string },
): Promise<Changed> {
  const supabase = await createClient();
  return changed(
    "inventory.move",
    await supabase.rpc("transfer_inventory_batch", {
      p_batch_id: id,
      p_request_id: requestId,
      p_location_id: locationId,
      p_quantity: quantity,
      p_unit: unit,
    }),
  );
}

export async function removeBatch({ id, requestId }: BatchRequest): Promise<Changed> {
  const supabase = await createClient();
  return changed(
    "inventory.remove",
    await supabase.rpc("remove_inventory_batch", { p_batch_id: id, p_request_id: requestId }),
  );
}

export async function undoMovement({ id, requestId }: BatchRequest): Promise<Changed> {
  const supabase = await createClient();
  return changed(
    "inventory.undo",
    await supabase.rpc("undo_inventory_movement", { p_movement_id: id, p_request_id: requestId }),
  );
}

export async function updateBatch(id: string, details: BatchDetails): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_inventory_batch", {
    p_batch_id: id,
    ...detailsArguments(details),
  });
  return error ? failureFrom("inventory.edit", error) : success();
}

export async function updateProduct(id: string, product: ProductDetails): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_product", {
    p_product_id: id,
    p_name: product.name,
    p_category_id: product.categoryId,
    p_default_unit: product.defaultUnit,
    p_low_stock_quantity: product.lowStockQuantity,
  });
  return error ? failureFrom("products.update", error) : success();
}

export async function removeProduct(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_product", { p_product_id: id });
  return error ? failureFrom("products.remove", error) : success();
}
