"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  addListEntryAction,
  removeListEntryAction,
  renameListEntryAction,
} from "@/app/(dashboard)/settings/groceries/actions";
import { RowList } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useActionForm } from "@/hooks/use-action-form";
import { listNameSchema } from "@/lib/validation/inventory";
import type { GroceryList, ListEntry } from "@/services/inventory/grocery-settings-service";

interface EditableListProps {
  list: GroceryList;
  householdId: string;
  entries: ListEntry[];
  /** What the entries are called: "category" or "place". */
  noun: string;
  removeDescription: string;
}

/** Categories and places: the same list with different words. */
export function EditableList({ list, householdId, entries, noun, removeDescription }: EditableListProps) {
  return (
    <div className="grid gap-5">
      <RowList>
        {entries.map(({ id, name, isRequired }) => (
          <li key={id} className="flex items-center gap-1 py-1 pr-1.5 pl-4">
            <span className="min-w-0 flex-1 py-1 break-words">{name}</span>
            <RenameDialog key={name} list={list} id={id} name={name} noun={noun} />
            {!isRequired && (
              <ConfirmDialog
                trigger={
                  <Button variant="ghost" aria-label={`Remove ${name}`}>
                    Remove
                  </Button>
                }
                title={`Remove ${name}?`}
                description={removeDescription}
                confirmLabel="Remove"
                onConfirm={() => removeListEntryAction({ list, id })}
                onDone={() => toast.success(`${name} was removed`)}
              />
            )}
          </li>
        ))}
      </RowList>
      <AddEntry list={list} householdId={householdId} noun={noun} />
    </div>
  );
}

function AddEntry({ list, householdId, noun }: Pick<EditableListProps, "list" | "householdId" | "noun">) {
  const { form, register, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: listNameSchema,
    defaultValues: { name: "" },
    action: (values) => addListEntryAction({ list, id: householdId }, values),
    onSuccess: (_, { name }) => {
      form.reset();
      toast.success(`${name} was added`);
    },
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-md gap-3">
      <FormError>{failure?.message}</FormError>
      <div className="flex items-end gap-2">
        <Field label={`New ${noun}`} error={fieldError("name")} className="flex-1">
          {(control) => <Input {...control} autoComplete="off" {...register("name")} />}
        </Field>
        <Button type="submit" variant="secondary" isPending={isPending} className="mt-6.5 self-start">
          Add {noun}
        </Button>
      </div>
    </form>
  );
}

function RenameDialog({
  list,
  id,
  name,
  noun,
}: Pick<EditableListProps, "list" | "noun"> & { id: string; name: string }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" aria-label={`Rename ${name}`}>
          Rename
        </Button>
      </DialogTrigger>
      <DialogContent title={`Rename ${name}`} description={`Everything in this ${noun} stays in it.`}>
        <RenameForm list={list} id={id} name={name} onDone={() => setIsOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function RenameForm({
  list,
  id,
  name,
  onDone,
}: {
  list: GroceryList;
  id: string;
  name: string;
  onDone: () => void;
}) {
  const { register, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: listNameSchema,
    defaultValues: { name },
    action: (values) => renameListEntryAction({ list, id }, values),
    onSuccess: (_, values) => {
      toast.success(`${name} is now ${values.name}`);
      onDone();
    },
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      <FormError>{failure?.message}</FormError>
      <Field label="Name" error={fieldError("name")}>
        {(control) => <Input {...control} autoComplete="off" {...register("name")} />}
      </Field>
      <Button type="submit" isPending={isPending}>
        Save name
      </Button>
    </form>
  );
}
