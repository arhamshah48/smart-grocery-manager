import type { Metadata } from "next";
import Link from "next/link";
import { AuthHeading } from "@/components/auth/auth-heading";
import { HouseholdForm } from "@/components/household/household-form";
import { Button } from "@/components/ui/button";
import { listMyHouseholds } from "@/services/households/household-service";

export const metadata: Metadata = { title: "Create a household" };

export default async function NewHouseholdPage() {
  const households = await listMyHouseholds();
  const isFirst = households.length === 0;

  return (
    <>
      <AuthHeading title={isFirst ? "Set up your household" : "Create a household"}>
        {isFirst
          ? "A household is the people you share groceries with. If someone has already set one up, ask them for an invitation link instead."
          : "It has its own groceries, lists and people, separate from your others."}
      </AuthHeading>
      <HouseholdForm />
      {!isFirst && (
        <Button asChild variant="link" size="inline" className="justify-self-start">
          <Link href="/dashboard">Back to the dashboard</Link>
        </Button>
      )}
    </>
  );
}
