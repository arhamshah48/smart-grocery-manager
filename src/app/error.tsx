"use client";

import { LoadFailure } from "@/components/layout/load-failure";

export default function RootError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="mx-auto max-w-md px-5 pt-[20dvh]">
      <LoadFailure retry={retry} />
    </main>
  );
}
