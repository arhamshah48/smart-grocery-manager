"use client";

import { leaveHouseholdAction } from "@/app/(dashboard)/household/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function LeaveHousehold({ memberId, householdName }: { memberId: string; householdName: string }) {
  return (
    <ConfirmDialog
      trigger={<Button variant="secondary">Leave household</Button>}
      title={`Leave ${householdName}?`}
      description="You lose access straight away. To come back, you'd need a new invitation."
      confirmLabel="Leave household"
      onConfirm={() => leaveHouseholdAction(memberId)}
    />
  );
}
