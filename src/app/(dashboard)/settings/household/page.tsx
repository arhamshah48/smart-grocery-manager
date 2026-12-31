import type { Metadata } from "next";
import { HouseholdForm } from "@/components/household/household-form";
import { Shelf } from "@/components/layout/page";
import { DeleteHousehold } from "@/components/settings/delete-household";
import { MoneyVisibilityForm } from "@/components/settings/money-visibility-form";
import { findRegion } from "@/constants/regions";
import {
  canChooseWhoSeesMoney,
  canDeleteHousehold,
  canManageHousehold,
  MONEY_GROUPS,
} from "@/lib/permissions/roles";
import { weekdayNames } from "@/lib/utilities/dates";
import { requireHousehold } from "@/services/households/household-service";

export const metadata: Metadata = { title: "Household settings" };

export default async function HouseholdSettingsPage() {
  const household = await requireHousehold();
  const { id, name, role, countryCode, timezone, measurementSystem, weekStartsOn, locale, currencyCode } =
    household;
  const { moneyMinRole } = household;
  const region = findRegion(countryCode);

  if (!canManageHousehold(role)) {
    const facts = [
      ["Name", name],
      ["Country", region?.countryName ?? countryCode],
      ["Currency", currencyCode],
      ["Time zone", region?.timezones.find(({ value }) => value === timezone)?.label ?? timezone],
      ["Units", measurementSystem === "metric" ? "Metric" : "Imperial"],
      ["Week starts on", weekdayNames(locale)[weekStartsOn]],
      ["Who can see money", MONEY_GROUPS[moneyMinRole]],
    ];
    return (
      <Shelf title="Details" description="An administrator can change these.">
        <dl className="grid grid-cols-[auto_1fr] gap-x-8 gap-y-3">
          {facts.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </Shelf>
    );
  }

  return (
    <>
      <Shelf title="Details">
        <HouseholdForm
          key={id}
          household={{ id, name, countryCode, timezone, measurementSystem, weekStartsOn }}
        />
      </Shelf>
      {canChooseWhoSeesMoney(role) ? (
        <Shelf title="Money">
          <MoneyVisibilityForm key={`${id} ${moneyMinRole}`} householdId={id} moneyMinRole={moneyMinRole} />
        </Shelf>
      ) : (
        <Shelf title="Money" description="An owner can change this.">
          <p>{MONEY_GROUPS[moneyMinRole]} can see what things cost.</p>
        </Shelf>
      )}
      {canDeleteHousehold(role) && (
        <Shelf title="Delete household" description="Permanent, for everyone in it.">
          <DeleteHousehold householdId={id} name={name} />
        </Shelf>
      )}
    </>
  );
}
