import type { Module } from "@/constants/navigation";
import { PageHeader, Shelf } from "./page";

/** Stands in for a module that isn't built yet. It says so, and shows no invented data. */
export function PlannedModule({ module }: { module: Module }) {
  if (!module.planned) return null;
  return (
    <>
      <PageHeader title={module.label} description={`${module.planned.summary}.`} />
      <Shelf title="Not built yet" description="This page doesn't do anything so far.">
        <p className="mb-3">When it&apos;s ready, you&apos;ll be able to:</p>
        <ul className="grid max-w-prose list-disc gap-2 pl-5 marker:text-muted-foreground">
          {module.planned.features.map((feature) => (
            <li key={feature}>{feature}</li>
          ))}
        </ul>
      </Shelf>
    </>
  );
}
