import { Skeleton } from "@/components/ui/skeleton";

export default function DashboardLoading() {
  return (
    <div role="status">
      <span className="sr-only">Loading</span>
      <Skeleton className="h-8 w-64" />
      <Skeleton className="mt-2.5 mb-9 h-5 w-44" />
      {[0, 1].map((row) => (
        <div
          key={row}
          className="grid gap-x-10 gap-y-4 border-t border-border py-8 lg:grid-cols-[13rem_minmax(0,1fr)]"
        >
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-40 rounded-container" />
        </div>
      ))}
    </div>
  );
}
