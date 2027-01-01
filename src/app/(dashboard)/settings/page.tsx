import type { Metadata } from "next";
import { Shelf } from "@/components/layout/page";
import { DeleteAccount } from "@/components/settings/delete-account";
import { ProfileForm } from "@/components/settings/profile-form";
import { SecurityActions } from "@/components/settings/security-actions";
import { ThemePicker } from "@/components/settings/theme-picker";
import { Button } from "@/components/ui/button";
import { householdsLeftBehind } from "@/services/account/account-service";
import { requireUser } from "@/services/auth/session";
import { getDisplayName } from "@/services/profiles/profile-service";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser("/settings");
  const [displayName, leaving] = await Promise.all([getDisplayName(user.id), householdsLeftBehind(user.id)]);

  return (
    <>
      <Shelf title="Profile">
        <ProfileForm displayName={displayName} email={user.email} />
      </Shelf>
      <Shelf title="Appearance" description="Saved on this device.">
        <ThemePicker />
      </Shelf>
      <Shelf title="Security">
        <SecurityActions email={user.email} />
      </Shelf>
      <Shelf title="Your data" description="Everything you can see in your households, as a JSON file.">
        {/* A file, not a page, so this is an ordinary link. */}
        <Button asChild variant="secondary" className="justify-self-start">
          <a href="/settings/export" download="groceries.json">
            Download my data
          </a>
        </Button>
      </Shelf>
      <Shelf title="Delete account">
        {leaving.needOwner.length > 0 ? (
          <p>
            You&apos;re the only owner of {leaving.needOwner.map(({ name }) => name).join(", ")}, and others
            use it. Make someone else an owner first, or delete it.
          </p>
        ) : (
          <DeleteAccount households={leaving.deleted.map(({ name }) => name)} />
        )}
      </Shelf>
    </>
  );
}
