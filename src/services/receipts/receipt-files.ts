import "server-only";
import { type ActionResult, failure, failureFrom, success } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

const BUCKET = "receipts";
const BATCH = 100;

export async function storeReceiptFile(
  path: string,
  { bytes, type }: { bytes: Buffer; type: string },
): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.storage.from(BUCKET).upload(path, bytes, { contentType: type });
  // An earlier try got as far as storing it before the connection dropped.
  if (error && !/already exists/i.test(error.message)) return failureFrom("receipts.store", error);
  return success();
}

/** Nothing if it isn't there, or isn't this person's to see. */
export async function loadReceiptFile(path: string): Promise<Blob | undefined> {
  const supabase = await createClient();
  const { data } = await supabase.storage.from(BUCKET).download(path);
  return data ?? undefined;
}

export async function deleteReceiptFile(path: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.storage.from(BUCKET).remove([path]);
  return error ? failureFrom("receipts.delete_file", error) : success();
}

/** Deleting a household removes its rows, but only the storage service can remove its files. */
export async function deleteAllReceiptFiles(householdId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const bucket = supabase.storage.from(BUCKET);
  for (;;) {
    const { data, error } = await bucket.list(householdId, { limit: BATCH });
    if (error) return failureFrom("receipts.list_files", error);
    if (data.length === 0) return success();
    const removed = await bucket.remove(data.map(({ name }) => `${householdId}/${name}`));
    if (removed.error) return failureFrom("receipts.delete_files", removed.error);
    // Nothing went, so asking again would go on for ever.
    if (removed.data.length === 0) return failure("files_remain");
  }
}
