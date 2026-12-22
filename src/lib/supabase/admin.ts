import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getPublicEnv } from "@/lib/env";
import { getSupabaseSecretKey } from "@/lib/server-env";
import type { Database } from "./database.types";

/**
 * Privileged client using the secret key. It bypasses RLS, so use it only in
 * server code, only after authorising the request, and only for operations
 * that RLS intentionally does not grant to clients (message submission, rate
 * limiting, blocks, account deletion).
 */
export function createAdminClient() {
  const { supabaseUrl } = getPublicEnv();
  return createSupabaseClient<Database>(supabaseUrl, getSupabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
