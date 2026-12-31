"use client";

import { Button } from "@/components/ui/button";

export function LoadFailure({ retry }: { retry: () => void }) {
  return (
    <div role="alert" className="grid max-w-md justify-items-start gap-4 py-10">
      <h1 className="text-2xl">This page couldn&apos;t load</h1>
      <p className="text-muted-foreground">
        We couldn&apos;t reach your household&apos;s data. Nothing was changed. Check your connection, then
        try again.
      </p>
      <Button onClick={retry}>Try again</Button>
    </div>
  );
}
