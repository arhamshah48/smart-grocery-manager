"use client";

import { LoadFailure } from "@/components/layout/load-failure";

export default function DashboardError({ retry }: { error: unknown; retry: () => void }) {
  return <LoadFailure retry={retry} />;
}
