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
import { type ItemToAdd, useAddToList } from "@/hooks/use-add-to-list";

type Lists = { id: string; name: string }[];

export function AddToListButton({ name, lists }: { name: string; lists: Lists }) {
  return (
    <AddAllToListButton items={[{ name }]} lists={lists} label="Add to list" name={`Add ${name} to list`} />
  );
}

interface AddAllToListButtonProps {
  items: ItemToAdd[];
  lists: Lists;
  label: string;
  /** What a screen reader says, when the label alone isn't clear. */
  name?: string;
  variant?: "primary" | "secondary";
}

/** Asks which list only when there is more than one. */
export function AddAllToListButton({
  items,
  lists,
  label: text,
  name,
  variant = "secondary",
}: AddAllToListButtonProps) {
  const { add, isPending, error } = useAddToList();
  useEffect(() => {
    if (error) toast.error(error);
  }, [error]);

  const label = (
    <>
      {!isPending && <Plus aria-hidden />}
      {text}
    </>
  );
  const [first, ...others] = lists;
  if (!first) return null;
  if (others.length === 0) {
    return (
      <Button variant={variant} aria-label={name} isPending={isPending} onClick={() => add(first, items)}>
        {label}
      </Button>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant={variant} aria-label={name} isPending={isPending}>
          {label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Which list?</DropdownMenuLabel>
        {lists.map((list) => (
          <DropdownMenuItem key={list.id} onSelect={() => add(list, items)}>
            <span className="truncate">{list.name}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
