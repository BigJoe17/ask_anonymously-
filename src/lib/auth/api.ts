import "server-only";
import { createClient } from "@/lib/supabase/server";

/**
 * For route handlers: the RLS-bound client plus the verified user, or null.
 */
export async function getApiContext() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}
