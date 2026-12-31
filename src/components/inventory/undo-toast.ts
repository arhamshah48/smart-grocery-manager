import { toast } from "sonner";
import { undoAction } from "@/app/(dashboard)/inventory/actions";

/** Says what happened, with a way back. Used instead of asking "Are you sure?" every time. */
export function toastWithUndo(message: string, movementId: string) {
  const requestId = crypto.randomUUID();
  toast.success(message, {
    duration: 8000,
    action: {
      label: "Undo",
      onClick: async () => {
        try {
          const result = await undoAction({ id: movementId, requestId });
          if (result.ok) toast.success("Undone");
          else toast.error(result.message);
        } catch {
          toast.error("We can't reach the server, so nothing was undone.");
        }
      },
    },
  });
}
