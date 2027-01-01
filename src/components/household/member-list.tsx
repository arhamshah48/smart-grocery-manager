"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { changeMemberRoleAction, removeMemberAction } from "@/app/(dashboard)/household/actions";
import { RowList } from "@/components/layout/page";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Select } from "@/components/ui/input";
import {
  assignableRoles,
  canManageRole,
  type HouseholdRole,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  ROLE_PHRASES,
} from "@/lib/permissions/roles";
import { attempt } from "@/lib/attempt";
import { cn } from "@/lib/utilities/cn";

interface MemberListProps {
  members: { id: string; name: string; role: HouseholdRole }[];
  myMemberId: string;
  myRole: HouseholdRole;
}

export function MemberList({ members, myMemberId, myRole }: MemberListProps) {
  const ownerCount = members.filter(({ role }) => role === "owner").length;

  return (
    <RowList>
      {members.map((member) => {
        const isMe = member.id === myMemberId;
        const isOnlyOwner = member.role === "owner" && ownerCount === 1;
        return (
          <MemberRow
            key={member.id}
            member={member}
            isMe={isMe}
            myRole={myRole}
            canChangeRole={canManageRole(myRole, member.role) && !isOnlyOwner}
          />
        );
      })}
    </RowList>
  );
}

interface MemberRowProps {
  member: MemberListProps["members"][number];
  isMe: boolean;
  myRole: HouseholdRole;
  canChangeRole: boolean;
}

function MemberRow({ member, isMe, myRole, canChangeRole }: MemberRowProps) {
  const [isPending, startTransition] = useTransition();

  const changeRole = (role: HouseholdRole) =>
    startTransition(async () => {
      const result = await attempt(() => changeMemberRoleAction({ memberId: member.id, role }));
      if (result.ok) toast.success(`${member.name} is now ${ROLE_PHRASES[role]}`);
      else toast.error(result.message);
    });

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2.5 px-4 py-3">
      <Avatar name={member.name} />
      <div className="min-w-0 flex-1 basis-40">
        <p className="truncate font-medium">
          {member.name}
          {isMe && <span className="font-normal text-muted-foreground"> (you)</span>}
        </p>
        <p className="text-sm text-muted-foreground">{ROLE_DESCRIPTIONS[member.role]}</p>
      </div>
      {canChangeRole ? (
        <Select
          aria-label={`Role of ${member.name}`}
          value={member.role}
          disabled={isPending}
          onChange={(event) => changeRole(event.target.value as HouseholdRole)}
          className={cn("w-auto", isPending && "opacity-60")}
        >
          {assignableRoles(myRole).map((role) => (
            <option key={role} value={role}>
              {ROLE_LABELS[role]}
            </option>
          ))}
        </Select>
      ) : (
        <span className="text-sm">{ROLE_LABELS[member.role]}</span>
      )}
      {canChangeRole && !isMe && (
        <ConfirmDialog
          trigger={
            <Button variant="ghost" aria-label={`Remove ${member.name}`}>
              Remove
            </Button>
          }
          title={`Remove ${member.name}?`}
          description="They lose access to this household straight away. What they added stays."
          confirmLabel="Remove"
          onConfirm={() => removeMemberAction(member.id)}
          onDone={() => toast.success(`${member.name} was removed`)}
        />
      )}
    </li>
  );
}
