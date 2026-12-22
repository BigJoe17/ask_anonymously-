import "server-only";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { getPublicEnv } from "@/lib/env";
import type { Database } from "./database.types";

/**
 * Supabase client bound to the current user's session cookies. All queries run
 * as that user and are subject to Row Level Security.
 */
export async function createClient() {
  const cookieStore = await cookies();
  // Supabase Auth reads the clock (Date.now) to check token expiry. Mark what
  // follows as request-time work so Cache Components never prerenders it.
  // Resolves immediately during real requests and in route handlers.
  await io();
  const { supabaseUrl, supabasePublishableKey } = getPublicEnv();

  return createServerClient<Database>(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // Session refresh is handled by the proxy, so this is safe to ignore.
        }
      },
    },
  });
}
