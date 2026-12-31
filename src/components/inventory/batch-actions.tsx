"use client";

import { Ellipsis } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { removeBatchAction } from "@/app/(dashboard)/inventory/actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useRequestId } from "@/hooks/use-request-id";
import type { InventoryItem } from "@/services/inventory/inventory-service";
import { CorrectDialog, DiscardDialog, EditDialog, MoveDialog, UseDialog } from "./batch-dialogs";
import { useInventory } from "./inventory-context";
import { toastWithUndo } from "./undo-toast";

const DIALOGS = {
  use: UseDialog,
  discard: DiscardDialog,
  move: MoveDialog,
  correct: CorrectDialog,
  edit: EditDialog,
} as const;

/** Everything a person can do with one batch. */
export function BatchActions({ item }: { item: InventoryItem }) {
  const { canChange, places } = useInventory();
  const [open, setOpen] = useState<keyof typeof DIALOGS>();
  const [isRemoving, startRemoving] = useTransition();
  const menuButton = useRef<HTMLButtonElement>(null);
  const request = useRequestId();
  if (!canChange) return null;

  const remove = () =>
    startRemoving(async () => {
      try {
        const result = await removeBatchAction({ id: item.id, requestId: request.idFor("remove") });
        if (result.ok) toastWithUndo(`Removed ${item.productName}`, result.data.movementId);
        else toast.error(result.message);
      } catch {
        toast.error("We can't reach the server, so nothing was removed.");
      }
    });

  const OpenDialog = open && DIALOGS[open];
  const which = `${item.productName}, ${item.locationName}`;
  return (
    <>
      <Button
        variant="secondary"
        className="hidden sm:inline-flex"
        aria-label={`Use ${which}`}
        onClick={() => setOpen("use")}
      >
        Use
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            ref={menuButton}
            variant="ghost"
            size="icon"
            aria-label={`Actions for ${which}`}
            isPending={isRemoving}
          >
            {!isRemoving && <Ellipsis aria-hidden />}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setOpen("use")}>Use</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setOpen("discard")}>Throw out</DropdownMenuItem>
          {places.some(({ id }) => id !== item.locationId) && (
            <DropdownMenuItem onSelect={() => setOpen("move")}>Move</DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setOpen("correct")}>Correct the amount</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setOpen("edit")}>Edit details</DropdownMenuItem>
          <DropdownMenuItem onSelect={remove}>Remove, added by mistake</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={Boolean(open)} onOpenChange={(isOpen) => !isOpen && setOpen(undefined)}>
        {OpenDialog && (
          <OpenDialog
            item={item}
            onDone={() => setOpen(undefined)}
            onCloseAutoFocus={(event) => {
              // The menu item that opened this is gone, so go back to the button that is still there.
              event.preventDefault();
              menuButton.current?.focus();
            }}
          />
        )}
      </Dialog>
    </>
  );
}
