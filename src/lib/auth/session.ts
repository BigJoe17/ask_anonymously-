import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";

/**
 * Data Access Layer for the current user. getUser() validates the session with
 * Supabase Auth on every call, so the result can be trusted for authorisation.
 * Wrapped in React cache() so one request only verifies once.
 */
export const getAuthUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

export type Viewer = {
  id: string;
  email: string | null;
  /** An email change waiting for confirmation, if any. */
  pendingEmail: string | null;
  emailConfirmed: boolean;
  profile: Tables<"profiles">;
  isModerator: boolean;
};

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const user = await getAuthUser();
  if (!user) return null;

  const supabase = await createClient();
  const [{ data: profile, error }, { data: moderator }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("moderators").select("user_id").eq("user_id", user.id).maybeSingle(),
  ]);
  // A signed-in user without a readable profile is a setup problem (migrations
  // not applied, or the profile trigger missing), not a signed-out user. Returning
  // null here would send them to /login, which the proxy bounces straight back:
  // an endless redirect loop. Fail loudly to the error boundary instead.
  if (error) throw new Error(`Couldn't load your profile: ${error.message}`);
  if (!profile) throw new Error("Your account has no profile. Check that the database migrations are applied.");

  return {
    id: user.id,
    email: user.email ?? null,
    pendingEmail: user.new_email || null,
    emailConfirmed: Boolean(user.email_confirmed_at),
    profile,
    isModerator: Boolean(moderator),
  };
});

/** For pages: returns the viewer or redirects to the login page. */
export async function requireViewer(nextPath?: string): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) {
    redirect(nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : "/login");
  }
  return viewer;
}
