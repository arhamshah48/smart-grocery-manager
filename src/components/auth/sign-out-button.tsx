"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { signOutAction } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { attempt } from "@/lib/attempt";

export function SignOutButton({ children }: { children: string }) {
  const [isPending, startTransition] = useTransition();

  const signOut = () =>
    startTransition(async () => {
      const result = await attempt(() => signOutAction("local"));
      if (result && !result.ok) toast.error(result.message);
    });

  return (
    <Button isPending={isPending} className="justify-self-start" onClick={signOut}>
      {children}
    </Button>
  );
}
