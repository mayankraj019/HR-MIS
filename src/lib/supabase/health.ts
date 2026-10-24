/**
 * Supabase Health and Diagnostic Utility
 * Verifies backend connectivity and configuration safety without leaking secrets.
 */

import { env } from "@/config/env";
import { getSupabaseClient } from "./client";

export interface SupabaseHealthReport {
  status: "CONNECTED" | "MOCK_DEVELOPMENT" | "UNREACHABLE";
  url: string;
  isConfigured: boolean;
  latencyMs: number;
  message: string;
  target: "web" | "mobile";
  timestamp: string;
}

/**
 * Checks connectivity to the Supabase endpoint
 */
export async function checkSupabaseHealth(): Promise<SupabaseHealthReport> {
  const startTime = Date.now();
  const timestamp = new Date().toISOString();

  if (!env.supabase.isConfigured) {
    return {
      status: "MOCK_DEVELOPMENT",
      url: env.supabase.url,
      isConfigured: false,
      latencyMs: 0,
      message: "Using mock/placeholder Supabase credentials for local development and build verification.",
      target: env.target,
      timestamp,
    };
  }

  try {
    const client = getSupabaseClient();
    // Lightweight auth health probe
    const { error } = await client.auth.getSession();
    const latencyMs = Date.now() - startTime;

    if (error && error.status && error.status >= 500) {
      return {
        status: "UNREACHABLE",
        url: env.supabase.url,
        isConfigured: true,
        latencyMs,
        message: `Supabase server returned error: ${error.message}`,
        target: env.target,
        timestamp,
      };
    }

    return {
      status: "CONNECTED",
      url: env.supabase.url,
      isConfigured: true,
      latencyMs,
      message: "Supabase connection verified successfully.",
      target: env.target,
      timestamp,
    };
  } catch (err: unknown) {
    const latencyMs = Date.now() - startTime;
    const errorMessage = err instanceof Error ? err.message : "Unknown connectivity error";

    return {
      status: "UNREACHABLE",
      url: env.supabase.url,
      isConfigured: true,
      latencyMs,
      message: errorMessage,
      target: env.target,
      timestamp,
    };
  }
}
