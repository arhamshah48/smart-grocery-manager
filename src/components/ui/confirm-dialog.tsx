"use client";

import { AlertDialog } from "radix-ui";
import { useState, useTransition, type ReactNode } from "react";
import { attempt } from "@/lib/attempt";
import type { ActionResult } from "@/lib/errors";
import { Button } from "./button";
import { FormError } from "./field";

interface ConfirmDialogProps {
  trigger: ReactNode;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  /** Returns nothing when it ends by going to another page. */
  onConfirm: () => Promise<ActionResult | void>;
  onDone?: () => void;
  isConfirmDisabled?: boolean;
  children?: ReactNode;
}

/** For actions that can't be undone. It stays open and explains if the action fails. */
export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel,
  onConfirm,
  onDone,
  isConfirmDisabled,
  children,
}: ConfirmDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [isPending, startTransition] = useTransition();

  const confirm = () =>
    startTransition(async () => {
      setError(undefined);
      const result = await attempt(onConfirm);
      if (result && !result.ok) {
        setError(Object.values(result.fieldErrors ?? {})[0] ?? result.message);
        return;
      }
      setIsOpen(false);
      onDone?.();
    });

  return (
    <AlertDialog.Root
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        setError(undefined);
      }}
    >
      <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 animate-fade bg-overlay data-[state=closed]:animate-unfade" />
        <AlertDialog.Content className="fixed inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-50 grid animate-rise gap-4 rounded-panel glass-thick p-5 data-[state=closed]:animate-sink sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[min(26rem,calc(100vw-2rem))] sm:-translate-1/2 sm:animate-pop sm:p-6 sm:data-[state=closed]:animate-unpop">
          <div className="grid gap-1.5">
            <AlertDialog.Title className="text-lg">{title}</AlertDialog.Title>
            <AlertDialog.Description className="text-sm text-muted-foreground">
              {description}
            </AlertDialog.Description>
          </div>
          {children}
          <FormError>{error}</FormError>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialog.Cancel asChild>
              <Button variant="secondary">Cancel</Button>
            </AlertDialog.Cancel>
            <Button
              variant="destructive"
              onClick={confirm}
              isPending={isPending}
              disabled={isConfirmDisabled}
            >
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
