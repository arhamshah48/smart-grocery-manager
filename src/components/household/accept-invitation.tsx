"use client";

import { useState, useTransition } from "react";
import { acceptInvitationAction } from "@/app/(dashboard)/household/actions";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import { attempt } from "@/lib/attempt";

export function AcceptInvitation({ token, householdName }: { token: string; householdName: string }) {
  const [error, setError] = useState<string>();
  const [isPending, startTransition] = useTransition();

  const accept = () =>
    startTransition(async () => {
      setError(undefined);
      const result = await attempt(() => acceptInvitationAction(token));
      if (result && !result.ok) setError(result.message);
    });

  return (
    <div className="grid gap-4">
      <FormError>{error}</FormError>
      <Button onClick={accept} isPending={isPending} className="justify-self-start">
        Join {householdName}
      </Button>
    </div>
  );
}
