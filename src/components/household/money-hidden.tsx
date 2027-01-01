import type { ReactNode } from "react";
import { PageHeader, Shelf } from "@/components/layout/page";
import { MONEY_GROUPS } from "@/lib/permissions/roles";
import type { Household } from "@/services/households/household-service";

/** Says why there is nothing here, instead of looking empty or broken. */
export function MoneyHidden({
  title,
  household,
  children,
}: {
  title: string;
  household: Pick<Household, "moneyMinRole">;
  children?: ReactNode;
}) {
  return (
    <>
      <PageHeader title={title} />
      <Shelf title="Not shown to you">
        <p className="max-w-prose text-muted-foreground">
          {MONEY_GROUPS[household.moneyMinRole]} can see what things cost here. An owner can change that in
          the household&apos;s settings.
        </p>
      </Shelf>
      {children}
    </>
  );
}
