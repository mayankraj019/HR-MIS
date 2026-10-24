# BAIF Swayamshree Project (SSP 2.0) HR MIS
## Senior Technical, Architectural, Security & Quality Audit Report

**Date of Audit:** 24 October 2026  
**Audit Roles:** Senior Software Architect, Business Analyst, Application Security Engineer, QA Lead  
**Scope:** Read-Only Audit of Codebase, Native Platforms, Database Migrations, Security Invariants, and Business Logic  

---

## 1. Executive Summary

A comprehensive read-only audit of the BAIF SSP 2.0 HR MIS repository was conducted across all source files, database migrations, native mobile configurations, build scripts, and test suites.

### Key Audit Finding
While the repository provides a **well-crafted UI/UX component library, clean build scripts, and valid Capacitor packaging configurations**, the business logic, authentication, offline storage, database triggers, and database queries are **almost entirely non-functional prototypes with mocked state**:
1. **Zero Real Database Operations**: No component in `src/` executes any Supabase queries or mutations (`.from(...)` is absent except for `Array.from` in a skeleton loader).
2. **Offline Mode is Simulated**: Offline capability in `AppShell.tsx` is implemented via `setTimeout()` and a hardcoded pending count of `3`. No local database (SQLite/IndexedDB) or Outbox queue exists.
3. **Authentication & Session Management Missing**: There is no login screen, no session context, no token refresh logic, and no Next.js routing middleware.
4. **Critical RLS Blockade**: Row Level Security (RLS) is enabled on 15 tables in SQL, but 9 tables have **zero policies** (resulting in complete PostgreSQL default-deny blocking all queries), and the remaining 3 tables lack `UPDATE` policies and manager visibility.
5. **Audit Logging is Dormant**: The `system_activity_logs` table exists, but contains zero database triggers or trigger functions.
6. **Role Model Discrepancy**: The database and TypeScript files implement 7 legacy roles (`EMPLOYEE`, `REPORTING_MANAGER`, `HR_ADMIN`, `PROJECT_COORDINATOR`, `GEOGRAPHY_COORDINATOR`, `SENIOR_MANAGEMENT`, `SYSTEM_ADMIN`) instead of the agreed BAIF stakeholder account types (`Super Admin`, `Programme Manager`, `State Manager`, `District Manager`, `Block Manager`, `MIS Manager`, `Employee`).
7. **Hardware Bridge is Orphaned**: `src/lib/platform/bridge.ts` was implemented, but `GPSLocationCapture.tsx` and `PhotoUploadCapture.tsx` bypass it and call browser APIs directly.

---

## 2. Existing Implementation Inventory

