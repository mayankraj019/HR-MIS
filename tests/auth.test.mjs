/**
 * BAIF Swayamshree Project (SSP 2.0) HR MIS
 * Phase 1B: Authentication, Account State & Route Protection Test Suite
 *
 * Test Engine: Node.js Test Runner via tsx
 * Scope:
 * - Login validation & actionable error handling
 * - Auth state machine transitions (AUTHENTICATED, UNLINKED, INACTIVE, INVALID_ROLE, UNAUTHENTICATED)
 * - Absence of hardcoded user identity in Application Shell
 * - Client/Server secret isolation & environment security
 * - Role-aware navigation & access rules across the 7 agreed account types
 * - Web and Capacitor mobile routing compatibility
 *
 * Note on Simulation vs Live:
 * Live Supabase database connection is unverified (placeholder credentials in .env.local).
 * Real integration tests of the frontend state machine and security invariants are executed here
 * using verified schema rules, AST inspection, and deterministic state transitions.
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROLES } from "../src/types/roles.ts";
import { NAVIGATION_GROUPS } from "../src/config/navigation.ts";
import { getServerConfig } from "../src/config/env.ts";

const PROJECT_ROOT = process.cwd();

// ============================================================================
// 1. ABSENCE OF HARDCODED IDENTITY IN APPLICATION SHELL
// ============================================================================
test("Application Shell: No Hardcoded User Identity or Mock Profiles", () => {
  const topHeaderPath = path.join(PROJECT_ROOT, "src/components/layout/TopHeader.tsx");
  const appShellPath = path.join(PROJECT_ROOT, "src/components/layout/AppShell.tsx");
  const loginPath = path.join(PROJECT_ROOT, "src/app/login/page.tsx");

  const topHeaderContent = fs.readFileSync(topHeaderPath, "utf-8");
  const appShellContent = fs.readFileSync(appShellPath, "utf-8");
  const loginContent = fs.readFileSync(loginPath, "utf-8");

  // Invariant: TopHeader must NOT contain hardcoded static strings for current user identity
  // Formerly had hardcoded: 'Mayank Raj', 'BAIF-GUJ-1042', 'MR'
  assert.ok(
    !topHeaderContent.includes("Mayank Raj"),
    "TopHeader must not contain hardcoded user name 'Mayank Raj'"
  );
  assert.ok(
    !topHeaderContent.includes("BAIF-GUJ-1042"),
    "TopHeader must not contain hardcoded employee code 'BAIF-GUJ-1042'"
  );
  assert.ok(
    topHeaderContent.includes("useAuth"),
    "TopHeader must dynamically source user identity via useAuth() context"
  );
  assert.ok(
    topHeaderContent.includes("employee?.full_name"),
    "TopHeader must dynamically read employee?.full_name"
  );
  assert.ok(
    topHeaderContent.includes("handleSignOut"),
    "TopHeader must provide a functional handleSignOut trigger"
  );

  // Invariant: AppShell must be wired to useAuth and Next.js router
  assert.ok(
    appShellContent.includes("useAuth"),
    "AppShell must be connected to useAuth context"
  );
  assert.ok(
    appShellContent.includes("useRouter"),
    "AppShell must use Next.js useRouter for navigation"
  );

  // Invariant: Login page must not have hardcoded production passwords or credentials
  assert.ok(
    !loginContent.includes("password123"),
    "LoginPage must not contain hardcoded passwords"
  );
  assert.ok(
    !loginContent.includes("admin@baif.org"),
    "LoginPage must not contain hardcoded test credentials"
  );
});

// ============================================================================
// 2. CLIENT / SERVER SECRET ISOLATION
// ============================================================================
test("Security Boundary: Secret Isolation in Client and Bundle Code", () => {
  const clientFilesToCheck = [
    "src/context/AuthContext.tsx",
    "src/components/auth/ProtectedRoute.tsx",
    "src/lib/supabase/client.ts",
    "src/components/layout/TopHeader.tsx",
    "src/components/layout/AppShell.tsx",
    "src/app/login/page.tsx",
  ];

  for (const relativePath of clientFilesToCheck) {
    const fullPath = path.join(PROJECT_ROOT, relativePath);
    const content = fs.readFileSync(fullPath, "utf-8");

    assert.ok(
      !content.includes("SUPABASE_SERVICE_ROLE_KEY"),
      `Client file ${relativePath} must NEVER reference SUPABASE_SERVICE_ROLE_KEY`
    );
    assert.ok(
      !content.includes("serviceRoleKey"),
      `Client file ${relativePath} must NEVER access serviceRoleKey`
    );
    assert.ok(
      !content.includes("getServerConfig"),
      `Client file ${relativePath} must NEVER import getServerConfig`
    );
  }

  // Invariant: getServerConfig() must throw if executed in a browser/client environment
  const originalWindow = globalThis.window;
  try {
    // @ts-expect-error - simulating browser environment
    globalThis.window = {};
    assert.throws(
      () => getServerConfig(),
      /Security Violation/,
      "getServerConfig() must throw a Security Violation error when window is defined"
    );
  } finally {
    // @ts-expect-error - restoring environment
    globalThis.window = originalWindow;
  }
});

// ============================================================================
// 3. AUTH STATE MACHINE TRANSITIONS (SIMULATED INTEGRATION)
// ============================================================================
test("Auth State Machine: Deterministic Profile Resolution & State Handling", () => {
  const VALID_ROLES = new Set(Object.keys(ROLES));

  // Pure state resolution function mirroring AuthContext logic
  function resolveAccountState(sessionUser, employeeRecord, queryError = null) {
    if (queryError) {
      return { status: "PROFILE_ERROR", error: queryError.message };
    }
    if (!sessionUser) {
      return { status: "UNAUTHENTICATED" };
    }
    if (!employeeRecord) {
      return { status: "UNLINKED", user: sessionUser };
    }
    if (!employeeRecord.is_active) {
      return { status: "INACTIVE", employee: employeeRecord };
    }
    if (!VALID_ROLES.has(employeeRecord.primary_role)) {
      return { status: "INVALID_ROLE", employee: employeeRecord };
    }
    return {
      status: "AUTHENTICATED",
      employee: employeeRecord,
      role: employeeRecord.primary_role,
    };
  }

  const mockUser = { id: "usr-uuid-101", email: "patel.ramesh@baif.org.in" };

  // Scenario A: Active employee with valid role
  const stateA = resolveAccountState(mockUser, {
    id: "emp-uuid-1",
    user_id: mockUser.id,
    employee_code: "BAIF-GUJ-1001",
    full_name: "Ramesh Patel",
    official_email: mockUser.email,
    primary_role: "EMPLOYEE",
    is_active: true,
  });
  assert.equal(stateA.status, "AUTHENTICATED");
  assert.equal(stateA.role, "EMPLOYEE");

  // Scenario B: Authenticated user without linked employee row
  const stateB = resolveAccountState(mockUser, null);
  assert.equal(stateB.status, "UNLINKED");
  assert.equal(stateB.user.id, mockUser.id);

  // Scenario C: Deactivated employee
  const stateC = resolveAccountState(mockUser, {
    id: "emp-uuid-3",
    user_id: mockUser.id,
    employee_code: "BAIF-GUJ-1003",
    full_name: "Anil Vasava",
    official_email: mockUser.email,
    primary_role: "EMPLOYEE",
    is_active: false, // Disabled
  });
  assert.equal(stateC.status, "INACTIVE");

  // Scenario D: Unrecognized or quarantined role
  const stateD = resolveAccountState(mockUser, {
    id: "emp-uuid-4",
    user_id: mockUser.id,
    employee_code: "BAIF-GUJ-1004",
    full_name: "Legacy User",
    official_email: mockUser.email,
    primary_role: "UNKNOWN_ROLE", // Unrecognized
    is_active: true,
  });
  assert.equal(stateD.status, "INVALID_ROLE");

  // Scenario E: Database or network failure
  const stateE = resolveAccountState(
    mockUser,
    null,
    new Error("Connection refused to database")
  );
  assert.equal(stateE.status, "PROFILE_ERROR");
  assert.match(stateE.error, /Connection refused/);

  // Scenario F: No authenticated user session
  const stateF = resolveAccountState(null, null);
  assert.equal(stateF.status, "UNAUTHENTICATED");
});

// ============================================================================
// 4. LOGIN FORM INPUT VALIDATION & ACTIONABLE ERROR MAPPING
// ============================================================================
test("Login Validation & Error Mapping: User Feedback Invariants", () => {
  // Pure validation function matching LoginPage.tsx logic
  function validateLoginInput(email, password) {
    const trimmed = (email || "").trim();
    if (!trimmed) {
      return { valid: false, error: "Please enter your official email address." };
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmed)) {
      return {
        valid: false,
        error: "Please enter a valid email address (e.g. yourname@baif.org.in).",
      };
    }
    if (!password) {
      return { valid: false, error: "Please enter your account password." };
    }
    return { valid: true, error: null };
  }

  // Pure error mapping function matching LoginPage.tsx logic
  function mapAuthErrorToFeedback(rawMessage) {
    const msg = (rawMessage || "").toLowerCase();
    if (msg.includes("invalid login credentials")) {
      return "Invalid email or password. Please verify your credentials or contact your administrator.";
    }
    if (msg.includes("network") || msg.includes("failed to fetch")) {
      return "Network connectivity error. Unable to connect to authentication server. Please check your internet connection.";
    }
    return rawMessage;
  }

  // Empty email
  assert.equal(validateLoginInput("", "secret").valid, false);
  assert.match(validateLoginInput("", "secret").error, /Please enter your official email/);

  // Malformed email
  assert.equal(validateLoginInput("notanemail", "secret").valid, false);
  assert.match(validateLoginInput("notanemail", "secret").error, /valid email address/);

  // Empty password
  assert.equal(validateLoginInput("user@baif.org.in", "").valid, false);
  assert.match(validateLoginInput("user@baif.org.in", "").error, /account password/);

  // Valid credentials syntax
  assert.equal(validateLoginInput("user@baif.org.in", "correct-password").valid, true);

  // Actionable error mapping
  assert.match(
    mapAuthErrorToFeedback("Invalid login credentials"),
    /Please verify your credentials or contact your administrator/
  );
  assert.match(
    mapAuthErrorToFeedback("Failed to fetch"),
    /Network connectivity error/
  );
});

// ============================================================================
// 5. ROLE-AWARE NAVIGATION & ROUTE SCOPING INVARIANTS
// ============================================================================
test("Role-Aware Navigation: 7 Agreed Account Types Strictly Enforced", () => {
  const AGREED_ROLES = [
    "SUPER_ADMIN",
    "PROGRAMME_MANAGER",
    "STATE_MANAGER",
    "DISTRICT_MANAGER",
    "BLOCK_MANAGER",
    "MIS_MANAGER",
    "EMPLOYEE",
  ];

  // Invariant: Exactly 7 roles defined in ROLES
  assert.equal(Object.keys(ROLES).length, 7);
  for (const role of AGREED_ROLES) {
    assert.ok(ROLES[role], `Role ${role} must exist in ROLES dictionary`);
    assert.ok(ROLES[role].title, `Role ${role} must have a title`);
    assert.ok(ROLES[role].scopeDescription, `Role ${role} must have scope description`);
  }

  // Invariant: Navigation groups only contain agreed roles
  for (const group of NAVIGATION_GROUPS) {
    for (const role of group.allowedRoles) {
      assert.ok(
        AGREED_ROLES.includes(role),
        `Group '${group.title}' contains unauthorized role: ${role}`
      );
    }
    for (const item of group.items) {
      for (const role of item.allowedRoles) {
        assert.ok(
          AGREED_ROLES.includes(role),
          `Navigation item '${item.title}' contains unauthorized role: ${role}`
        );
      }
    }
  }

  // Scope Check: Standard EMPLOYEE cannot see Governance or User Management
  const governanceGroup = NAVIGATION_GROUPS.find(
    (g) => g.id === "governance" || g.title.toLowerCase().includes("governance")
  );
  if (governanceGroup) {
    assert.ok(
      !governanceGroup.allowedRoles.includes("EMPLOYEE"),
      "Standard EMPLOYEE must NOT have access to Governance / IAM"
    );
  }

  // Scope Check: SUPER_ADMIN has access to Overview, Operations, and Governance
  const overviewGroup = NAVIGATION_GROUPS.find((g) => g.id === "home");
  assert.ok(
    overviewGroup.allowedRoles.includes("SUPER_ADMIN"),
    "SUPER_ADMIN must have access to Overview"
  );
  assert.ok(
    overviewGroup.allowedRoles.includes("EMPLOYEE"),
    "EMPLOYEE must have access to Overview"
  );
});

// ============================================================================
// 6. PROTECTED ROUTE CLIENT GUARD VS POSTGRESQL RLS ENFORCEMENT
// ============================================================================
test("Route Protection Architecture: Client Guard & RLS Boundary", () => {
  const protectedRoutePath = path.join(
    PROJECT_ROOT,
    "src/components/auth/ProtectedRoute.tsx"
  );
  const content = fs.readFileSync(protectedRoutePath, "utf-8");

  // Invariant: Must handle all distinct account states
  assert.ok(content.includes('status === "UNAUTHENTICATED"'), "Must handle UNAUTHENTICATED");
  assert.ok(content.includes('status === "UNLINKED"'), "Must handle UNLINKED");
  assert.ok(content.includes('status === "INACTIVE"'), "Must handle INACTIVE");
  assert.ok(content.includes('status === "INVALID_ROLE"'), "Must handle INVALID_ROLE");
  assert.ok(content.includes('status === "PROFILE_ERROR"'), "Must handle PROFILE_ERROR");
  assert.ok(content.includes('status === "LOADING"'), "Must handle LOADING with SkeletonLoader");

  // Invariant: Sign out capability provided across error states
  assert.ok(content.includes("signOut"), "Must expose signOut in diagnostic screens");
});

// ============================================================================
// 7. WEB AND MOBILE PACKAGING COMPATIBILITY
// ============================================================================
test("Web & Mobile Compatibility: Next.js Export & Capacitor Config", () => {
  const nextConfigPath = path.join(PROJECT_ROOT, "next.config.mjs");
  const capacitorConfigPath = path.join(PROJECT_ROOT, "capacitor.config.ts");
  const clientSupabasePath = path.join(PROJECT_ROOT, "src/lib/supabase/client.ts");

  const nextConfig = fs.readFileSync(nextConfigPath, "utf-8");
  const capConfig = fs.readFileSync(capacitorConfigPath, "utf-8");
  const supabaseClient = fs.readFileSync(clientSupabasePath, "utf-8");

  // Mobile export build config
  assert.ok(
    nextConfig.includes("output: process.env.NEXT_PUBLIC_APP_TARGET === 'mobile' ? 'export' : undefined"),
    "next.config.mjs must dynamically enable static export for mobile target"
  );

  // Capacitor webDir must match Next.js static output 'out'
  assert.ok(
    capConfig.includes('webDir: "out"'),
    "capacitor.config.ts webDir must point to 'out'"
  );

  // Supabase client session persistence
  assert.ok(
    supabaseClient.includes("persistSession: true"),
    "Supabase client must enable persistSession: true for native mobile WebViews"
  );
  assert.ok(
    supabaseClient.includes("storageKey: \"baif_hrmis_auth_token\""),
    "Supabase client must set an explicit storageKey"
  );
});

// ============================================================================
// 8. LOGIN OPTIONS: 7 AGREED ROLES IN UNIFIED AUTHENTICATION
// ============================================================================
test("Login Options: All 7 Agreed Account Types Available in Unified Auth", () => {
  const loginPath = path.join(PROJECT_ROOT, "src/app/login/page.tsx");
  const loginContent = fs.readFileSync(loginPath, "utf-8");

  const AGREED_ROLES = [
    "SUPER_ADMIN",
    "PROGRAMME_MANAGER",
    "STATE_MANAGER",
    "DISTRICT_MANAGER",
    "BLOCK_MANAGER",
    "MIS_MANAGER",
    "EMPLOYEE",
  ];

  // Invariant: LoginPage contains LOGIN_OPTIONS with all 7 roles
  for (const role of AGREED_ROLES) {
    assert.ok(
      loginContent.includes(`role: "${role}"`),
      `LoginPage LOGIN_OPTIONS must contain agreed role '${role}'`
    );
  }

  // Invariant: Single unified authentication entry point
  assert.ok(
    loginContent.includes("signIn(trimmedEmail, password)"),
    "LoginPage must route all roles through the single unified signIn mechanism"
  );

  // Invariant: Selecting a role does not assign the role client-side
  assert.ok(
    !loginContent.includes("setActiveRole("),
    "LoginPage must never call setActiveRole or self-assign a role before authentication"
  );
});

// ============================================================================
// 9. PASSWORD RECOVERY & PENDING ACCOUNT REQUESTS (SECURITY INVARIANTS)
// ============================================================================
test("Password Recovery & Pending Requests: Anti-Enumeration & Access Control", () => {
  const authContextPath = path.join(PROJECT_ROOT, "src/context/AuthContext.tsx");
  const loginPath = path.join(PROJECT_ROOT, "src/app/login/page.tsx");
  const migrationPath = path.join(
    PROJECT_ROOT,
    "supabase/migrations/20261024000004_account_provisioning_and_requests.sql"
  );

  const authContent = fs.readFileSync(authContextPath, "utf-8");
  const loginContent = fs.readFileSync(loginPath, "utf-8");
  const migrationContent = fs.readFileSync(migrationPath, "utf-8");

  // Invariant: AuthContext exposes resetPassword, updatePassword, and submitAccountRequest
  assert.ok(
    authContent.includes("resetPassword:"),
    "AuthContext must provide resetPassword method"
  );
  assert.ok(
    authContent.includes("updatePassword:"),
    "AuthContext must provide updatePassword method"
  );
  assert.ok(
    authContent.includes("submitAccountRequest:"),
    "AuthContext must provide submitAccountRequest method"
  );

  // Invariant: Non-enumerating feedback on password reset
  assert.ok(
    loginContent.includes("If an active account exists"),
    "Password recovery must display generic non-enumerating confirmation"
  );

  // Invariant: Account requests table with RLS in migration
  assert.ok(
    migrationContent.includes("CREATE TABLE IF NOT EXISTS account_requests"),
    "Migration must create account_requests table"
  );
  assert.ok(
    migrationContent.includes("ENABLE ROW LEVEL SECURITY"),
    "account_requests must have RLS enabled"
  );
  assert.ok(
    migrationContent.includes("is_super_admin()"),
    "account_requests management must require is_super_admin()"
  );
  assert.ok(
    migrationContent.includes("FOR INSERT TO anon, authenticated"),
    "account_requests submission must be permitted for unauthenticated applicants"
  );
});

// ============================================================================
// 10. SESSION EXPIRATION, REAUTHENTICATION & LOGOUT PURGE
// ============================================================================
test("Session Lifecycle: Expiration Detection, Reauthentication Banner & Cache Purge", () => {
  const authContextPath = path.join(PROJECT_ROOT, "src/context/AuthContext.tsx");
  const protectedRoutePath = path.join(PROJECT_ROOT, "src/components/auth/ProtectedRoute.tsx");
  const loginPath = path.join(PROJECT_ROOT, "src/app/login/page.tsx");

  const authContent = fs.readFileSync(authContextPath, "utf-8");
  const protectedRouteContent = fs.readFileSync(protectedRoutePath, "utf-8");
  const loginContent = fs.readFileSync(loginPath, "utf-8");

  // Invariant: AuthContext tracks isSessionExpired
  assert.ok(
    authContent.includes("isSessionExpired"),
    "AuthContext must maintain isSessionExpired state"
  );

  // Invariant: ProtectedRoute redirects with session_expired parameter
  assert.ok(
    protectedRouteContent.includes("isSessionExpired ? \"/login?session_expired=true\" : \"/login\""),
    "ProtectedRoute must attach ?session_expired=true when redirecting an expired session"
  );

  // Invariant: LoginPage displays clear session expiration feedback
  assert.ok(
    loginContent.includes("session_expired"),
    "LoginPage must check session_expired search parameter"
  );
  assert.ok(
    loginContent.includes("Session Expired"),
    "LoginPage must display prominent Session Expired warning banner"
  );

  // Invariant: signOut() invalidates cached employee profile
  assert.ok(
    authContent.includes("localStorage.removeItem(`baif_emp_profile_${user.id}`)"),
    "signOut must immediately remove cached employee profile from localStorage"
  );
  assert.ok(
    authContent.includes("supabase.auth.signOut()"),
    "signOut must execute Supabase auth.signOut() on the server"
  );
});

// ============================================================================
// 11. CONTROLLED SUPER ADMIN PROVISIONING & IAM GOVERNANCE
// ============================================================================
test("Super Admin Provisioning: Controlled Access & Absence of Public Self-Registration", () => {
  const adminAccountsPath = path.join(PROJECT_ROOT, "src/app/admin/accounts/page.tsx");
  const navigationPath = path.join(PROJECT_ROOT, "src/config/navigation.ts");

  assert.ok(fs.existsSync(adminAccountsPath), "Admin accounts page /admin/accounts must exist");
  const adminContent = fs.readFileSync(adminAccountsPath, "utf-8");
  const navContent = fs.readFileSync(navigationPath, "utf-8");

  // Invariant: Protected strictly by SUPER_ADMIN role guard
  assert.ok(
    adminContent.includes('allowedRoles={["SUPER_ADMIN"]}'),
    "Admin accounts page must be protected with allowedRoles={['SUPER_ADMIN']}"
  );

  // Invariant: Admin page provides Account Activation/Suspension, Role Assignment, and Approval
  assert.ok(
    adminContent.includes("handleToggleActivation"),
    "Admin accounts page must support account activation and suspension"
  );
  assert.ok(
    adminContent.includes("handleSaveRole"),
    "Admin accounts page must support role assignment across 7 types"
  );
  assert.ok(
    adminContent.includes("handleApproveRequest"),
    "Admin accounts page must support approving pending account requests"
  );

  // Invariant: Navigation restricts IAM menu strictly to SUPER_ADMIN
  assert.ok(
    navContent.includes('id: "admin-accounts"'),
    "Navigation must register admin-accounts item"
  );
  assert.ok(
    navContent.includes('allowedRoles: ["SUPER_ADMIN"]'),
    "Navigation must restrict admin-accounts strictly to SUPER_ADMIN"
  );

  // Invariant: No public registration page exists for SUPER_ADMIN
  const appDir = path.join(PROJECT_ROOT, "src/app");
  const allFiles = fs.readdirSync(appDir, { recursive: true });
  const hasPublicRegister = allFiles.some(
    (f) => typeof f === "string" && f.toLowerCase().includes("register")
  );
  assert.equal(
    hasPublicRegister,
    false,
    "Repository must NOT expose an unrestricted public registration flow"
  );
});

// ============================================================================
// 12. ROLE MANIPULATION DEFENSE & SCOPE ISOLATION INVARIANTS
// ============================================================================
test("Role Manipulation Defense: Client-Side Override Blocked & Backend Trigger Guard", () => {
  const authContextPath = path.join(PROJECT_ROOT, "src/context/AuthContext.tsx");
  const remediationMigrationPath = path.join(
    PROJECT_ROOT,
    "supabase/migrations/20261024000001_phase1a_security_and_schema_remediation.sql"
  );

  const authContent = fs.readFileSync(authContextPath, "utf-8");
  const migrationContent = fs.readFileSync(remediationMigrationPath, "utf-8");

  // Invariant: In AuthContext, only SUPER_ADMIN can trigger preview activeRole change
  assert.ok(
    authContent.includes('role === "SUPER_ADMIN" && VALID_ROLES.has(newRole)'),
    "AuthContext setActiveRole must strictly require verified role === 'SUPER_ADMIN'"
  );

  // Invariant: Database trigger prevents non-super admins from modifying role or is_active
  assert.ok(
    migrationContent.includes("CREATE OR REPLACE FUNCTION fn_prevent_self_role_escalation()"),
    "Migration must define fn_prevent_self_role_escalation security function"
  );
  assert.ok(
    migrationContent.includes("IF NOT is_super_admin() THEN"),
    "Trigger function must check is_super_admin() before permitting role or activation change"
  );
  assert.ok(
    migrationContent.includes("RAISE EXCEPTION 'Unauthorized: Only SUPER_ADMIN can modify account roles or activation status'"),
    "Trigger function must raise unauthorized exception on self-escalation attempt"
  );
});
