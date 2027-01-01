"use client";

import { useState } from "react";
import { deleteAccountAction } from "@/app/(dashboard)/settings/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

/** `households` are the ones nobody else is in, which go too. */
export function DeleteAccount({ households }: { households: string[] }) {
  const [password, setPassword] = useState("");
  return (
    <ConfirmDialog
      trigger={<Button variant="destructive">Delete account</Button>}
      title="Delete your account?"
      description={
        <>
          {households.length > 0 && (
            <>Nobody else is in {households.join(", ")}, so everything there is deleted too. </>
          )}
          What you added to other households stays, without your name. This can&apos;t be undone.
        </>
      }
      confirmLabel="Delete account"
      isConfirmDisabled={password === ""}
      onConfirm={() => deleteAccountAction({ password })}
    >
      <Field label="Your password">
        {(control) => (
          <Input
            {...control}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        )}
      </Field>
    </ConfirmDialog>
  );
}
