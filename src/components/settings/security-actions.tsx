"use client";

import { useState, useTransition } from "react";
import { requestPasswordResetAction, signOutAction } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";

export function SecurityActions({ email }: { email: string }) {
  const [message, setMessage] = useState<string>();
  const [isSending, startSending] = useTransition();
  const [isSigningOut, startSigningOut] = useTransition();

  const sendResetLink = () =>
    startSending(async () => {
      const result = await requestPasswordResetAction({ email });
      setMessage(result.ok ? `We sent a link to ${email}.` : result.message);
    });

  const signOutEverywhere = () =>
    startSigningOut(async () => {
      const result = await signOutAction("global");
      if (result && !result.ok) setMessage(result.message);
    });

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={sendResetLink} isPending={isSending}>
          Email me a link to change my password
        </Button>
        <Button variant="secondary" onClick={signOutEverywhere} isPending={isSigningOut}>
          Sign out on every device
        </Button>
      </div>
      <p role="status" className="text-sm empty:hidden">
        {message}
      </p>
    </div>
  );
}
