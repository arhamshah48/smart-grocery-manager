"use client";

import { deleteRecipeAction } from "@/app/(dashboard)/kitchen-assistant/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function DeleteRecipe({ recipeId, title }: { recipeId: string; title: string }) {
  return (
    <ConfirmDialog
      trigger={<Button variant="secondary">Delete recipe</Button>}
      title={`Delete ${title}?`}
      description="It is deleted for everyone in the household. This can't be undone."
      confirmLabel="Delete recipe"
      onConfirm={() => deleteRecipeAction(recipeId)}
    />
  );
}
