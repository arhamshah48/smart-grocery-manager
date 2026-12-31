import type { PurchaseDetails } from "@/lib/validation/purchases";

/** The answers for each line, as `private.put_away` takes them. */
export function reviewedLines(lines: PurchaseDetails["lines"]) {
  return lines.map((line) => ({
    action: line.action,
    item_id: line.itemId ?? null,
    ...(line.action !== "ignore" && {
      name: line.name,
      line_total: line.lineTotal ?? null,
      category_id: line.categoryId ?? null,
    }),
    ...(line.action === "add" && {
      quantity: line.quantity,
      unit: line.unit,
      location_id: line.locationId,
      date_type: line.dateType,
      use_by_date: line.useByDate ?? null,
    }),
  }));
}