| Component / Layer | Physical File Location | Claimed Status | Actual Verified State |
| :--- | :--- | :--- | :--- |
| **Dual-Target Build** | [`next.config.mjs`](file:///Users/MAYANKRAJ/Desktop/HRMIS/next.config.mjs) | Verified | **Fully Functional**: Correctly switches between SSR and static export (`out/`). |
| **Capacitor Mobile** | [`capacitor.config.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/capacitor.config.ts), `android/`, `ios/` | Verified | **Fully Functional**: Native projects exist, permissions configured, assets sync cleanly. |
| **Environment Validator** | [`src/config/env.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/config/env.ts) | Verified | **Fully Functional**: Enforces client/server barrier; throws in browser for server keys. |
| **Structured Logger** | [`src/lib/logger.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/lib/logger.ts) | Verified | **Partially Connected**: Sanitizes PII and tokens; currently only called in `error.tsx`. |
| **Domain Errors** | [`src/lib/errors.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/lib/errors.ts) | Verified | **Orphaned**: Classes defined and tested; not used in any UI components or services. |
| **Hardware Bridge** | [`src/lib/platform/bridge.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/lib/platform/bridge.ts) | Verified | **Orphaned**: Defined but never imported or called by any UI form or component. |
| **Supabase Client** | [`src/lib/supabase/client.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/lib/supabase/client.ts) | Verified | **Underutilized**: Singleton exists; only called in `health.ts` probe. |
| **Supabase Admin** | [`src/lib/supabase/server.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/lib/supabase/server.ts) | Verified | **Orphaned**: Service role client helper exists; never invoked. |
| **Database Migrations** | [`supabase/migrations/20261023000001_initial_schema.sql`](file:///Users/MAYANKRAJ/Desktop/HRMIS/supabase/migrations/20261023000001_initial_schema.sql) | Partial | **Defective**: DDL exists, but RLS policies are broken, and audit triggers are missing. |
| **Database Types** | [`src/types/database.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/types/database.ts) | Partial | **Mismatched**: Missing tables (`leave_ledger`, `employee_project_mappings`) and non-existent stored functions. |
| **UI Components** | `src/components/ui/`, `src/components/forms/` | Verified | **High Quality Mock**: Production-ready styling, but forms use local state and mock alerts. |
| **Application Routing** | `src/app/` | Partial | **Single Page Only**: All code lives in `page.tsx`; no sub-routes (`/attendance`, `/leave`, etc.) exist. |
| **Offline Sync Engine** | N/A | Reported | **NON-EXISTENT**: No SQLite, IndexedDB, or Outbox queue. Mocked with `setTimeout`. |
| **Authentication** | N/A | Missing | **NON-EXISTENT**: No login screen, no auth state, no session guards. |

---

## 3. Requirements-to-Implementation Gap Matrix (Annexure–I / FR-001–FR-034)

| Module / Requirement | Documented Specification | Current Codebase Implementation | Gap Classification |
| :--- | :--- | :--- | :--- |
| **FR-001 (Authentication)** | Secure email/ID + password auth, session checks, account lockouts | No login screen, no `auth.signIn` calls, no middleware route protection | **MISSING** |
| **FR-002 (RBAC / ABAC)** | 7 agreed account types with geographic & project scoping | 7 generic legacy roles in enum; no real API-level or RLS scoping | **DEFECTIVE / MISMATCH** |
| **FR-003 (Employee Master)** | Full master CRUD, demographic, reporting line, project assignment | Prototype table with 5 hardcoded employees in `page.tsx`; no backend CRUD | **PARTIAL UI ONLY** |
| **FR-004 (Linked Context)** | Auto-linking authenticated user to employee ID across all forms | Hardcoded "Mayank Raj" / "BAIF-GUJ-1042" strings in header and page | **MOCKED** |
| **FR-005 (Dependent Dropdowns)** | State → District → Block → Village hierarchy from database | `DependentDropdown.tsx` has hardcoded static JSON with 3 districts | **PARTIAL UI ONLY** |
| **FR-006 (GPS Attendance)** | Check-in/out timestamps, GNSS coordinates, geofence validation | `GPSLocationCapture.tsx` calls browser API; no database insert or checkout | **PARTIAL UI ONLY** |
| **FR-007 (Field Visits)** | Visit date, location, beneficiary, purpose, photo, GPS, offline sync | Form in `page.tsx` renders fields; submit button triggers 3s timeout alert | **PARTIAL UI ONLY** |
| **FR-008 (Daily Activity DAR)** | Daily activity type, hours, location, output, aggregation | Listed in sidebar; route `/activities/dar` does not exist | **MISSING** |
| **FR-009 / FR-010 (Tours)** | Advance tour plans, managerial approval, expense reports | Approval card in `page.tsx` modifies local string; route `/activities/tours` does not exist | **PARTIAL UI ONLY** |
| **FR-011 / FR-012 (Leave)** | Leave applications, balance validation, ledger debit upon approval | Table in DB exists, but has no RLS policies; no UI screens or ledger triggers | **MISSING** |
| **FR-013–FR-023 (Talent, Onboarding, Exit, Compliance)** | Training, KRAs, Work Plans, Meetings, Documents, Onboarding, Exit | Listed in `docs/` and sidebar config; no UI routes or database tables | **MISSING** |
| **FR-024 / FR-025 (Reports & Exports)** | Automated derived reports, Excel & PDF multi-filter exports | Buttons trigger browser `alert("Exporting...")`; no export logic | **MOCKED** |
| **FR-026 (Audit Logging)** | Immutable system audit trail on create, update, approve, reject | Table exists, but has zero triggers; RLS blocks all access | **DEFECTIVE** |
| **FR-027 (Photo Evidence)** | Device camera capture, gallery upload, compression < 500KB | `PhotoUploadCapture.tsx` uses `<input type="file">`; no Supabase bucket upload | **PARTIAL UI ONLY** |
| **FR-028 (Offline Persistence)** | SQLite/IndexedDB outbox queue, UUIDv7, deterministic two-phase sync | Hardcoded UI toggle in `AppShell.tsx` simulating offline mode with `setTimeout` | **NON-EXISTENT** |

---

## 4. Security & Architecture Findings

### 4.1 Security Vulnerabilities & Invariants
1. **Critical: Total RLS Blockade & Lack of Manager Visibility**
   - In [`supabase/migrations/20261023000001_initial_schema.sql`](file:///Users/MAYANKRAJ/Desktop/HRMIS/supabase/migrations/20261023000001_initial_schema.sql), RLS is enabled on all 15 tables.
   - 9 tables (`tour_plans`, `tour_reports`, `leave_requests`, `leave_types`, `leave_ledger`, `system_activity_logs`, `employee_project_mappings`, `geographic_districts/blocks/villages` write) have **zero policies**. PostgreSQL blocks all authenticated queries to these tables.
   - For `attendance_records`, `field_visits`, and `daily_activities`, policies only permit `employee_id = (SELECT id FROM employees WHERE user_id = auth.uid())` for `SELECT` and `INSERT`. **No manager, supervisor, or administrator can view any employee's submissions, and no one can execute an `UPDATE`** (making attendance checkout and status approvals impossible).
2. **High: Unprotected Application Surface**
   - There is no `middleware.ts` or client-side route guard. If routes were added, unauthenticated users could access them directly.
3. **High: Dormant System Audit Trail**
   - The SRS mandates that all creations, updates, approvals, and rejections are immutably logged (BR-04, FR-026). The migration creates `system_activity_logs` and revokes `UPDATE`/`DELETE`, but **no trigger function or triggers were attached to any table**. The table remains permanently empty.
4. **Positive: Client/Server Key Isolation**
   - [`src/config/env.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/config/env.ts) and [`src/lib/supabase/client.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/lib/supabase/client.ts) adhere strictly to security invariants: only `anonKey` is exposed to the client, and `getServerConfig()` actively throws an error if called in a browser or WebView.

### 4.2 Architectural Defects & Inconsistencies
1. **Orphaned Platform Bridge**:
   - `src/lib/platform/bridge.ts` contains Capacitor hardware wrappers for Geolocation and Camera, but neither `GPSLocationCapture.tsx` nor `PhotoUploadCapture.tsx` imports it. They use raw browser APIs, which will fail or underperform inside native mobile WebViews.
2. **Schema & TypeScript Drift**:
   - `leave_ledger` and `employee_project_mappings` are defined in SQL but missing from [`src/types/database.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/types/database.ts).
   - Functions `get_auth_user_project_ids` and `get_auth_user_role` are declared in `src/types/database.ts` but do not exist in SQL.
3. **Monolithic Page vs. App Router**:
   - The application has only one page ([`src/app/page.tsx`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/app/page.tsx)) displaying static prototype tabs. Clicking navigation sidebar links updates an internal state variable but does not navigate.
4. **Faked Offline Architecture**:
   - The project claims offline resilience, but no persistent client database exists. If a user loses internet connectivity, any data entered in the form is lost on page reload.

---

## 5. Account Types & Role Matrix Audit

The user prompt specifies seven agreed BAIF account types:
1. **Super Admin**
2. **Programme Manager**
3. **State Manager**
4. **District Manager**
5. **Block Manager**
6. **MIS Manager**
7. **Employee**

### Audit Result: FAILED / COMPLETE MISMATCH
* **Database Migration** ([`20261023000001_initial_schema.sql:66-74`](file:///Users/MAYANKRAJ/Desktop/HRMIS/supabase/migrations/20261023000001_initial_schema.sql#L66-L74)):
  Enforces a CHECK constraint:
  `primary_role IN ('EMPLOYEE', 'REPORTING_MANAGER', 'HR_ADMIN', 'PROJECT_COORDINATOR', 'GEOGRAPHY_COORDINATOR', 'SENIOR_MANAGEMENT', 'SYSTEM_ADMIN')`
* **TypeScript Definition** ([`src/types/roles.ts:1-8`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/types/roles.ts#L1-L8)):
  Mirror of the database check constraint.
* **Discrepancies**:
  - `MIS Manager` is completely absent.
  - `State Manager`, `District Manager`, and `Block Manager` were collapsed into an ambiguous `GEOGRAPHY_COORDINATOR`.
  - `Super Admin` is named `SYSTEM_ADMIN`.
  - `Programme Manager` is named `PROJECT_COORDINATOR`.
  - `HR_ADMIN`, `REPORTING_MANAGER`, and `SENIOR_MANAGEMENT` exist in code but are not part of the 7 agreed account types.

---

## 6. Verification Commands & Actual Executed Results

All safe verification checks were executed directly in the project environment:

| Check | Exact Command Executed | Result | Details |
| :--- | :--- | :--- | :--- |
| **Strict Type Checking** | `npm run type-check` | **PASS (0 errors)** | Full TypeScript project check passed cleanly. |
| **ESLint Quality** | `npm run lint` | **PASS (0 warnings)** | Clean linting pass with Next.js rules. |
| **Automated Tests** | `npm test` | **PASS (5/5 tests)** | Invariants, security boundary, health probe, errors, logger passed (142ms). |
| **Production Web Build** | `npm run build:web` | **PASS (exit code 0)** | Next.js production SSR bundle created cleanly. |
| **Mobile Static Export** | `npm run build:mobile` | **PASS (exit code 0)** | Generated static export in `out/` with zero Node runtime dependencies. |
| **Android Capacitor Sync**| `npx cap sync android` | **PASS (exit code 0)** | Synced `out/` assets and 5 Capacitor plugins in 0.051s. |
| **iOS Capacitor Asset Copy**| `npx cap copy ios` | **PASS (exit code 0)** | Staged web assets and configurations for Xcode in 32ms. |

---

## 7. Components That Must Be Preserved

1. **Design System & Visual Styling**:
   - `tailwind.config.ts`, `src/styles/globals.css`, and BAIF branding assets (`baif-logo.png`, `baif-emblem.png`).
   - The Swayamshree brand typography and top header layout in [`src/components/layout/TopHeader.tsx`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/components/layout/TopHeader.tsx).
2. **Reusable UI Primitives**:
   - [`src/components/ui/Button.tsx`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/components/ui/Button.tsx), [`Card.tsx`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/components/ui/Card.tsx), [`Input.tsx`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/components/ui/Input.tsx), [`Select.tsx`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/components/ui/Select.tsx), [`Modal.tsx`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/components/ui/Modal.tsx), [`DataTable.tsx`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/components/tables/DataTable.tsx), [`FeedbackStates.tsx`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/components/ui/FeedbackStates.tsx), [`StatusBadge.tsx`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/components/ui/StatusBadge.tsx), [`SyncStatusIndicator.tsx`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/components/ui/SyncStatusIndicator.tsx).
3. **Core Architectural Foundations**:
   - Environment configuration & security barrier: [`src/config/env.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/config/env.ts).
   - Structured logger with redaction: [`src/lib/logger.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/lib/logger.ts).
   - Domain errors definition: [`src/lib/errors.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/lib/errors.ts).
   - Dual-target configuration: [`next.config.mjs`](file:///Users/MAYANKRAJ/Desktop/HRMIS/next.config.mjs).
   - Capacitor configuration: [`capacitor.config.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/capacitor.config.ts).
   - CI/CD workflow: [`.github/workflows/ci.yml`](file:///Users/MAYANKRAJ/Desktop/HRMIS/.github/workflows/ci.yml).
   - Native platform structures: `android/` and `ios/`.

---

## 8. Defects Requiring Correction (Prioritized)

1. **Defect D-01 (Critical - Security)**: Correct RLS policies in PostgreSQL. Add policies for managerial `SELECT`, allow `UPDATE` on `attendance_records` (for check-out), and add baseline policies for all 9 currently blocked tables.
2. **Defect D-02 (Critical - Security)**: Create PostgreSQL trigger function `fn_record_audit_log()` and attach `AFTER INSERT OR UPDATE OR DELETE` triggers to all transactional tables writing to `system_activity_logs`.
3. **Defect D-03 (High - Data Model)**: Realign the role enum across SQL migration, `src/types/roles.ts`, and `src/types/database.ts` to strictly match the 7 agreed account types.
4. **Defect D-04 (High - Architecture)**: Connect `GPSLocationCapture.tsx` and `PhotoUploadCapture.tsx` to `PlatformBridge` so they function natively inside mobile WebViews.
5. **Defect D-05 (High - Schema Sync)**: Add missing table definitions (`leave_ledger`, `employee_project_mappings`) to `src/types/database.ts`, and create the missing SQL stored functions (`get_auth_user_project_ids`, `get_auth_user_role`).
6. **Defect D-06 (Medium - Routing)**: Break out of monolithic `src/app/page.tsx` by implementing dedicated App Router route groups (`/login`, `/dashboard`, `/attendance`, `/activities`, `/leave`).

---

## 9. Recommended Implementation Sequence

```mermaid
graph TD
    A[Phase 1A: Security & Schema Remediation] --> B[Phase 1B: Authentication & Session Context]
    B --> C[Phase 1C: Hardware Bridge & Form Binding]
    C --> D[Phase 2: Part 1 Core Functional Delivery]
    D --> E[Phase 3: True Offline Persistence Engine]
    E --> F[Phase 4: Part 2 Milestone Delivery]

    subgraph "Immediate Prerequisites"
        A
        B
        C
    end
```

1. **Phase 1A: Security & Schema Remediation (Current Priority)**
   - Realign roles to the 7 agreed account types.
   - Fix RLS policies to allow manager read/write and self-updates.
   - Implement database audit logging triggers on PostgreSQL.
   - Synchronize `src/types/database.ts` with SQL schema.
2. **Phase 1B: Authentication, Account State & Route Protection**
   - Implement Supabase Auth login flow (`/login`), session context provider (`AuthContext`), and role-based route guard.
   - Connect authenticated user profile dynamically to the application shell.
3. **Phase 1C: Hardware Bridge Integration**
   - Bind `GPSLocationCapture` and `PhotoUploadCapture` to `PlatformBridge`.
   - Populate `DependentDropdown` dynamically from `geographic_districts/blocks/villages` tables.
4. **Phase 2: Part 1 Milestone Modules (ToR Deadline: 15 Nov 2026)**
   - Implement functional GPS Attendance (`/attendance`) with real check-in/out in PostgreSQL.
   - Implement Field Visits (`/activities/field-visits`) and Daily Activity Reporting (DAR) with photo evidence uploaded to Supabase Storage.
   - Implement Tour Plans & Reports (`/activities/tours`) with manager approval workflows.
5. **Phase 3: True Offline Persistence & Synchronization Engine**
   - Integrate persistent client storage (IndexedDB on Web, SQLite on Capacitor mobile).
   - Implement Outbox synchronization worker with UUIDv7 and idempotent server resolution.
6. **Phase 4: Part 2 Milestone Modules (ToR Deadline: 15 Dec 2026)**
   - Leave management and ledger, Training, KRAs, Document vault, Compliance reports, and Data exports.

---

## 10. Senior Architect Recommendation

### Recommendation: Proceed to **Security & Schema Remediation (Phase 1A)**

Before attempting to implement any additional functional screens or business modules, the project **must first remediate the foundational security and schema defects**:
1. Proceeding directly to functional modules now would result in total query failure due to the current **RLS default-deny blockade**.
2. Proceeding with the existing role definitions will cause severe rework once managerial approvals and geographic scoping are introduced.
3. Implementing forms without audit triggers violates the mandatory compliance requirements of BAIF SSP 2.0.

Once Phase 1A (Security & Schema Remediation) and Phase 1B (Authentication & Session Context) are completed, the team can rapidly deliver the Part 1 functional modules on a verified, secure foundation.
