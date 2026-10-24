/**
 * HRMIS Application Environment Configuration
 * Validates and exposes typed environment variables across Web and Native Mobile targets.
 *
 * SECURITY INVARIANT:
 * - Client-side code and Capacitor bundles MUST only access NEXT_PUBLIC_* variables.
 * - Service role keys and server credentials MUST NEVER be prefixed with NEXT_PUBLIC_.
 */

export type AppEnvironment = "development" | "staging" | "production";
export type AppTarget = "web" | "mobile";

export interface EnvironmentConfig {
  env: AppEnvironment;
  target: AppTarget;
  isProduction: boolean;
  isDevelopment: boolean;
  isStaging: boolean;
  isMobile: boolean;
  isWeb: boolean;
  appUrl: string;
  supabase: {
    url: string;
    anonKey: string;
    isConfigured: boolean;
  };
}

// Development fallback credentials for local UI testing and static export compilation
const FALLBACK_SUPABASE_URL = "https://placeholder-hrmis.supabase.co";
const FALLBACK_SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.e30.placeholder-anon-key-for-hrmis-builds";

/**
 * Validates URL string format
 */
function isValidUrl(urlString: string | undefined): boolean {
  if (!urlString) return false;
  try {
    const url = new URL(urlString);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Global validated runtime configuration
 */
export const env: EnvironmentConfig = (() => {
  const nodeEnv = (process.env.NODE_ENV || "development") as string;
  const appEnvRaw = (process.env.NEXT_PUBLIC_APP_ENV || nodeEnv || "development").toLowerCase();
  const envType: AppEnvironment =
    appEnvRaw === "production" ? "production" : appEnvRaw === "staging" ? "staging" : "development";

  const target: AppTarget =
    process.env.NEXT_PUBLIC_APP_TARGET === "mobile" ? "mobile" : "web";

  const rawSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const rawSupabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const isConfigured = Boolean(
    rawSupabaseUrl &&
      rawSupabaseAnonKey &&
      isValidUrl(rawSupabaseUrl) &&
      !rawSupabaseUrl.includes("placeholder-hrmis")
  );

  const supabaseUrl = rawSupabaseUrl && isValidUrl(rawSupabaseUrl)
    ? rawSupabaseUrl
    : FALLBACK_SUPABASE_URL;

  const supabaseAnonKey = rawSupabaseAnonKey || FALLBACK_SUPABASE_ANON_KEY;

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    (typeof window !== "undefined"
      ? window.location.origin
      : envType === "production"
      ? "https://hrmis.baif.org.in"
      : "http://localhost:3000");

  return {
    env: envType,
    target,
    isProduction: envType === "production",
    isDevelopment: envType === "development",
    isStaging: envType === "staging",
    isMobile: target === "mobile",
    isWeb: target === "web",
    appUrl,
    supabase: {
      url: supabaseUrl,
      anonKey: supabaseAnonKey,
      isConfigured,
    },
  };
})();

/**
 * Server-only environment variables accessor.
 * Throws if called in client runtime or Capacitor webview.
 */
export function getServerConfig() {
  if (typeof window !== "undefined") {
    throw new Error(
      "[Security Violation] getServerConfig() cannot be accessed from browser or mobile client bundle."
    );
  }

  return {
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
    databaseUrl: process.env.DATABASE_URL || "",
  };
}
