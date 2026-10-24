"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from "react";
import { User, Session, AuthError } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase/client";
import { Database } from "@/types/database";
import { UserRole } from "@/types/roles";

export type AuthStatus =
  | "LOADING"
  | "AUTHENTICATED"
  | "UNLINKED"
  | "INACTIVE"
  | "INVALID_ROLE"
  | "PROFILE_ERROR"
  | "UNAUTHENTICATED";

export type EmployeeRecord = Database["public"]["Tables"]["employees"]["Row"];

export interface AuthContextType {
  user: User | null;
  session: Session | null;
  employee: EmployeeRecord | null;
  role: UserRole | null;
  activeRole: UserRole | null;
  status: AuthStatus;
  errorMessage: string | null;
  isSessionExpired: boolean;
  signIn: (email: string, password: string) => Promise<{ error: AuthError | Error | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: AuthError | Error | null }>;
  updatePassword: (newPassword: string) => Promise<{ error: AuthError | Error | null }>;
  submitAccountRequest: (requestData: {
    officialEmail: string;
    password?: string;
    requestedRole: UserRole;
    employeeCode?: string;
    fullName?: string;
    phoneNumber?: string;
    districtId?: string | null;
  }) => Promise<{ error: Error | null }>;
  setActiveRole: (role: UserRole) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const VALID_ROLES = new Set<UserRole>([
  "SUPER_ADMIN",
  "PROGRAMME_MANAGER",
  "STATE_MANAGER",
  "DISTRICT_MANAGER",
  "BLOCK_MANAGER",
  "MIS_MANAGER",
  "EMPLOYEE",
]);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [employee, setEmployee] = useState<EmployeeRecord | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [activeRole, setActiveRoleState] = useState<UserRole | null>(null);
  const [status, setStatus] = useState<AuthStatus>("LOADING");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSessionExpired, setIsSessionExpired] = useState<boolean>(false);

  const resolveEmployeeProfile = useCallback(async (currentUser: User) => {
    try {
      setErrorMessage(null);

      // 1. Optimistic Fast Path: Check if cached profile exists to authenticate INSTANTLY (0ms)
      if (typeof window !== "undefined") {
        const cachedRaw = localStorage.getItem(`baif_emp_profile_${currentUser.id}`);
        if (cachedRaw) {
          try {
            const cachedEmployee = JSON.parse(cachedRaw) as EmployeeRecord;
            if (cachedEmployee.is_active && VALID_ROLES.has(cachedEmployee.primary_role)) {
              setEmployee(cachedEmployee);
              setRole(cachedEmployee.primary_role);
              setActiveRoleState(cachedEmployee.primary_role);
              setStatus("AUTHENTICATED");
            }
          } catch {
            // continue to query
          }
        }
      }

      let data: unknown = null;
      let queryError: { message?: string } | null = null;

      try {
        const queryPromise = supabase
          .from("employees")
          .select("*")
          .eq("user_id", currentUser.id)
          .maybeSingle();

        const timeoutPromise = new Promise<{ data: null; error: { message: string } }>((resolve) =>
          setTimeout(() => resolve({ data: null, error: { message: "Query timeout" } }), 3000)
        );

        const res = await Promise.race([queryPromise, timeoutPromise]);
        data = res.data;
        queryError = res.error;
      } catch (networkErr: unknown) {
        queryError = networkErr as { message?: string };
      }

      if (queryError) {
        // Offline / Network Failure: Check for cached employee profile for this user
        const cachedRaw =
          typeof window !== "undefined"
            ? localStorage.getItem(`baif_emp_profile_${currentUser.id}`)
            : null;
        if (cachedRaw) {
          try {
            const cachedEmployee = JSON.parse(cachedRaw) as EmployeeRecord;
            if (cachedEmployee.is_active && VALID_ROLES.has(cachedEmployee.primary_role)) {
              setStatus("AUTHENTICATED");
              setEmployee(cachedEmployee);
              setRole(cachedEmployee.primary_role);
              setActiveRoleState(cachedEmployee.primary_role);
              return;
            }
          } catch {
            // Invalid cache payload, continue to error
          }
        }

        // Query error without valid offline cache (e.g. database RLS error or unauthenticated online error)
        setStatus("PROFILE_ERROR");
        setErrorMessage(queryError.message || "Failed to load employee profile.");
        setEmployee(null);
        setRole(null);
        setActiveRoleState(null);
        return;
      }

      if (!data) {
        // Auth account exists, but no linked employee record found
        setStatus("UNLINKED");
        setEmployee(null);
        setRole(null);
        setActiveRoleState(null);
        if (typeof window !== "undefined") {
          localStorage.removeItem(`baif_emp_profile_${currentUser.id}`);
        }
        return;
      }

      const typedEmployee = data as EmployeeRecord;

      if (!typedEmployee.is_active) {
        // Linked employee record is disabled/deactivated
        setStatus("INACTIVE");
        setEmployee(typedEmployee);
        setRole(typedEmployee.primary_role);
        setActiveRoleState(typedEmployee.primary_role);
        if (typeof window !== "undefined") {
          localStorage.removeItem(`baif_emp_profile_${currentUser.id}`);
        }
        return;
      }

      if (!VALID_ROLES.has(typedEmployee.primary_role)) {
        // Role is unrecognized or quarantined
        setStatus("INVALID_ROLE");
        setEmployee(typedEmployee);
        setRole(typedEmployee.primary_role);
        setActiveRoleState(typedEmployee.primary_role);
        if (typeof window !== "undefined") {
          localStorage.removeItem(`baif_emp_profile_${currentUser.id}`);
        }
        return;
      }

      // Valid active employee with recognized role -> Cache safely for offline operation
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(`baif_emp_profile_${currentUser.id}`, JSON.stringify(typedEmployee));
        } catch {
          // Ignore quota error on cache
        }
      }

      // Valid active employee with recognized role
      setStatus("AUTHENTICATED");
      setEmployee(typedEmployee);
      setRole(typedEmployee.primary_role);
      setActiveRoleState(typedEmployee.primary_role);
    } catch (err: unknown) {
      setStatus("PROFILE_ERROR");
      setErrorMessage(
        err instanceof Error ? err.message : "Unexpected error during profile resolution."
      );
      setEmployee(null);
      setRole(null);
      setActiveRoleState(null);
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    // Fast synchronous cache inspection on mount (0ms resolution)
    if (typeof window !== "undefined") {
      try {
        const rawToken = localStorage.getItem("baif_hrmis_auth_token");
        if (!rawToken) {
          // Definitely not logged in -> immediately unauthenticated (0ms)
          setStatus("UNAUTHENTICATED");
        } else {
          // Token in storage -> check for cached profile (0ms)
          const parsed = JSON.parse(rawToken);
          const userId = parsed?.user?.id || parsed?.currentSession?.user?.id;
          if (userId) {
            const cachedProfile = localStorage.getItem(`baif_emp_profile_${userId}`);
            if (cachedProfile) {
              const cachedEmployee = JSON.parse(cachedProfile) as EmployeeRecord;
              if (cachedEmployee.is_active && VALID_ROLES.has(cachedEmployee.primary_role)) {
                setEmployee(cachedEmployee);
                setRole(cachedEmployee.primary_role);
                setActiveRoleState(cachedEmployee.primary_role);
                setStatus("AUTHENTICATED");
              }
            }
          }
        }
      } catch {
        // Continue with normal async flow
      }
    }

    async function initSession() {
      try {
        const sessionPromise = supabase.auth.getSession();
        const timeoutPromise = new Promise<{ data: { session: null }; error: null }>((resolve) =>
          setTimeout(() => resolve({ data: { session: null }, error: null }), 2500)
        );

        const { data: sessionData, error } = await Promise.race([sessionPromise, timeoutPromise]);
        if (!mounted) return;

        if (error) {
          setStatus("UNAUTHENTICATED");
          setUser(null);
          setSession(null);
          return;
        }

        const currentSession = sessionData.session;
        setSession(currentSession);
        setUser(currentSession?.user ?? null);

        if (currentSession?.user) {
          await resolveEmployeeProfile(currentSession.user);
        } else {
          setStatus("UNAUTHENTICATED");
        }
      } catch {
        if (mounted) {
          setStatus("UNAUTHENTICATED");
          setUser(null);
          setSession(null);
        }
      }
    }

    initSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, newSession) => {
      if (!mounted) return;

      setSession(newSession);
      setUser(newSession?.user ?? null);

      if (event === "SIGNED_OUT" || !newSession?.user) {
        setStatus("UNAUTHENTICATED");
        setEmployee(null);
        setRole(null);
        setActiveRoleState(null);
        setErrorMessage(null);
        return;
      }

      if (
        event === "INITIAL_SESSION" ||
        event === "SIGNED_IN" ||
        event === "TOKEN_REFRESHED" ||
        event === "USER_UPDATED"
      ) {
        if (newSession?.user) {
          await resolveEmployeeProfile(newSession.user);
        }
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [resolveEmployeeProfile]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<{ error: AuthError | Error | null }> => {
      try {
        setStatus("LOADING");
        setErrorMessage(null);
        setIsSessionExpired(false);
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) {
          setStatus("UNAUTHENTICATED");
          setErrorMessage(error.message);
          return { error };
        }

        if (data.user) {
          await resolveEmployeeProfile(data.user);
        }

        return { error: null };
      } catch (err: unknown) {
        const standardError =
          err instanceof Error ? err : new Error("Authentication request failed.");
        setStatus("UNAUTHENTICATED");
        setErrorMessage(standardError.message);
        return { error: standardError };
      }
    },
    [resolveEmployeeProfile]
  );

  const signOut = useCallback(async () => {
    try {
      setStatus("LOADING");
      if (user && typeof window !== "undefined") {
        localStorage.removeItem(`baif_emp_profile_${user.id}`);
      }
      await supabase.auth.signOut();
    } catch {
      // Ignore signOut network errors; reset local state regardless
    } finally {
      setUser(null);
      setSession(null);
      setEmployee(null);
      setRole(null);
      setActiveRoleState(null);
      setStatus("UNAUTHENTICATED");
      setErrorMessage(null);
    }
  }, [user]);

  const refreshProfile = useCallback(async () => {
    if (user) {
      setStatus("LOADING");
      await resolveEmployeeProfile(user);
    }
  }, [user, resolveEmployeeProfile]);

  const setActiveRole = useCallback(
    (newRole: UserRole) => {
      // Allow previewing roles if the user is a SUPER_ADMIN
      if (role === "SUPER_ADMIN" && VALID_ROLES.has(newRole)) {
        setActiveRoleState(newRole);
      }
    },
    [role]
  );

  const resetPassword = useCallback(
    async (email: string): Promise<{ error: AuthError | Error | null }> => {
      try {
        const origin = typeof window !== "undefined" ? window.location.origin : "";
        const redirectUrl = origin ? `${origin}/login?type=recovery` : undefined;
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: redirectUrl,
        });
        return { error };
      } catch (err: unknown) {
        return {
          error: err instanceof Error ? err : new Error("Failed to send password recovery email."),
        };
      }
    },
    []
  );

  const updatePassword = useCallback(
    async (newPassword: string): Promise<{ error: AuthError | Error | null }> => {
      try {
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        return { error };
      } catch (err: unknown) {
        return {
          error: err instanceof Error ? err : new Error("Failed to update password."),
        };
      }
    },
    []
  );

  const submitAccountRequest = useCallback(
    async (requestData: {
      officialEmail: string;
      password?: string;
      requestedRole: UserRole;
      employeeCode?: string;
      fullName?: string;
      phoneNumber?: string;
      districtId?: string | null;
    }): Promise<{ error: Error | null }> => {
      try {
        let authUserId: string | null = null;

        // 1. If password is provided, securely create the Supabase Auth user credentials
        if (requestData.password && requestData.password.trim()) {
          const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
            email: requestData.officialEmail.trim().toLowerCase(),
            password: requestData.password,
          });

          if (signUpError) {
            if (signUpError.message.toLowerCase().includes("rate limit")) {
              return {
                error: new Error(
                  "Supabase email rate limit exceeded (3 emails/hr default). In your Supabase Dashboard, go to Authentication -> Providers -> Email and turn OFF 'Confirm email'. This allows unlimited instant registrations for staff."
                ),
              };
            }
            // If already registered, still record request so Super Admin can map/activate them
            if (!signUpError.message.toLowerCase().includes("already registered")) {
              return { error: signUpError };
            }
          } else if (signUpData?.user?.id) {
            authUserId = signUpData.user.id;
          }
        }

        // 2. Derive friendly name & employee code if not explicitly given
        const emailLocal = requestData.officialEmail.trim().toLowerCase().split("@")[0] || "User";
        const derivedName =
          requestData.fullName?.trim() ||
          emailLocal
            .replace(/[._-]/g, " ")
            .split(" ")
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
            .join(" ");

        const derivedCode =
          requestData.employeeCode?.trim().toUpperCase() ||
          `BAIF-${emailLocal.slice(0, 3).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;

        // 3. Insert into account_requests queue
        const { error: insertError } = await (supabase as any).from("account_requests").insert({
          user_id: authUserId,
          employee_code: derivedCode,
          full_name: derivedName,
          official_email: requestData.officialEmail.trim().toLowerCase(),
          phone_number: requestData.phoneNumber?.trim() || "+91 00000 00000",
          requested_role: requestData.requestedRole,
          district_id: requestData.districtId || null,
          status: "PENDING",
        });

        // 4. Ensure no unapproved temporary session is kept active in client state
        await supabase.auth.signOut();

        if (insertError) {
          return { error: new Error(insertError.message) };
        }

        return { error: null };
      } catch (err: unknown) {
        return {
          error: err instanceof Error ? err : new Error("Failed to submit account request."),
        };
      }
    },
    []
  );

  const contextValue = useMemo<AuthContextType>(
    () => ({
      user,
      session,
      employee,
      role,
      activeRole,
      status,
      errorMessage,
      isSessionExpired,
      signIn,
      signOut,
      refreshProfile,
      resetPassword,
      updatePassword,
      submitAccountRequest,
      setActiveRole,
    }),
    [
      user,
      session,
      employee,
      role,
      activeRole,
      status,
      errorMessage,
      isSessionExpired,
      signIn,
      signOut,
      refreshProfile,
      resetPassword,
      updatePassword,
      submitAccountRequest,
      setActiveRole,
    ]
  );

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
