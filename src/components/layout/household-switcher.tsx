"use client";

import { Check, ChevronsUpDown, Plus } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { toast } from "sonner";
import { openHouseholdAction } from "@/app/(dashboard)/household/actions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { attempt } from "@/lib/attempt";
import { cn } from "@/lib/utilities/cn";

interface HouseholdSwitcherProps {
  current: { id: string; name: string };
  households: { id: string; name: string }[];
  className?: string;
}

export function HouseholdSwitcher({ current, households, className }: HouseholdSwitcherProps) {
  const [isPending, startTransition] = useTransition();

  const open = (id: string) =>
    startTransition(async () => {
      const result = await attempt(() => openHouseholdAction(id));
      if (!result.ok) toast.error(result.message);
    });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Household: ${current.name}. Switch household`}
        className={cn(
          "flex min-h-11 min-w-0 items-center gap-2 rounded-control px-2.5 text-left font-semibold transition duration-200 hover:bg-foreground/5 active:scale-[0.98] lg:min-h-9",
          isPending && "opacity-60",
          className,
        )}
      >
        <span className="truncate">{current.name}</span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>Your households</DropdownMenuLabel>
        {households.map(({ id, name }) => (
          <DropdownMenuItem key={id} onSelect={() => id !== current.id && open(id)}>
            <span className="truncate">{name}</span>
            {id === current.id && (
              <>
                <Check className="ml-auto" aria-hidden />
                <span className="sr-only">(open now)</span>
              </>
            )}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/households/new">
            <Plus aria-hidden />
            Create a household
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
