import type { Metadata } from "next";
import { Shelf } from "@/components/layout/page";
import { DateWarningsForm } from "@/components/settings/date-warnings-form";
import { EditableList } from "@/components/layout/editable-list";
import { canManageHousehold } from "@/lib/permissions/roles";
import { requireHousehold } from "@/services/households/household-service";
import { listCategories, listPlaces } from "@/services/inventory/grocery-settings-service";
import { addListEntryAction, removeListEntryAction, renameListEntryAction } from "./actions";

export const metadata: Metadata = { title: "Grocery settings" };

export default async function GrocerySettingsPage() {
  const household = await requireHousehold();
  const { id, role, urgentDays, soonDays } = household;
  const [places, categories] = await Promise.all([listPlaces(id), listCategories(id)]);

  if (!canManageHousehold(role)) {
    return (
      <>
        <Shelf title="Date warnings" description="An administrator can change these.">
          <p>
            Things turn amber {soonDays} days before their date, and orange at {urgentDays}{" "}
            {urgentDays === 1 ? "day" : "days"}.
          </p>
        </Shelf>
        <Shelf title="Places">
          <p>{places.map(({ name }) => name).join(", ")}</p>
        </Shelf>
        <Shelf title="Categories">
          <p>{categories.map(({ name }) => name).join(", ")}</p>
        </Shelf>
      </>
    );
  }

  return (
    <>
      <Shelf title="Date warnings">
        <DateWarningsForm
          key={`${id} ${urgentDays} ${soonDays}`}
          householdId={id}
          warnings={{ urgentDays, soonDays }}
        />
      </Shelf>
      <Shelf title="Places" description="Where you keep things.">
        <EditableList
          entries={places}
          noun="place"
          add={addListEntryAction.bind(null, "places", id)}
          rename={renameListEntryAction.bind(null, "places")}
          remove={removeListEntryAction.bind(null, "places")}
          removeDescription="Only a place with nothing in it can be removed. Its name stays in the history."
        />
      </Shelf>
      <Shelf title="Categories" description="How products are grouped.">
        <EditableList
          entries={categories}
          noun="category"
          add={addListEntryAction.bind(null, "categories", id)}
          rename={renameListEntryAction.bind(null, "categories")}
          remove={removeListEntryAction.bind(null, "categories")}
          removeDescription="Its products move to the “Other” category."
        />
      </Shelf>
    </>
  );
}
