import type { Route } from "next";
import type { InventoryFilters } from "@/lib/validation/inventory";

/** Leaves out whatever is at its usual setting, so addresses stay short. */
export function inventoryPath({ q, show, place, category, sort, page }: InventoryFilters): Route {
  const query = new URLSearchParams();
  if (q) query.set("q", q);
  if (show !== "all") query.set("show", show);
  if (place) query.set("place", place);
  if (category) query.set("category", category);
  if (sort !== "date") query.set("sort", sort);
  if (page > 1) query.set("page", String(page));
  return (query.size > 0 ? `/inventory?${query}` : "/inventory") as Route;
}
