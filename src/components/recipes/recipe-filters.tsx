"use client";

import { Heart, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { Input, Select } from "@/components/ui/input";
import { MEAL_TYPES } from "@/constants/ingredients";
import { RECIPE_GROUPS, type RecipeGroup } from "@/lib/recipes/match";
import { cn } from "@/lib/utilities/cn";
import { recipesPath } from "@/lib/utilities/recipes-path";
import { MINUTES, type RecipeFilters as Filters } from "@/lib/validation/recipes";

type Shown = Filters & { show: RecipeGroup };
const TYPING_PAUSE_MS = 250;

/** Which recipes to show. Like the inventory's filters, they live in the address. */
export function RecipeFilters({ filters, counts }: { filters: Shown; counts: Record<RecipeGroup, number> }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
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

  const apply = (change: Partial<Shown>) => {
    clearTimeout(typing.current);
    const next: Shown = { ...shown, q: text.trim(), ...change };
    startTransition(() => {
      setShown(next);
      router.replace(recipesPath(next), { scroll: false });
    });
  };
  const search = (value: string) => {
    setText(value);
    clearTimeout(typing.current);
    typing.current = setTimeout(() => apply({ q: value.trim() }), TYPING_PAUSE_MS);
  };

  return (
    <search className="mb-6 grid gap-3" aria-busy={isPending}>
      <div role="group" aria-label="Which recipes" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(Object.entries(RECIPE_GROUPS) as [RecipeGroup, string][]).map(([group, label]) => (
          <button
            key={group}
            type="button"
            aria-pressed={shown.show === group}
            onClick={() => apply({ show: group })}
            className={cn(
              "flex min-h-11 items-center justify-between gap-2 rounded-control border px-3.5 text-sm transition duration-200 active:scale-[0.98]",
              shown.show === group
                ? "border-primary bg-accent font-medium text-accent-foreground"
                : "border-border bg-card hover:border-foreground/25",
            )}
          >
            {label}
            <span className="figures">{counts[group]}</span>
          </button>
        ))}
      </div>
      <form
        action="/kitchen-assistant"
        onSubmit={(event) => {
          event.preventDefault();
          apply({});
        }}
        className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_9rem_9rem_auto]"
      >
        <div className="relative col-span-full sm:col-span-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            name="q"
            aria-label="Search recipes"
            placeholder="Search by name or ingredient"
            value={text}
            onChange={(event) => search(event.target.value)}
            maxLength={80}
            className="pl-9"
          />
        </div>
        <Select
          name="meal"
          aria-label="Meal"
          value={shown.meal ?? ""}
          onChange={(event) => apply({ meal: (event.target.value || undefined) as Filters["meal"] })}
        >
          <option value="">Any meal</option>
          {Object.entries(MEAL_TYPES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <Select
          name="minutes"
          aria-label="Time"
          value={shown.minutes ?? ""}
          onChange={(event) => apply({ minutes: Number(event.target.value) || undefined })}
        >
          <option value="">Any time</option>
          {MINUTES.map((minutes) => (
            <option key={minutes} value={minutes}>
              Up to {minutes} min
            </option>
          ))}
        </Select>
        <button
          type="button"
          aria-pressed={shown.favourites === true}
          onClick={() => apply({ favourites: shown.favourites ? undefined : true })}
          className={cn(
            "col-span-full flex h-11 items-center justify-center gap-2 rounded-control border px-3.5 text-sm transition duration-200 active:scale-[0.98] sm:col-span-1 lg:h-9",
            shown.favourites
              ? "border-primary bg-accent font-medium text-accent-foreground"
              : "border-border bg-card hover:border-foreground/25",
          )}
        >
          <Heart className={cn("size-4", shown.favourites && "fill-current")} aria-hidden />
          Favourites
        </button>
      </form>
    </search>
  );
}
