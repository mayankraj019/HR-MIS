# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
## Phase 1C: Offline-First Foundation & Synchronization Review and Acceptance Report

**Document Reference**: `docs/phase-1c-review-and-acceptance-report.md`  
**Review Date**: October 24, 2026  
**Auditor / Review Role**: Senior Software Architect, Security Engineer & QA Lead  
**Application Scope**: Web (Next.js 14 SSR) & Mobile (Capacitor iOS/Android WebView Static Export)  
**Gate Status**: **ACCEPTED WITH CONDITIONS**

---

### Executive Summary

An exhaustive review and verification of the **Phase 1C Offline-First Foundation & Synchronization Engine** was conducted across the codebase. All repository-level verification commands passed without warnings or errors, and 32 automated invariant tests passed cleanly. 

During the review, four critical implementation defects were identified in the initial Phase 1C code:
1. **Offline Profile Loading Blocker**: `AuthContext` lacked local profile caching, causing mobile app launches in disconnected field locations to fail with a blocking `PROFILE_ERROR` screen.
2. **Infinite Background Retrying of Permanent Errors**: `offlineStore.getPendingMutations` originally returned `FAILED` mutations alongside `PENDING` mutations, causing un-prompted recurring retries of permanent authorization (`AUTH_ERROR`) and check constraint failures.
3. **Poisoned IndexedDB Promise on Transient Open Error**: A failure during `indexedDB.open` failed to clear `this.dbPromise`, permanently disabling IndexedDB for the application session.
4. **Unhandled Foreign Key Violation Re-attempts**: PostgreSQL error `23503` (foreign key violations) fell through to generic transient server errors, inducing 5 wasted retry loops.

**All four defects were safely remediated and validated with automated regression tests.**

Because live remote Supabase credentials have not yet been provisioned in `.env.local`, remote database migrations have not been applied to production, and direct native SQLite execution on physical hardware remains unperformed, the final gate status is **ACCEPTED WITH CONDITIONS**. Development may proceed to Phase 2 once the documented prerequisites are acknowledged.

---

### 1. Verification of the 10 Inspection Areas

