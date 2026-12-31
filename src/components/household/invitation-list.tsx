"use client";

import { toast } from "sonner";
import { revokeInvitationAction } from "@/app/(dashboard)/household/actions";
import { RowList } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { canManageRole, type HouseholdRole, ROLE_LABELS } from "@/lib/permissions/roles";

interface InvitationListProps {
  invitations: { id: string; email: string; role: HouseholdRole; status: string }[];
  myRole: HouseholdRole;
}

export function InvitationList({ invitations, myRole }: InvitationListProps) {
  return (
    <RowList>
      {invitations.map(({ id, email, role, status }) => (
        <li key={id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
          <div className="min-w-0 flex-1 basis-48">
            <p className="truncate font-medium">{email}</p>
            <p className="text-sm text-muted-foreground figures">{status}</p>
          </div>
          <span className="text-sm">{ROLE_LABELS[role]}</span>
          {canManageRole(myRole, role) && (
            <ConfirmDialog
              trigger={
                <Button variant="ghost" aria-label={`Cancel invitation for ${email}`}>
                  Cancel invitation
                </Button>
              }
              title="Cancel this invitation?"
              description={`The link sent to ${email} will stop working.`}
              confirmLabel="Cancel invitation"
              onConfirm={() => revokeInvitationAction(id)}
              onDone={() => toast.success("Invitation cancelled")}
            />
          )}
        </li>
      ))}
    </RowList>
  );
}
