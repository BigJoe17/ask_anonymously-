import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth/session";
import { MobileTabBar, SidebarNav } from "./nav-links";
import { UserMenu } from "./user-menu";

/** Server parts of the shell that depend on the signed-in user. */

export async function SidebarContent() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  return (
    <div className="flex flex-1 flex-col justify-between gap-6">
      <SidebarNav isModerator={viewer.isModerator} />
      <UserMenu
        variant="sidebar"
        username={viewer.profile.username}
        displayName={viewer.profile.display_name}
        avatarUrl={viewer.profile.avatar_url}
      />
    </div>
  );
}

export async function MobileUserMenu() {
  const viewer = await getViewer();
  if (!viewer) return null;
  return (
    <UserMenu username={viewer.profile.username} displayName={viewer.profile.display_name} avatarUrl={viewer.profile.avatar_url} />
  );
}

export async function MobileTabs() {
  const viewer = await getViewer();
  return <MobileTabBar isModerator={Boolean(viewer?.isModerator)} />;
}
