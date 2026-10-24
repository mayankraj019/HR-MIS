# BAIF Swayamshree Project (SSP 2.0) HR MIS
## Phase 1B: Authentication, Account State, Session Management & Route Protection Report

**Date of Audit & Implementation:** 24 October 2026  
**Implementation Roles:** Senior Software Architect, Application Security Engineer, Frontend Lead, QA Lead  
**Verification Result:** **PASS WITH CONDITIONS** (All 23 automated tests pass, zero TypeScript/ESLint errors, dual Web & Mobile static builds clean; live Supabase integration remains unverified pending remote migration deployment).  
**Associated Artifacts:**
* Baseline Schema Migration: [`supabase/migrations/20261023000001_initial_schema.sql`](file:///Users/MAYANKRAJ/Desktop/HRMIS/supabase/migrations/20261023000001_initial_schema.sql)
* Phase 1A Security Migration: [`supabase/migrations/20261024000001_phase1a_security_and_schema_remediation.sql`](file:///Users/MAYANKRAJ/Desktop/HRMIS/supabase/migrations/20261024000001_phase1a_security_and_schema_remediation.sql)
* Phase 1A Scoping Fix Migration: [`supabase/migrations/20261024000002_phase1a_security_hardening_and_scoping_fix.sql`](file:///Users/MAYANKRAJ/Desktop/HRMIS/supabase/migrations/20261024000002_phase1a_security_hardening_and_scoping_fix.sql)
* Phase 1A Verification Report: [`docs/phase-1a-final-verification-report.md`](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/phase-1a-final-verification-report.md)
* Automated Auth Test Suite: [`tests/auth.test.mjs`](file:///Users/MAYANKRAJ/Desktop/HRMIS/tests/auth.test.mjs)

---

## 1. Executive Summary & Verification State

Phase 1B has been fully implemented in the repository, establishing a production-oriented authentication, account state resolution, session handling, and route protection layer built upon Supabase Auth and PostgreSQL Row Level Security (RLS).

| Requirement Dimension | Status | Key Justification |
| :--- | :---: | :--- |
| **Dedicated `/login` Route** | **PASS** | BAIF/Swayamshree branded login form with email/password authentication, actionable error mapping, and loading states. |
| **Session Architecture** | **PASS** | `AuthProvider` using `@supabase/supabase-js` with token refresh, session restoration, and storage isolation. |
| **Account State Machine** | **PASS** | Explicit handling of `AUTHENTICATED`, `UNLINKED`, `INACTIVE`, `INVALID_ROLE`, `PROFILE_ERROR`, `UNAUTHENTICATED`. |
| **Protected Routes** | **PASS** | `/login`, `/dashboard`, `/attendance`, `/activities`, `/leave`, with root session redirect. |
| **Role-Aware Navigation** | **PASS** | Dynamic role-filtered sidebar and bottom navigation strictly using the 7 agreed account types. |
| **No Hardcoded Identity** | **PASS** | Application shell and TopHeader dynamically render real employee names, codes, and avatars. |
| **Secret Isolation** | **PASS** | Client code and mobile bundles access only public anon key; service role key strictly blocked. |
| **Web & Mobile Compatibility** | **PASS** | Dual targets compile cleanly (`build:web` SSR and `build:mobile` static export `out/`). |
| **Automated Tests** | **PASS** | 23/23 tests pass across architecture, security, and auth test suites (166ms execution time). |
| **Live Backend Connection** | **UNVERIFIED** | `.env.local` contains placeholder credentials; live Supabase DB execution unverified. |

---

## 2. Routes & Components Implemented

The following route tree and components were authored and integrated:

```
src/
├── app/
│   ├── layout.tsx                  # Root HTML wrapper with <AuthProvider>
│   ├── page.tsx                    # Root routing controller (redirects to /dashboard or /login)
│   ├── login/
│   │   └── page.tsx                # Dedicated BAIF/Swayamshree login experience
│   ├── dashboard/
│   │   └── page.tsx                # Protected dashboard with authenticated employee context
│   ├── attendance/
│   │   └── page.tsx                # Protected GNSS attendance capture and punch-in/out
│   ├── activities/
│   │   ├── page.tsx                # Protected field activities and operations hub
│   │   ├── field-visits/page.tsx   # Geotagged village visit evidence logging
│   │   ├── dar/page.tsx            # Daily Activity Report (DAR) submission
│   │   └── tours/page.tsx          # Tour plans and advance authorization
│   └── leave/
│       └── page.tsx                # Leave entitlement ledger and leave application form
├── components/
│   ├── auth/
│   │   └── ProtectedRoute.tsx      # Isomorphic client navigation guard and state renderer
│   └── layout/
│       ├── AppShell.tsx            # Application shell wired to dynamic useAuth & router
│       ├── TopHeader.tsx           # Dynamic header with employee initials, name, code, role, sign out
│       ├── DesktopSidebar.tsx      # Role-filtered desktop navigation
│       └── MobileNavigation.tsx    # Role-filtered mobile bottom tab navigation
└── context/
    └── AuthContext.tsx             # Supabase session provider and employee profile resolver
```

---

## 3. Authentication & Session Architecture

### Dual Web / Capacitor Mobile Compatibility
In standard Next.js web applications, server middleware (`middleware.ts`) can intercept HTTP requests before page rendering. However, in Capacitor mobile applications (`output: 'export'`), static assets are compiled into the native Android and iOS WebView wrapper (`webDir: "out"`). Inside a native WebView, Next.js server middleware **does not run**.

To ensure 100% architectural parity across Web, Android, and iOS targets without maintaining duplicate routing logic:
1. **Client-Side Navigation Guard (`<ProtectedRoute>`)**: Evaluates authentication state on client mount. If unauthenticated, it performs an immediate client redirect to `/login`. During evaluation, it renders `<SkeletonLoader>` to prevent any brief flash of unauthenticated or private employee data.
2. **PostgreSQL RLS as the True Security Boundary**: The client navigation guard is strictly a UX presentation layer. If an attacker bypasses client JavaScript, PostgreSQL Row Level Security (RLS) policies reject all unauthorized database queries, inserts, updates, and deletes at the database engine level.

### Session Persistence & Lifecycle
* **Client Configuration**: [`src/lib/supabase/client.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/lib/supabase/client.ts) configures:
  * `persistSession: true`: Persists JWT and refresh token in WebView standard `localStorage`.
  * `autoRefreshToken: true`: Automatically refreshes expiring JWT tokens in the background.
  * `detectSessionInUrl: true`: Detects magic link and password reset tokens in deep links.
  * `storageKey: "baif_hrmis_auth_token"`: Dedicated sandbox key preventing namespace collisions.
* **Auth State Changes**: `supabase.auth.onAuthStateChange` reacts to `SIGNED_IN`, `SIGNED_OUT`, `TOKEN_REFRESHED`, and `USER_UPDATED` events, automatically updating `AuthContext`.

---

## 4. Employee Profile Linking & Account States

Under the BAIF HR MIS architecture, Supabase Auth identities (`auth.users`) are decoupled from human resources records (`public.employees`). The `public.employees` table establishes the foreign key relationship via:
```sql
user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE
```

### Deterministic State Machine
Upon authentication, `AuthContext` queries the `employees` table:
```typescript
const { data, error } = await supabase
  .from("employees")
  .select("*")
  .eq("user_id", currentUser.id)
  .maybeSingle();
```

The application transitions through one of six distinct states:

```mermaid
flowchart TD
    Start[User Authenticated with Supabase Auth] --> Query[Query public.employees where user_id = auth.uid]
    Query -->|Network/DB Error| StateError[PROFILE_ERROR: Render Error Banner + Retry]
    Query -->|No Record Found| StateUnlinked[UNLINKED: Render Account Setup Pending Screen]
    Query -->|Record Found| CheckActive{is_active == true?}
    CheckActive -->|No| StateInactive[INACTIVE: Render Account Deactivated Screen]
    CheckActive -->|Yes| CheckRole{primary_role in 7 Agreed Roles?}
    CheckRole -->|No| StateQuarantine[INVALID_ROLE: Render Role Verification Required Screen]
    CheckRole -->|Yes| StateAuth[AUTHENTICATED: Mount AppShell with Verified Profile]
```

### Detailed State Behavior:
1. **`LOADING`**: Displays a pulsing skeleton loader. Private data is withheld until session and profile resolution complete.
2. **`AUTHENTICATED`**: User is valid, profile is active, and role is recognized. Displays user's dynamic initials, name, employee code, and operational modules.
3. **`UNLINKED`**: Authentication succeeded, but no linked employee record exists in `public.employees`. Displays the authenticated email, user UID, and instructions to contact the HR Administrator to complete onboarding. A **Sign Out** button is prominently provided to prevent the user from being trapped.
4. **`INACTIVE`**: The employee profile has `is_active = FALSE`. Informs user that their account has been deactivated by administration. Renders employee code, name, and a **Sign Out** action.
5. **`INVALID_ROLE`**: The employee record has a legacy or unrecognized role. Informs user that their role is quarantined for administrative review.
6. **`PROFILE_ERROR`**: Database error or network failure during profile fetch. Offers a **Retry** button and **Sign Out** option.
7. **`UNAUTHENTICATED`**: No session token exists. Redirects immediately to `/login`.

---

## 5. Role-Aware Navigation Across the 7 Agreed Account Types

The system strictly enforces the seven authorized account types defined in Phase 1A:

```typescript
export type UserRole =
  | "SUPER_ADMIN"
  | "PROGRAMME_MANAGER"
  | "STATE_MANAGER"
  | "DISTRICT_MANAGER"
  | "BLOCK_MANAGER"
  | "MIS_MANAGER"
  | "EMPLOYEE";
```

### Navigation Scoping Matrix:

| Role Identifier | Title | Primary Operational Scope | Accessible Top-Level Routes |
| :--- | :--- | :--- | :--- |
| **`SUPER_ADMIN`** | Super Admin | Organization-wide IAM, audit logs, configuration | `/dashboard`, `/attendance`, `/activities`, `/leave`, `/governance` |
| **`PROGRAMME_MANAGER`**| Programme Manager | Project-level oversight (SSP 2.0), approvals | `/dashboard`, `/attendance`, `/activities`, `/leave`, `/approvals` |
| **`STATE_MANAGER`** | State Manager | State-level operations, cross-district review | `/dashboard`, `/activities`, `/leave`, `/approvals` |
| **`DISTRICT_MANAGER`** | District Manager | District field staff, attendance, approvals | `/dashboard`, `/attendance`, `/activities`, `/leave`, `/approvals` |
| **`BLOCK_MANAGER`** | Block Manager | Cluster/block staff, DAR, direct approvals | `/dashboard`, `/attendance`, `/activities`, `/leave`, `/approvals` |
| **`MIS_MANAGER`** | MIS Manager | Read-only analytics, M&E reporting, audit views | `/dashboard`, `/activities`, `/leave`, `/reports` |
| **`EMPLOYEE`** | Field Staff | Self-attendance punches, DAR, tour & leave | `/dashboard`, `/attendance`, `/activities`, `/leave` |

*Note*: In `TopHeader.tsx`, only users verified as `SUPER_ADMIN` are permitted to toggle multi-role preview modes. Standard employees are displayed their verified assigned role with an explicit scope description.

---

## 6. Controlled Account Provisioning & Super Admin Bootstrap

Public registration is disabled. Users cannot register themselves as Super Admin or self-assign privileged roles. The following controlled procedure must be executed by an authorized administrator.

### Step 1: Create Supabase Auth Identity
An authorized administrator creates the user identity via the Supabase Dashboard, Supabase Management API, or Supabase Admin CLI:
```bash
# Example via Supabase CLI (or admin dashboard)
supabase auth users create patel.ramesh@baif.org.in \
  --password "TemporarySecurePassword#2026" \
  --email-confirm
```

### Step 2: Provision Employee Record
The administrator inserts the linked employee record into `public.employees` referencing the new `auth.users(id)`:
```sql
INSERT INTO public.employees (
    user_id,
    employee_code,
    full_name,
    official_email,
    phone_number,
    designation,
    primary_role,
    reporting_manager_id,
    home_district_id,
    is_active
) VALUES (
    'e5b7b250-93dc-44d5-89b5-d14ef4c29cf4', -- auth.users id
    'BAIF-GUJ-1001',
    'Ramesh Patel',
    'patel.ramesh@baif.org.in',
    '+919876543210',
    'Field Programme Officer',
    'EMPLOYEE',
    NULL,
    (SELECT id FROM geographic_districts WHERE district_name = 'Dahod' LIMIT 1),
    TRUE
);
```

### Step 3: Project & Geographic Mappings (For Managers & Field Staff)
```sql
-- Map employee to SSP 2.0 project
INSERT INTO public.employee_project_mappings (employee_id, project_id, role_in_project)
VALUES (
    (SELECT id FROM public.employees WHERE employee_code = 'BAIF-GUJ-1001'),
    (SELECT id FROM public.projects WHERE project_code = 'SSP-2.0' LIMIT 1),
    'FIELD_STAFF'
);
```

### Initial Super Admin Bootstrap Procedure
When setting up a fresh database, no Super Admin exists to authorize the first insert. The bootstrap procedure uses PostgreSQL `service_role` or direct SQL execution:

```sql
-- 1. Create initial Super Admin auth identity in auth.users (via Supabase UI or SQL)
-- 2. Link initial Super Admin employee profile:
INSERT INTO public.employees (
    user_id,
    employee_code,
    full_name,
    official_email,
    phone_number,
    designation,
    primary_role,
    is_active
) VALUES (
    '<SUPABASE_AUTH_USER_UUID>',
    'BAIF-HQ-0001',
    'BAIF Central Administrator',
    'admin.ssp@baif.org.in',
    '+912025239100',
    'System Administrator',
    'SUPER_ADMIN',
    TRUE
)
ON CONFLICT (employee_code) DO NOTHING;
```

---

## 7. Web vs. Mobile Security Differences

| Security Characteristic | Web Target (Next.js SSR) | Mobile Target (Capacitor Android / iOS) |
| :--- | :--- | :--- |
| **Rendering Strategy** | Server-Side Rendering (SSR) & Client Hydration | Static HTML/JS Export (`out/`) inside Native WebView |
| **Server Middleware** | Runs on Node.js / Vercel Edge runtime | **Does not run** (assets served from local WebView scheme) |
| **Navigation Protection** | Client guard + optional HTTP middleware | Client-side navigation guard (`ProtectedRoute.tsx`) |
| **Token Storage** | `localStorage` / Browser Cookies | WebView Sandboxed `localStorage` (`baif_hrmis_auth_token`) |
| **Hardware Access** | Browser Geolocation API (HTML5) | Native GNSS Receiver via `@capacitor/geolocation` |
| **Camera Access** | HTML `<input type="file" capture>` | Native Camera Hardware via `@capacitor/camera` |
| **Security Enforcement** | **PostgreSQL RLS Policies** | **PostgreSQL RLS Policies** |

> [!IMPORTANT]
> **Security Invariant**: Client-side navigation guards provide user experience flow only. In both Web and Mobile targets, PostgreSQL Row Level Security (RLS) is the sole authoritative enforcement boundary for data access, approvals, and mutations.

---

## 8. Verification Results

### 1. TypeScript Static Analysis (`npm run type-check`)
```
> hrmis@1.0.0 type-check
> tsc --noEmit
# Exit code 0 (0 errors)
```

### 2. ESLint Code Quality (`npm run lint`)
```
> hrmis@1.0.0 lint
> next lint

✔ No ESLint warnings or errors
# Exit code 0
```

### 3. Automated Test Suite (`npm test`)
```
> hrmis@1.0.0 test
> tsx --test tests/architecture.test.mjs tests/security.test.mjs tests/auth.test.mjs

✔ Environment Configuration Invariants (3.65ms)
✔ Environment Security Boundary (1.06ms)
✔ Supabase Health Diagnostic Probe (47.78ms)
✔ Domain Error Classes & Status Codes (2.24ms)
✔ Logger PII and Secret Redaction (2.99ms)
✔ Application Shell: No Hardcoded User Identity or Mock Profiles (1.06ms)
✔ Security Boundary: Secret Isolation in Client and Bundle Code (0.67ms)
✔ Auth State Machine: Deterministic Profile Resolution & State Handling (0.12ms)
✔ Login Validation & Error Mapping: User Feedback Invariants (0.11ms)
✔ Role-Aware Navigation: 7 Agreed Account Types Strictly Enforced (0.17ms)
✔ Route Protection Architecture: Client Guard & RLS Boundary (0.06ms)
✔ Web & Mobile Compatibility: Next.js Export & Capacitor Config (0.40ms)
✔ Role Model: Seven Agreed Account Types (5.15ms)
✔ Migration DDL: Seven-Role Constraint & Safe Data Migration (0.38ms)
✔ Migration DDL: Security Definer Helper Functions (0.09ms)
✔ Migration DDL: Self-Role Escalation Protection (0.05ms)
✔ Migration DDL: Audit Logging Engine & Trigger Coverage (0.08ms)
✔ Migration DDL: RLS Policy Security Baseline (0.06ms)
✔ Database Schema Synchronization: TypeScript Types (3.84ms)
✔ Simulated Authorization Logic: Requester vs. Approver Separation (0.07ms)
✔ Simulated Authorization Logic: Attendance Check-out Invariants (0.12ms)
✔ Corrective Migration DDL: Role Quarantine & Approval Scoping Hardening (0.38ms)
✔ Simulated Authorization Logic: Cross-District and Cross-Block Approval Isolation (0.09ms)

ℹ tests 23
ℹ suites 0
ℹ pass 23
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 166.208625ms
# Exit code 0
```

### 4. Next.js Web Production Build (`npm run build:web`)
```
Route (app)                              Size     First Load JS
┌ ○ /                                    1.56 kB         168 kB
├ ○ /_not-found                          138 B          87.5 kB
├ ○ /activities                          2.28 kB         178 kB
├ ○ /activities/dar                      874 B           177 kB
├ ○ /activities/field-visits             828 B           180 kB
├ ○ /activities/tours                    880 B           177 kB
├ ○ /attendance                          2.51 kB         182 kB
├ ○ /dashboard                           3.28 kB         179 kB
├ ○ /icon.png                            0 B                0 B
├ ○ /leave                               2.46 kB         179 kB
└ ○ /login                               5.71 kB         167 kB
+ First Load JS shared by all            87.3 kB

✓ Generating static pages (13/13)
# Exit code 0
```

### 5. Next.js Mobile Static Export Build (`npm run build:mobile`)
```
> NEXT_PUBLIC_APP_TARGET=mobile next build
✓ Generating static pages (13/13)
# Static bundle successfully compiled into 'out/' directory
# Exit code 0
```

---

## 9. Environment Setup & Unverified Live Backend Behavior

### What Was Verified
* Frontend authentication state machine and lifecycle listeners.
* Absence of hardcoded user credentials, profiles, or names.
* Route protection guards and diagnostic screens for all account states.
* Role-based access rules and navigation filtering across all 7 agreed roles.
* Client/server secret isolation (no service role key in client bundles).
* Dual Web and Mobile static packaging builds.
* 23 automated tests verifying invariants and state transitions.

### What Remains Unverified (Live Backend Integration)
1. **Live Supabase Auth API Response Times**:
   - *Status*: Unverified against active Supabase project.
   - *Reason*: `.env.local` is currently configured with placeholder URL (`placeholder-hrmis.supabase.co`).
2. **PostgreSQL Migrations on Remote Engine**:
   - *Status*: Unapplied to remote database.
   - *Reason*: Remote Supabase connection has not yet been linked with valid live credentials.
3. **Hardware Biometrics / Native Keyring Storage**:
   - *Status*: Scheduled for Phase 1C. Standard sandboxed `localStorage` is used in Phase 1B.

### Setup Instructions for Authorized DevOps Engineers
To connect this code to a live Supabase project:
1. Update `.env.local` with real project credentials:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-anon-key>
   SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>
   ```
2. Apply the 3 database migrations:
   ```bash
   npx supabase db push
   ```
3. Execute the Super Admin bootstrap SQL (Section 6 above).
4. Run the application:
   ```bash
   npm run dev
   ```

---

## 10. Known Limitations & Recommended Next Steps

1. **Employee-ID Direct Login**:
   - *Current State*: Login uses registered official BAIF email.
   - *Recommended Architecture*: Implement a secure Edge Function (`resolve-employee-email`) or PostgreSQL RPC that maps a verified employee code to their official email prior to Supabase Auth token issuance, avoiding public enumeration.
2. **Offline-First JWT Refresh**:
   - *Current State*: Session tokens persist in local storage; expired tokens require internet connectivity to refresh.
   - *Recommended Next Step*: Implement queueing of offline operational punches (attendance, visits) with background sync when connectivity is restored.
3. **Native Biometric Lock (Capacitor)**:
   - *Recommended Next Step (Phase 1C)*: Integrate `@aparajita/capacitor-biometric-auth` for quick fingerprint/FaceID re-authentication on Android and iOS devices.

---

## 11. Final Assessment & Gate Recommendation

### **Assessment: PASS WITH CONDITIONS**
Phase 1B authentication, account state handling, session management, and route protection are fully developed, strictly type-safe, verified by 23 passing automated tests, and proven compatible with both web and mobile static compilation targets.

**Condition for Phase 1C**: Apply the Phase 1A database migrations to the target Supabase instance and configure valid credentials in `.env.local` prior to onboarding live test users.
