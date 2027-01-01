"use client";

import { useState, useTransition, type ReactNode } from "react";
import { FormError } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { attempt } from "@/lib/attempt";
import type { ActionResult } from "@/lib/errors";

interface CheckEmailProps {
  title: string;
  children: ReactNode;
  resend: () => Promise<ActionResult>;
}

export function CheckEmail({ title, children, resend }: CheckEmailProps) {
  const [status, setStatus] = useState<{ sent: boolean; error?: string }>({ sent: false });
  const [isPending, startTransition] = useTransition();

  const sendAgain = () =>
    startTransition(async () => {
      const result = await attempt(resend);
      setStatus(result.ok ? { sent: true } : { sent: false, error: result.message });
    });

  return (
    <div className="grid gap-5" role="status">
      <div className="grid gap-2">
        <h1 className="text-2xl">{title}</h1>
        <div className="text-muted-foreground">{children}</div>
      </div>
      <FormError>{status.error}</FormError>
      {status.sent ? (
        <p className="text-sm">Sent. It can take a minute to arrive, so check your spam folder too.</p>
      ) : (
        <Button variant="secondary" onClick={sendAgain} isPending={isPending} className="justify-self-start">
          Send it again
        </Button>
      )}
    </div>
  );
}
