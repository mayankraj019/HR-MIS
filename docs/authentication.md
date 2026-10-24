# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
## Authentication Architecture & Session Management Foundation

---

### 1. Executive Summary & Core Philosophy

The BAIF Swayamshree Project 2.0 HR MIS enforces a **unified, server-authoritative authentication and identity governance architecture**. The platform operates seamlessly across Desktop Web, Tablets, and Native Mobile (Android & iOS via Capacitor), utilizing Supabase Auth for cryptographic session management and PostgreSQL Row Level Security (RLS) for data authorization.

#### Core Architectural Invariants:
1. **Single Authentication Gateway**: All users, regardless of rank or operational scope, authenticate through a single, consistent mechanism (`supabase.auth.signInWithPassword`). There are no bifurcated login portals or unverified backdoors.
2. **Server-Authoritative Identity**: The client application *never* dictates its own role, permissions, or scope. Upon authentication, the user's verified identity is resolved by querying `public.employees` where `user_id = auth.uid()`.
3. **Defense-in-Depth**: Client-side route guards (`ProtectedRoute.tsx`) serve strictly as ergonomic navigation controllers. Hard security boundaries are enforced exclusively inside PostgreSQL via Row Level Security (RLS), security-definer helper functions, and database triggers.
4. **Secret Isolation**: Service-role keys (`SUPABASE_SERVICE_ROLE_KEY`) and database master credentials are mathematically excluded from browser storage, client JavaScript bundles, mobile web assets, and public repositories.

---

### 2. The Seven Agreed Login Options & Roles

To ensure alignment across all administrative tiers, field workflows, and executive leadership, the HR MIS supports exactly **seven agreed account types**:

| # | Role Key | Role Title | Operational Scope & Authority | Primary Landing |
|---|---|---|---|---|
| **1** | `SUPER_ADMIN` | **Super Admin** | Organization-wide governance, account provisioning, role assignment, project master configuration, and tamper-evident audit log inspection. | `/admin/accounts` / `/dashboard` |
| **2** | `PROGRAMME_MANAGER` | **Programme Manager** | SSP 2.0 project oversight, cross-district review, tour report approvals, and project performance monitoring. | `/dashboard` / `/activities/tours` |
| **3** | `STATE_MANAGER` | **State Manager** | Gujarat state operational governance, multi-district compliance, onboarding/exit approvals, and state-wide HR metrics. | `/dashboard` / `/lifecycle` |
| **4** | `DISTRICT_MANAGER` | **District Manager** | District field operations (e.g. Dahod), cluster attendance review, leave/tour approvals, and field visit verification. | `/dashboard` / `/attendance` |
| **5** | `BLOCK_MANAGER` | **Block Manager** | Block/cluster field team supervision, daily activity review (DAR), staff check-in validation, and initial task allocation. | `/dashboard` / `/activities/dar` |
| **6** | `MIS_MANAGER` | **MIS Manager** | Organization-wide Monitoring & Evaluation (M&E) data access, compliance monitoring, and exportable analytics (**read-only**; cannot modify records). | `/dashboard` / `/reports` |
| **7** | `EMPLOYEE` | **Employee / Field Staff** | Own mobile-first operations: GNSS attendance check-in/out, DAR entry, field visit evidence capture, and personal leave requests. | `/dashboard` / `/attendance` |

#### Unified Login Interface (`src/app/login/page.tsx`):
- Provides an intuitive **Role Selector Drawer** displaying all seven roles with their formal titles, scope tags, and verified official email format.
- Selecting any role automatically populates the official email address for quick-fill testing and evaluation without bypassing password authentication.
- All submissions execute through the same `signIn(email, password)` pipeline.

---

### 3. Authentication State Machine

The client application manages user identity through a deterministic 7-state finite state machine within `AuthContext.tsx`:

```mermaid
stateDiagram-v2
    [*] --> LOADING: App Mount / Init Session
    LOADING --> UNAUTHENTICATED: No Session / Expired
    LOADING --> PROFILE_QUERY: Supabase Session Found
    
    PROFILE_QUERY --> UNLINKED: No record in public.employees
    PROFILE_QUERY --> INACTIVE: is_active == FALSE
    PROFILE_QUERY --> INVALID_ROLE: primary_role not in 7 agreed types
    PROFILE_QUERY --> PROFILE_ERROR: Network/DB failure without cache
    PROFILE_QUERY --> AUTHENTICATED: Active record + recognized role
    
    PROFILE_ERROR --> AUTHENTICATED: Offline profile cache valid
    AUTHENTICATED --> UNAUTHENTICATED: User signOut() / Token Expiry
```

#### State Definitions & Enforcements:
1. **`LOADING`**: Initializing session and resolving identity. `ProtectedRoute.tsx` renders a clean skeleton loader to prevent content flash.
2. **`AUTHENTICATED`**: User is signed in, linked to a verified `public.employees` record, `is_active = TRUE`, and holds an approved role. Access to permitted modules is granted.
3. **`UNLINKED`**: Supabase Auth user exists, but no corresponding record exists in `public.employees` with matching `user_id`. `ProtectedRoute.tsx` intercepts the user, displaying their Auth UID and directing them to contact the Super Admin for account mapping.
4. **`INACTIVE`**: The employee profile exists but has been suspended (`is_active = FALSE`). Access is blocked immediately across all modules; operational actions and mutation queues are locked.
5. **`INVALID_ROLE`**: The assigned role is unrecognized or quarantined. Access is held until confirmed by Super Admin.
6. **`PROFILE_ERROR`**: Database error or network disruption when resolving profile. In offline mode, the system safely falls back to a cryptographically validated local profile cache.
7. **`UNAUTHENTICATED`**: No active session exists. Directs to `/login`.