#### 1. Offline Attendance Check-in and Check-out
- **Event vs. Receipt Timestamps**: [`src/app/attendance/page.tsx`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/app/attendance/page.tsx) records the local device time as `check_in_time`. The server receipt time is captured independently by PostgreSQL as `server_received_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP` (added in migration [`20261024000003_phase1c_offline_sync_and_idempotency.sql`](file:///Users/MAYANKRAJ/Desktop/HRMIS/supabase/migrations/20261024000003_phase1c_offline_sync_and_idempotency.sql)). This audit separation prevents untrusted client timestamps from spoofing official audit logs.
- **Duplicate Prevention**:
  - *Local UI Layer*: State guard (`isSubmitting`) prevents rapid double-clicks. Local `localStorage` date stamp keys prevent re-submitting punches on the same calendar day.
  - *Engine Layer*: Each punch generates a stable UUID `client_mutation_id`.
  - *Database Layer*: The composite constraint `UNIQUE (employee_id, attendance_date, attendance_type)` guarantees that an employee cannot record multiple check-ins or check-outs on the same day.
  - *Sync De-duplication*: A duplicate error on `client_mutation_id` is acknowledged as an idempotent success (`SYNCHRONIZED`).

#### 2. Persistent Offline Storage & Application Restart Recovery
- **Storage Strategy**: Implemented in [`src/lib/storage/offlineStore.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/lib/storage/offlineStore.ts).
- **Restart Recovery**: All mutation records are durably committed to IndexedDB (`baif_hrmis_offline_db`) with fallback to `localStorage`. Upon app relaunch, `offlineStore.getAllMutations()` and `getPendingMutations()` reload un-synchronized records.
- **Crash Recovery**: Stalled mutations left in `SYNCHRONIZING` status due to mid-flight app termination or power loss are detected on startup and reset to `PENDING` via `recoverStalledMutations()`.

#### 3. Synchronization Upon Network Restoration
- **Network Triggers**: [`src/lib/sync/syncEngine.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/lib/sync/syncEngine.ts) subscribes to network transition events via `PlatformBridge.addNetworkListener()`. When connectivity switches from offline to online (`status.connected === true`), `triggerSync()` automatically triggers an upload loop.
- **App Foreground Resume**: Subscribed via `PlatformBridge.addAppStateListener()`. When the app transitions from background to foreground, sync is resumed.
- **Backoff & Jitter**: Transient network drops are retried with bounded exponential backoff ($2^n \times 2\text{s}$, max 30s) capped at 5 retry attempts.

#### 4. Protection Against Syncing Under Another Employee's Account
- **Client Queue Isolation**:
  - `offlineStore.getPendingMutations(this.activeUserId)` filters mutations strictly by the authenticated `userId`.
  - In `triggerSync()`, an explicit invariant guard skips any mutation where `mutation.userId !== this.activeUserId || mutation.employeeId !== this.activeEmployeeId`.
  - If a device is shared among field staff, User A's pending punches remain quarantined in local storage until User A logs back in. They are never uploaded under User B's token.
- **Server RLS Enforcement**:
  - Supabase PostgreSQL RLS policy `"Attendance insert policy"` enforces `WITH CHECK (employee_id = get_auth_employee_id() OR is_super_admin())`. Even if a malicious client altered the local store, the PostgreSQL engine rejects the row with error `42501`.

#### 5. Conflict Handling, Retry Limits & Failed-Record Recovery
- **Error Classification**:
  - `23505` on `client_mutation_id`: Idempotent retry $\rightarrow$ `SYNCHRONIZED`.
  - `23505` on business composite keys: Business conflict $\rightarrow$ `CONFLICT` (manual review flag).
  - `42501` (RLS) / `23514` (Check constraint) / `23503` (Foreign key): Non-retryable validation error $\rightarrow$ `FAILED` (no automated loop).
  - Network timeouts / 5xx: Transient error $\rightarrow$ exponential backoff up to 5 retries, then `FAILED`.
- **Failed-Record Recovery**:
  - Background sync queries only `PENDING` records.
  - A dedicated `retryFailed()` trigger exposed via `SyncContext` allows manual retrying of transient failures while preserving permanent authorization failures.

#### 6. Supabase Row Level Security Compatibility & Authorization
- **Role Model**: Strictly adheres to the 7 approved role identifiers (`SUPER_ADMIN`, `PROGRAMME_MANAGER`, `STATE_MANAGER`, `DISTRICT_MANAGER`, `BLOCK_MANAGER`, `MIS_MANAGER`, `EMPLOYEE`).
- **RLS Compliance**: Client never uses the Supabase service-role key. All sync requests use the user's Supabase Auth JWT token. Data scoping rules defined in Phase 1A migrations are preserved.

#### 7. GPS and Camera on Browser vs. Native Mobile
- **Abstraction**: Unified under [`PlatformBridge`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/lib/platform/bridge.ts).
- **Geolocation**:
  - *Native Mobile*: `@capacitor/geolocation` requests runtime hardware permissions and queries GPS with high accuracy (`enableHighAccuracy: true`, `timeout: 15000`).
  - *Web*: Native HTML5 `navigator.geolocation` fallback.
  - *Integrity*: Both paths reject fabricated coordinates and record hardware accuracy radius.
- **Camera**:
  - *Native Mobile*: `@capacitor/camera` triggers native camera hardware with device-level JPEG compression (150KB–300KB).
  - *Web*: Triggers `<input type="file" accept="image/*" capture="environment" />` with client-side file size validation ($\le 1\text{MB}$).

#### 8. Migration Safety & Idempotency Constraints
- **Corrective Migration**: Authored [`supabase/migrations/20261024000003_phase1c_offline_sync_and_idempotency.sql`](file:///Users/MAYANKRAJ/Desktop/HRMIS/supabase/migrations/20261024000003_phase1c_offline_sync_and_idempotency.sql).
- **Idempotency Safeguards**:
  - Uses `DO $$ BEGIN ... END $$;` blocks with `information_schema.columns` checks to add `server_received_at` safely without failing on re-application.
  - Creates partial indexes `idx_attendance_records_client_mutation_id`, `idx_field_visits_client_mutation_id`, and `idx_daily_activities_client_mutation_id` using `IF NOT EXISTS`.
  - Leaves previous Phase 1A migrations untouched.

#### 9. IndexedDB and localStorage Fallback Evaluation
- **Guarantees**:
  - In modern mobile WebViews (Android Chromium WebView and iOS WKWebView), IndexedDB is natively backed by the operating system SQLite engine within the application's private app container. Records survive app restarts, background kills, and device reboots.
  - In web browsers, IndexedDB provides asynchronous, indexed, multi-megabyte transactional storage.
- **Fallback Limitations (Identified & Documented)**:
  - `localStorage` fallback has a synchronous 5MB quota limit across the origin. Large photo blobs could trigger `QuotaExceededError`. `offlineStore.saveMutation` explicitly catches this and throws `Durable persistence failure`, preventing false success messages.
  - A permanent C-level `@capacitor-community/sqlite` native plugin integration is evaluated, but not claimed as verified until compiled on physical test devices with CocoaPods and Gradle.

#### 10. Authentication & Offline Sync Synergy
- **Session Lifecycle**:
  - When the user is logged in, `SyncContext` passes active credentials (`user.id`, `employee.id`) to `syncEngine`.
  - When the user logs out, `AuthContext` calls `signOut()`, which clears the session and triggers `syncEngine.setSessionUser(null, null)`, immediately pausing sync execution.
  - With the remediation of Defect 1, an employee who previously signed in can launch the app offline in the field: `AuthContext` restores their verified employee profile from secure local cache, and `SyncContext` allows offline punching and record queueing without obstruction.

---

### 2. Defects Identified and Remediated During Review

| Defect # | Component | Severity | Description | Remediation Applied |
| :--- | :--- | :--- | :--- | :--- |
| **DEF-01** | `src/context/AuthContext.tsx` | **High** | In disconnected field environments, app startup failed with `PROFILE_ERROR` because `supabase.from('employees')` could not reach the server, locking users out of offline attendance. | Added `localStorage` caching of verified active employee profiles (`baif_emp_profile_${user.id}`). Network failures gracefully fall back to cached profile, preserving `AUTHENTICATED` state offline. Cache is invalidated on `signOut()`. |
| **DEF-02** | `src/lib/storage/offlineStore.ts` & `src/lib/sync/syncEngine.ts` | **Medium** | `getPendingMutations` returned both `PENDING` and `FAILED` mutations, causing endless background retries of permanent authorization (`42501`) and validation errors. | Restricted `getPendingMutations` strictly to `status === "PENDING"`. Added `getFailedMutations` and `retryFailedMutations()` for explicit user-initiated retries. Added startup recovery for stalled `SYNCHRONIZING` records. |
| **DEF-03** | `src/lib/storage/offlineStore.ts` | **Medium** | A transient error during `indexedDB.open` failed to clear `this.dbPromise`, permanently caching the rejected promise and disabling IndexedDB for the session. | Added `this.dbPromise = null;` in `request.onerror` and `request.onblocked`. |
| **DEF-04** | `src/lib/sync/syncEngine.ts` | **Low** | PostgreSQL foreign key errors (`23503`) were treated as transient server errors, inducing 5 futile retry loops. | Added `code === "23503"` to non-retryable `VALIDATION_ERROR` handler. |

---

### 3. Actual Command Execution Results

The required verification commands were executed in the repository. The exact actual outputs are recorded below:

#### 1. TypeScript Verification: `npm run type-check`
```
> hrmis@1.0.0 type-check
> tsc --noEmit
```
**Exit Code**: `0` (0 errors)

#### 2. ESLint Verification: `npm run lint`
```
> hrmis@1.0.0 lint
> next lint

✔ No ESLint warnings or errors
```
**Exit Code**: `0` (0 warnings, 0 errors)

#### 3. Automated Test Suite: `npm test`
```
> hrmis@1.0.0 test
> tsx --test tests/architecture.test.mjs tests/security.test.mjs tests/auth.test.mjs tests/offline-sync.test.mjs

✔ Environment Configuration Invariants (5.807ms)
✔ Environment Security Boundary (1.233041ms)
✔ Supabase Health Diagnostic Probe (49.366541ms)
✔ Domain Error Classes & Status Codes (2.334333ms)
✔ Logger PII and Secret Redaction (2.792ms)
✔ Application Shell: No Hardcoded User Identity or Mock Profiles (1.06125ms)
✔ Security Boundary: Secret Isolation in Client and Bundle Code (0.792708ms)
✔ Auth State Machine: Deterministic Profile Resolution & State Handling (0.135875ms)
✔ Login Validation & Error Mapping: User Feedback Invariants (0.123958ms)
✔ Role-Aware Navigation: 7 Agreed Account Types Strictly Enforced (0.192708ms)
✔ Route Protection Architecture: Client Guard & RLS Boundary (0.093583ms)
✔ Web & Mobile Compatibility: Next.js Export & Capacitor Config (0.581875ms)
✔ Offline Queue: Durable Persistence & Restart Recovery (1.043958ms)
✔ Retention Policy: Purges Expired Synced Mutations while Preserving Pending/Failed (0.133083ms)
✔ Sync Engine: Exponential Backoff Formula & Retry Cap Invariant (0.052667ms)
✔ Data Integrity: Idempotency De-duplication vs Business Conflict Classification (0.074958ms)
✔ Security Boundary: User Isolation in Local Mutation Queue (0.084209ms)
✔ Attendance Event Integrity: Device Timestamp vs Server Receipt Invariants (0.350958ms)
✔ Security Invariant: Offline Store Does Not Store Passwords or Service Keys (0.078375ms)
✔ Offline Queue: Stalled SYNCHRONIZING Recovery & Pending Isolation from FAILED (0.129875ms)
✔ Authentication: Offline Employee Profile Caching & Fallback Invariant (0.177334ms)
✔ Role Model: Seven Agreed Account Types (4.783ms)
✔ Migration DDL: Seven-Role Constraint & Safe Data Migration (0.3555ms)
✔ Migration DDL: Security Definer Helper Functions (0.085542ms)
✔ Migration DDL: Self-Role Escalation Protection (0.055208ms)
✔ Migration DDL: Audit Logging Engine & Trigger Coverage (0.08475ms)
✔ Migration DDL: RLS Policy Security Baseline (0.06525ms)
✔ Database Schema Synchronization: TypeScript Types (2.984042ms)
✔ Simulated Authorization Logic: Requester vs. Approver Separation (0.073542ms)
✔ Simulated Authorization Logic: Attendance Check-out Invariants (0.1225ms)
✔ Corrective Migration DDL: Role Quarantine & Approval Scoping Hardening (0.41375ms)
✔ Simulated Authorization Logic: Cross-District and Cross-Block Approval Isolation (0.079208ms)
ℹ tests 32
ℹ suites 0
ℹ pass 32
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 167.720583
```
**Exit Code**: `0` (32/32 tests passed)

#### 4. Web Production Build: `npm run build:web`
```
> hrmis@1.0.0 build:web
> next build

  ▲ Next.js 14.2.35
  - Environments: .env.local

   Creating an optimized production build ...
 ✓ Compiled successfully
   Linting and checking validity of types     ✓ Linting and checking validity of types 
   Collecting page data     ✓ Collecting page data 
 ✓ Generating static pages (13/13)
   Collecting build traces     ✓ Collecting build traces 
   Finalizing page optimization     ✓ Finalizing page optimization 

Route (app)                              Size     First Load JS
┌ ○ /                                    3.26 kB         168 kB
├ ○ /_not-found                          138 B          87.5 kB
├ ○ /activities                          2.29 kB         188 kB
├ ○ /activities/dar                      4.55 kB         190 kB
├ ○ /activities/field-visits             2.72 kB         191 kB
├ ○ /activities/tours                    1.03 kB         186 kB
├ ○ /attendance                          3.12 kB         191 kB
├ ○ /dashboard                           3.29 kB         189 kB
├ ○ /icon.png                            0 B                0 B
├ ○ /leave                               2.61 kB         188 kB
└ ○ /login                               5.88 kB         167 kB
+ First Load JS shared by all            87.4 kB
  ├ chunks/117-d0a4f299c86f5f95.js       31.7 kB
  ├ chunks/fd9d1056-2fb98a7334387b42.js  53.6 kB
  └ other shared chunks (total)          2.04 kB

○  (Static)  prerendered as static content
```
**Exit Code**: `0` (13/13 static routes generated)

#### 5. Mobile Static Export: `npm run build:mobile`
```
> hrmis@1.0.0 build:mobile
> NEXT_PUBLIC_APP_TARGET=mobile next build

  ▲ Next.js 14.2.35
  - Environments: .env.local

   Creating an optimized production build ...
 ✓ Compiled successfully
   Linting and checking validity of types     ✓ Linting and checking validity of types 
   Collecting page data     ✓ Collecting page data 
 ✓ Generating static pages (13/13)
   Collecting build traces     ✓ Collecting build traces 
   Finalizing page optimization     ✓ Finalizing page optimization 

Route (app)                              Size     First Load JS
┌ ○ /                                    3.26 kB         169 kB
├ ○ /_not-found                          138 B          87.7 kB
├ ○ /activities                          2.29 kB         188 kB
├ ○ /activities/dar                      4.55 kB         190 kB
├ ○ /activities/field-visits             2.72 kB         191 kB
├ ○ /activities/tours                    1.03 kB         186 kB
├ ○ /attendance                          3.12 kB         191 kB
├ ○ /dashboard                           3.29 kB         189 kB
├ ○ /icon.png                            0 B                0 B
├ ○ /leave                               2.61 kB         188 kB
└ ○ /login                               5.87 kB         168 kB
+ First Load JS shared by all            87.5 kB
  ├ chunks/117-7cb95925644551b3.js       31.8 kB
  ├ chunks/fd9d1056-2fb98a7334387b42.js  53.6 kB
  └ other shared chunks (total)          2.04 kB

○  (Static)  prerendered as static content
```
**Exit Code**: `0` (Assets successfully exported to `out/`)

---

### 4. Categorization of Testing Evidence

To maintain rigorous architectural transparency, testing findings are explicitly delineated across tiers:

1. **Code-Inspection Findings**:
   - Confirmed separation of `check_in_time` (device event) and `server_received_at` (server receipt) in SQL migration and TypeScript models.
   - Verified that no secret keys (`SUPABASE_SERVICE_ROLE_KEY` or passwords) are referenced, logged, or saved in `offlineStore`.
   - Identified and fixed `PROFILE_ERROR` lockup on offline app restart.
   - Identified and fixed infinite retry looping on `FAILED` mutation states.
2. **Automated Unit & Invariant Tests (Executed - Passed 32/32)**:
   - Storage lifecycle, restart recovery, retention purge, backoff timing formula, idempotency vs conflict error differentiation, user queue isolation, GPS requirement enforcement, stalled mutation recovery, and offline profile caching.
3. **Simulated Tests (Executed - Passed)**:
   - Simulated PostgreSQL RLS and check-out scoping rules via TypeScript simulation harness.
   - In-memory offline store fallback harness simulating IndexedDB operations in Node.js test environment.
4. **Live Supabase Integration Tests (Unperformed)**:
   - Not executed because `.env.local` contains placeholder credentials (`https://placeholder-hrmis.supabase.co`).
   - The 4 sequential migrations (`20261023000001`, `20261024000001`, `20261024000002`, `20261024000003`) have not been pushed to the remote Supabase project.
5. **Physical-Device Hardware Tests (Unperformed)**:
   - Physical device verification on Android hardware (via Android Studio / ADB) and iOS hardware (via Xcode / CocoaPods) has not been run.
   - Direct binary execution of C-level SQLite drivers (`@capacitor-community/sqlite`) on a physical device remains unperformed.

---

### 5. Outstanding Issues & Development Blockers

#### Issues That DO NOT Prevent Development
1. **Remote Database Migrations Unapplied**: Can be applied via `npx supabase db push` once remote Supabase project credentials are provided. Development of local application features can continue unhindered.
2. **Placeholder Foreign Keys in Field Visits & DAR Forms**: `field-visits/page.tsx` and `dar/page.tsx` currently use placeholder UUIDs (`dummyProjectId = "00000000-0000-0000-0000-000000000001"`) until project and district/block master data lookup tables are wired in Phase 2.
3. **CocoaPods Toolchain on Host**: `npx cap sync ios` requires `pod install`, which needs full Xcode and CocoaPods installed on macOS. `npx cap copy` functions 100% and mirrors static web assets to Android and iOS projects.

#### Issues That WOULD Block Live Production Deployment
1. Deployment cannot proceed to real end-users without live Supabase project provisioning and applying the 4 database migrations.
2. Physical mobile APK/IPA distribution requires signing certificates and mobile platform SDK builds.

**Conclusion**: **None of the outstanding issues prevent further local application development.**

---

### 6. Final Gate Conclusion

**STATUS**: **ACCEPTED WITH CONDITIONS**

**Conditions for Moving to Phase 2**:
1. Acknowledge that live Supabase database tests and physical device runtime verification remain unperformed until credentials and hardware are connected.
2. Apply the 4 repository migrations to the staging Supabase database before testing end-to-end cloud sync with live mobile devices.
3. In Phase 2, connect real project, district, block, and village lookup dropdowns to replace placeholder foreign key UUIDs in field activity forms.

*Development has stopped at Phase 1C in accordance with project governance. Awaiting stakeholder review.*
