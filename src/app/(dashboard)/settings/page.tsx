import type { Metadata } from "next";
import { Shelf } from "@/components/layout/page";
import { ProfileForm } from "@/components/settings/profile-form";
import { SecurityActions } from "@/components/settings/security-actions";
import { ThemePicker } from "@/components/settings/theme-picker";
import { requireUser } from "@/services/auth/session";
import { getDisplayName } from "@/services/profiles/profile-service";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser("/settings");
  const displayName = await getDisplayName(user.id);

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
    </>
  );
}