---

### 4. Session Persistence, Lifecycle & Expiration

#### 4.1 Token Storage & Persistence
- Supabase Auth session tokens (JWT access token and refresh token) are persisted via `localStorage` under the dedicated key `baif_hrmis_auth_token`.
- Native mobile environments (Android & iOS Capacitor WebViews) share this storage architecture, ensuring persistent offline app restarts without requiring reauthentication.
- Token refresh is automatically scheduled by Supabase Auth (`autoRefreshToken: true`).

#### 4.2 Session Expiration & Reauthentication
- If a session token expires and refresh cannot be completed (e.g. revoked token, password change, administrative invalidation, or inactivity timeout), `onAuthStateChange` emits `SIGNED_OUT`.
- `AuthContext.tsx` flags `isSessionExpired = true`.
- `ProtectedRoute.tsx` detects the transition and redirects the user to `/login?session_expired=true`.
- The login gateway displays an amber alert:
  > **Session Expired**: Your previous session has timed out or was terminated. Please sign in again to continue securely.
- Successful re-entry resets `isSessionExpired = false` and restores the user to their permitted dashboard.

#### 4.3 Secure Sign-Out Procedure
Upon clicking "Sign Out" in the Top Header or Diagnostic Screens:
1. Active session in memory is cleared.
2. Cached employee profile (`baif_emp_profile_${user.id}`) is deleted from `localStorage`.
3. Supabase Auth signs out on the server (`supabase.auth.signOut()`), invalidating refresh tokens.
4. State transitions cleanly to `UNAUTHENTICATED`.

---

### 5. Secure Password Recovery

Self-service password recovery is implemented in compliance with OWASP anti-enumeration guidelines:

#### Protocol Flow:
1. **User Request**: User clicks "Forgot Password?" on the login page and enters their official email address.
2. **Dispatch**: Client invokes `AuthContext.resetPassword(email)`, which executes:
   ```ts
   supabase.auth.resetPasswordForEmail(email.trim(), {
     redirectTo: `${window.location.origin}/login?type=recovery`,
   });
   ```
3. **Anti-Enumeration Feedback**: Regardless of whether the email exists in `auth.users`, the system returns the exact same user feedback:
   > *"If an active account exists for this official email, a secure password recovery link has been dispatched."*
   Attackers cannot determine valid employee email addresses by probing the reset endpoint.
4. **Recovery Landing**:
   - The user opens the one-time cryptographic reset link.
   - The browser navigates to `/login?type=recovery`.
   - LoginPage detects recovery mode and presents the **Set New Password** interface.
   - User enters and confirms their new password (minimum 8 characters).
   - Client executes `supabase.auth.updateUser({ password: newPassword })`.
   - On success, the user is redirected into `/dashboard`.

---

### 6. Protected Route Guard Architecture

Client-side route guards are implemented in `src/components/auth/ProtectedRoute.tsx`:

```tsx
<ProtectedRoute allowedRoles={["SUPER_ADMIN"]}>
  <AdminAccountsPage />
</ProtectedRoute>
```

#### Multi-Layered Protection Boundary:
1. **Client Guard**:
   - Checks `status === "AUTHENTICATED"`.
   - Checks `allowedRoles.includes(activeRole)`.
   - Renders `PermissionDenied` UI if role requirements are not met.
2. **PostgreSQL RLS Gate (Server)**:
   - Even if an attacker modifies client JavaScript in developer tools to bypass `ProtectedRoute`, every database request to Supabase carries the authenticated user's JWT.
   - PostgreSQL executes security-definer functions (`is_super_admin()`, `get_auth_user_role()`, `get_auth_user_district_ids()`).
   - Unauthorized queries return `403 Forbidden` / 0 rows; unauthorized mutations are aborted by PostgreSQL.

---

### 7. Secret Isolation & Zero-Trust Boundary

| Credential Type | Permitted Location | Restricted Locations |
|---|---|---|
| **Public Anon Key** (`NEXT_PUBLIC_SUPABASE_ANON_KEY`) | Client bundle, mobile config, `.env.local` | Accessible to public; safe due to RLS enforcement |
| **Service Role Key** (`SUPABASE_SERVICE_ROLE_KEY`) | Server-side CLI scripts, private CI secrets | **STRICTLY PROHIBITED** in client code, WebViews, browser storage, mobile builds |
| **User Passwords** | Never stored; handled in-flight by Supabase Auth | Prohibited in localStorage, logs, or offline queues |
| **Active Employee Cache** | `localStorage` (non-sensitive profile data: code, name, role) | Sanitized; excludes credentials and audit secrets |

*Verified by AST and filesystem automated test: `tests/auth.test.mjs` (Security Boundary: Secret Isolation in Client and Bundle Code).*
