"use client";

import { useState } from "react";
import { toast } from "sonner";
import { RowList } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useActionForm } from "@/hooks/use-action-form";
import type { ActionResult } from "@/lib/errors";
import { listNameSchema } from "@/lib/validation/inventory";

type Named = { name: string };

interface EditableListProps {
  entries: { id: string; name: string; isRequired?: boolean }[];
  /** What the entries are called: "category", "place" or "list". */
  noun: string;
  removeDescription: string;
  add: (values: Named) => Promise<ActionResult>;
  rename: (id: string, values: Named) => Promise<ActionResult>;
  remove: (id: string) => Promise<ActionResult>;
}

/** Categories, places and shopping lists: names that can be added, changed and removed. */
export function EditableList({ entries, noun, removeDescription, add, rename, remove }: EditableListProps) {
  return (
    <div className="grid gap-5">
      {entries.length > 0 && (
        <RowList>
          {entries.map(({ id, name, isRequired }) => (
            <li key={id} className="flex items-center gap-1 py-1 pr-1.5 pl-4">
              <span className="min-w-0 flex-1 py-1 break-words">{name}</span>
              <RenameDialog key={name} name={name} noun={noun} rename={(values) => rename(id, values)} />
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
                  onConfirm={() => remove(id)}
                  onDone={() => toast.success(`${name} was removed`)}
                />
              )}
            </li>
          ))}
        </RowList>
      )}
      <AddEntry noun={noun} add={add} />
    </div>
  );
}

function AddEntry({ noun, add }: Pick<EditableListProps, "noun" | "add">) {
  const { form, register, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: listNameSchema,
    defaultValues: { name: "" },
    action: add,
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

interface RenameProps extends Named {
  noun: string;
  rename: (values: Named) => Promise<ActionResult>;
}

function RenameDialog({ name, noun, rename }: RenameProps) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" aria-label={`Rename ${name}`}>
          Rename
        </Button>
      </DialogTrigger>
      <DialogContent title={`Rename ${name}`} description={`Everything in this ${noun} stays in it.`}>
        <RenameForm name={name} rename={rename} onDone={() => setIsOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function RenameForm({ name, rename, onDone }: Omit<RenameProps, "noun"> & { onDone: () => void }) {
  const { register, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: listNameSchema,
    defaultValues: { name },
    action: rename,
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
