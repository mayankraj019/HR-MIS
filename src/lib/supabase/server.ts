/**
 * Server-Side Supabase Utilities
 * Strictly for Next.js SSR, Route Handlers, and Server Actions.
 *
 * SECURITY INVARIANT:
 * NEVER import or execute this module in client components or mobile packaging builds!
 */

import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { env, getServerConfig } from "@/config/env";
import { Database } from "@/types/database";

/**
 * Creates an administrative Supabase client using the privileged service role key.
 * Used exclusively for background tasks, webhook handlers, and system migrations.
 */
export function createAdminClient(): SupabaseClient<Database> {
  const { serviceRoleKey } = getServerConfig();

  if (!serviceRoleKey) {
    throw new Error(
      "[Supabase Admin Error] SUPABASE_SERVICE_ROLE_KEY is required for admin operations."
    );
  }

  return createClient<Database>(env.supabase.url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      headers: {
        "x-application-name": "baif-hrmis-admin",
      },
    },
  });
}
