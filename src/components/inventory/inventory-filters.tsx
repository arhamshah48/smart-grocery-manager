"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { inventoryPath } from "@/lib/utilities/inventory-path";
import type { InventoryFilters as Filters } from "@/lib/validation/inventory";

interface InventoryFiltersProps {
  filters: Filters;
  categories: { id: string; name: string }[];
  places: { id: string; name: string }[];
}

const TYPING_PAUSE_MS = 250;

/**
 * The filters live in the address, so a filtered list can be bookmarked, shared or gone back to.
 */
export function InventoryFilters({ filters, categories, places }: InventoryFiltersProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  // Shows a choice at once, instead of when the list for it arrives.
  const [shown, setShown] = useOptimistic(filters);
  const [text, setText] = useState(filters.q);
  const typing = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const goBack = () => setText(new URLSearchParams(window.location.search).get("q") ?? "");
    window.addEventListener("popstate", goBack);
    return () => {
      window.removeEventListener("popstate", goBack);
      clearTimeout(typing.current);
    };
  }, []);

  const apply = (change: Partial<Filters>) => {
    clearTimeout(typing.current);
    const next: Filters = { ...shown, q: text.trim(), page: 1, ...change };
    startTransition(() => {
      setShown(next);
      router.replace(inventoryPath(next), { scroll: false });
    });
  };

  const search = (value: string) => {
    setText(value);
    clearTimeout(typing.current);
    typing.current = setTimeout(() => apply({ q: value.trim() }), TYPING_PAUSE_MS);
  };

  const isFiltered = Boolean(text || shown.category || shown.place || shown.show !== "all");
  const isByProduct = shown.show === "low" || shown.show === "out";

  return (
    <search className="mb-6">
      <form
        action="/inventory"
        aria-busy={isPending}
        onSubmit={(event) => {
          event.preventDefault();
          apply({});
        }}
        className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:flex"
      >
        <div className="relative col-span-full xl:flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            name="q"
            aria-label="Search groceries"
            placeholder="Search"
            value={text}
            onChange={(event) => search(event.target.value)}
            maxLength={80}
            className="pl-9"
          />
        </div>
        <Select
          name="show"
          aria-label="Show"
          value={shown.show}
          onChange={(event) => apply({ show: event.target.value as Filters["show"] })}
          className="xl:w-40"
        >
          <option value="all">In stock</option>
          <option value="soon">Use soon</option>
          <option value="past">Past its date</option>
          <option value="low">Running low</option>
          <option value="out">None left</option>
        </Select>
        <Select
          name="place"
          aria-label="Place"
          value={shown.place ?? ""}
          disabled={isByProduct}
          onChange={(event) => apply({ place: event.target.value || undefined })}
          className="xl:w-40"
        >
          <option value="">Every place</option>
          {places.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Select>
        <Select
          name="category"
          aria-label="Category"
          value={shown.category ?? ""}
          onChange={(event) => apply({ category: event.target.value || undefined })}
          className="xl:w-44"
        >
          <option value="">Every category</option>
          {categories.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Select>
        <Select
          name="sort"
          aria-label="Sort by"
          value={shown.sort}
          disabled={isByProduct}
          onChange={(event) => apply({ sort: event.target.value as Filters["sort"] })}
          className="xl:w-40"
        >
          <option value="date">Soonest date</option>
          <option value="name">Name</option>
          <option value="recent">Newest first</option>
        </Select>
        {isFiltered && (
          <Button
            variant="ghost"
            className="justify-self-start"
            onClick={() => {
              setText("");
              apply({ q: "", show: "all", place: undefined, category: undefined });
            }}
          >
            Clear
          </Button>
        )}
      </form>
    </search>
  );
}
