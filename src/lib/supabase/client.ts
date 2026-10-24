/**
 * Safe Supabase Browser & Mobile Client
 * Shared across Next.js Web and Capacitor Native runtimes.
 *
 * SECURITY INVARIANT:
 * Uses ONLY the public anon key. All access is governed by PostgreSQL Row Level Security (RLS).
 */

import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/config/env";
import { Database } from "@/types/database";

let supabaseInstance: SupabaseClient<Database> | null = null;

/**
 * Returns a typed singleton Supabase client for browser and native mobile runtimes.
 */
export function getSupabaseClient(): SupabaseClient<Database> {
  if (supabaseInstance) {
    return supabaseInstance;
  }

  supabaseInstance = createClient<Database>(
    env.supabase.url,
    env.supabase.anonKey,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: "baif_hrmis_auth_token",
      },
      global: {
        headers: {
          "x-application-name": "baif-hrmis",
          "x-client-target": env.target,
        },
      },
    }
  );

  return supabaseInstance;
}

export const supabase = getSupabaseClient();
