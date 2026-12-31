"use client";

import { useState } from "react";
import { deleteHouseholdAction } from "@/app/(dashboard)/household/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export function DeleteHousehold({ householdId, name }: { householdId: string; name: string }) {
  const [typed, setTyped] = useState("");
  return (
    <ConfirmDialog
      trigger={<Button variant="destructive">Delete household</Button>}
      title={`Delete ${name}?`}
      description="Everything in it is deleted for everyone. This can't be undone."
      confirmLabel="Delete household"
      isConfirmDisabled={typed.trim() !== name}
      onConfirm={() => deleteHouseholdAction(householdId)}
    >
      <Field label={`Type "${name}" to confirm`}>
        {(control) => (
          <Input
            {...control}
            autoComplete="off"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
        )}
      </Field>
    </ConfirmDialog>
  );
}
