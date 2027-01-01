"use client";

import { useState } from "react";
import { requestPasswordResetAction, signOutAction } from "@/app/(auth)/actions";
import { useCaptcha } from "@/components/auth/use-captcha";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import { useRunAction } from "@/hooks/use-run-action";

export function SecurityActions({ email }: { email: string }) {
  const [isSent, setIsSent] = useState(false);
  const { captcha, token } = useCaptcha();
  const reset = useRunAction();
  const signOut = useRunAction();

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          isPending={reset.isPending}
          onClick={() =>
            reset.run(
              async () => requestPasswordResetAction({ email }, await token()),
              () => setIsSent(true),
            )
          }
        >
          Email me a link to change my password
        </Button>
        <Button
          variant="secondary"
          isPending={signOut.isPending}
          onClick={() => signOut.run(() => signOutAction("global"))}
        >
          Sign out on every device
        </Button>
      </div>
      {captcha}
      <FormError>{reset.error ?? signOut.error}</FormError>
      <p role="status" className="text-sm empty:hidden">
        {isSent && !reset.error && `We sent a link to ${email}.`}
      </p>
    </div>
  );
}
