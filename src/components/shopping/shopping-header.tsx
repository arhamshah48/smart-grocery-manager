import type { Route } from "next";
import { PageHeader } from "@/components/layout/page";
import { TabNav } from "@/components/layout/tab-nav";
import type { ShoppingList } from "@/services/shopping/shopping-service";

/** Every list is one tap away from the others. */
export function ShoppingHeader({
  lists,
  description,
  canChange,
}: {
  lists: ShoppingList[];
  description?: string;
  canChange: boolean;
}) {
  const tabs: { href: Route; label: string }[] = [
    ...lists.map(({ id, name }) => ({ href: `/shopping/${id}` as Route, label: name })),
    ...(canChange ? [{ href: "/shopping/lists" as const, label: "Edit lists" }] : []),
  ];
  return (
    <>
      <PageHeader title="Shopping lists" description={description} />
      <TabNav label="Shopping lists" tabs={tabs} />
    </>
  );
}
