"use client";

import { Plus } from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAddToList } from "@/hooks/use-add-to-list";

/** Asks which list only when there is more than one. */
export function AddToListButton({ name, lists }: { name: string; lists: { id: string; name: string }[] }) {
  const { add, isPending, error } = useAddToList();
  useEffect(() => {
    if (error) toast.error(error);
  }, [error]);

  const label = (
    <>
      {!isPending && <Plus aria-hidden />}
      Add to list
    </>
  );
  const [first, ...others] = lists;
  if (!first) return null;
  if (others.length === 0) {
    return (
      <Button
        variant="secondary"
        aria-label={`Add ${name} to list`}
        isPending={isPending}
        onClick={() => add(first, [{ name }])}
      >
        {label}
      </Button>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" aria-label={`Add ${name} to list`} isPending={isPending}>
          {label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Which list?</DropdownMenuLabel>
        {lists.map((list) => (
          <DropdownMenuItem key={list.id} onSelect={() => add(list, [{ name }])}>
            <span className="truncate">{list.name}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
