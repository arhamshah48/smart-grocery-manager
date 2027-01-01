"use client";

import { Heart } from "lucide-react";
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { setFavouriteAction } from "@/app/(dashboard)/kitchen-assistant/actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utilities/cn";

interface FavouriteButtonProps {
  householdId: string;
  recipeId: string;
  isFavourite: boolean;
}

export function FavouriteButton({ householdId, recipeId, isFavourite }: FavouriteButtonProps) {
  const [shown, setShown] = useOptimistic(isFavourite);
  const [, startTransition] = useTransition();
  const toggle = () =>
    startTransition(async () => {
      setShown(!shown);
      const result = await setFavouriteAction(householdId, recipeId, !shown).catch(() => undefined);
      if (!result?.ok) toast.error(result?.message ?? "We can't reach the server. Try again.");
    });
  return (
    <Button variant="secondary" size="icon" aria-label="Favourite" aria-pressed={shown} onClick={toggle}>
      <Heart
        key={String(shown)}
        className={cn(shown && "animate-pop fill-current text-primary")}
        aria-hidden
      />
    </Button>
  );
}
