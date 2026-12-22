import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app/page-header";
import { AccountSection } from "@/components/settings/account-section";
import { BlockedList } from "@/components/settings/blocked-list";
import { NotificationsToggle } from "@/components/push/notifications-toggle";
import { PrivacyForm } from "@/components/settings/privacy-form";
import { ProfileForm } from "@/components/settings/profile-form";
import { SettingsSection } from "@/components/settings/section";
import { Skeleton } from "@/components/ui/skeleton";
import { requireViewer } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Manage your profile, privacy and account." />
      <Suspense
        fallback={
          <div className="space-y-5" aria-busy="true">
            {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-56 w-full rounded-2xl" />)}
          </div>
        }
      >
        <Settings />
      </Suspense>
    </>
  );
}

async function Settings() {
  const viewer = await requireViewer("/settings");
  const p = viewer.profile;
  return (
    <div className="space-y-5">
      <SettingsSection title="Profile" description="This is what people see on your public page.">
        <ProfileForm userId={viewer.id} username={p.username} displayName={p.display_name} bio={p.bio} avatarUrl={p.avatar_url} />
      </SettingsSection>
      <SettingsSection title="Privacy" description="Control who can message you and what's public.">
        <PrivacyForm
          initial={{
            acceptingMessages: p.accepting_messages,
            allowAnonymous: p.allow_anonymous,
            allowIdentified: p.allow_identified,
            showAnswers: p.show_answers,
          }}
        />
      </SettingsSection>
      <SettingsSection title="Notifications" description="Get told when a new message lands, even with ASKLY closed.">
        <NotificationsToggle />
      </SettingsSection>
      <SettingsSection title="Blocked senders" description="Blocked senders aren't notified. Their messages are silently dropped.">
        <BlockedList />
      </SettingsSection>
      <SettingsSection title="Account">
        <AccountSection email={viewer.email} pendingEmail={viewer.pendingEmail} username={p.username} />
      </SettingsSection>
    </div>
  );
}
