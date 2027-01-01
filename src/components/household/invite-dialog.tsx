"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { inviteAction } from "@/app/(dashboard)/household/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { useActionForm } from "@/hooks/use-action-form";
import { type HouseholdRole, invitableRoles, ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/lib/permissions/roles";
import { inviteSchema } from "@/lib/validation/households";

interface Invitation {
  email: string;
  link: string;
  isEmailed: boolean;
}

interface InviteDialogProps {
  householdId: string;
  myRole: HouseholdRole;
  label?: string;
  variant?: "primary" | "secondary";
}

export function InviteDialog({ householdId, myRole, label = "Invite someone", variant }: InviteDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [invitation, setInvitation] = useState<Invitation>();

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        if (open) setInvitation(undefined);
      }}
    >
      <DialogTrigger asChild>
        <Button variant={variant}>{label}</Button>
      </DialogTrigger>
      {invitation ? (
        <DialogContent
          title={invitation.isEmailed ? "Invitation sent" : "Send them this link"}
          description={
            invitation.isEmailed
              ? `We emailed ${invitation.email}. You can also send them the link yourself. It works for 7 days.`
              : `We don't email it for you. It only works for ${invitation.email}, and only for 7 days.`
          }
        >
          <InvitationLink link={invitation.link} />
        </DialogContent>
      ) : (
        <DialogContent title="Invite someone" description="They'll see everything their role allows.">
          <InviteForm householdId={householdId} myRole={myRole} onInvited={setInvitation} />
        </DialogContent>
      )}
    </Dialog>
  );
}

interface InviteFormProps {
  householdId: string;
  myRole: HouseholdRole;
  onInvited: (invitation: Invitation) => void;
}

function InviteForm({ householdId, myRole, onInvited }: InviteFormProps) {
  const { form, register, onSubmit, isPending, failure, fieldError } = useActionForm({
    schema: inviteSchema,
    defaultValues: { email: "", role: "member" },
    action: (values) => inviteAction(householdId, values),
    onSuccess: (sent, { email }) => onInvited({ email, ...sent }),
  });
  const role = form.watch("role");

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      <FormError>{failure?.message}</FormError>
      <Field label="Their email" error={fieldError("email")}>
        {(control) => (
          <Input {...control} type="email" inputMode="email" autoComplete="off" {...register("email")} />
        )}
      </Field>
      <Field label="Role" hint={`${ROLE_DESCRIPTIONS[role]}.`} error={fieldError("role")}>
        {(control) => (
          <Select {...control} {...register("role")}>
            {invitableRoles(myRole).map((option) => (
              <option key={option} value={option}>
                {ROLE_LABELS[option]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Button type="submit" isPending={isPending}>
        Invite
      </Button>
    </form>
  );
}

function InvitationLink({ link }: { link: string }) {
  const [copied, setCopied] = useState<"yes" | "failed">();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  };

  return (
    <div className="grid gap-5">
      <Field
        label="Invitation link"
        hint="Copy it now. We don't keep a copy, so you'd need a new invitation to see a link again."
      >
        {(control) => <Input {...control} readOnly value={link} onFocus={(event) => event.target.select()} />}
      </Field>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button onClick={copy}>
          {copied === "yes" ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copied === "yes" ? "Copied" : "Copy link"}
        </Button>
        <DialogClose asChild>
          <Button variant="secondary">Done</Button>
        </DialogClose>
      </div>
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {copied === "failed" && "Your browser blocked copying. Select the link above and copy it yourself."}
      </p>
    </div>
  );
}
