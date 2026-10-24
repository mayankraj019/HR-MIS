# Phase 4 Independent Architecture, Security & Data Integrity Verification Report

**Document Reference:** `docs/phase-4-independent-verification-report.md`  
**Assessment Date:** October 24, 2026  
**Auditor Roles:** Senior PostgreSQL Architect, Lead Supabase Security Auditor, HR MIS Quality Engineer  
**Classification:** Technical Audit & Security Assessment  
**Repository:** `mayankraj019/HR-MIS` (Branch: `main`)  
**Scope:** Phase 4 Data Foundation Integrity, Migrations, TypeScript Types, RLS Policies, Audit Triggers, and Foundation Documents  

---

## 1. Executive Summary & Assessment Status

### Overall Status: PASS WITH CONDITIONS (STRICTLY BLOCKED FOR PRODUCTION DEPLOYMENT)

This independent technical audit reviewed the implementation reported for Phase 4 against the **approved Functional Specification** (`docs/functional-specification.md`), the **Requirements Traceability Matrix** (`docs/requirements-traceability-matrix.md`), the **Role-Permission Matrix** (`docs/role-permission-matrix.md`), and the baseline security architecture established in Phases 1A, 1B, and 1C.

The Phase 4 changes successfully deliver substantial architectural value:
1. Strict adherence to an **additive migration strategy** (no destructive `DROP TABLE` or `TRUNCATE` operations on existing operational data).
2. Elimination of missing foundation tables (`attendance_regularisations`, `trainings`, `training_nominations`, `training_participations`, `assigned_tasks`, `community_institutions`, `employee_documents`, `system_configurations`).
3. Implementation of automatic UTC `updated_at` triggers and user attribution columns across core entities.
4. Comprehensive PII and credential stripping within `fn_record_audit_log()` covering 10 sensitive keys (Aadhaar, PAN, bank accounts, IFSC, salary, passwords, tokens).

However, an adversarial audit revealed **critical defects and discrepancies** that must be resolved before this data foundation can be deployed to a live staging or production environment:
* **Workflow Deadlock (SEC-01):** Tables `training_nominations` and `training_participations` have **zero INSERT and UPDATE RLS policies**, completely preventing staff nomination and participation tracking via the client API.
* **Privilege Inversion (SEC-02):** `assigned_tasks` INSERT policy allows any authenticated user (including subordinate field assistants) to assign tasks to any organizational leader without role or hierarchy checks.
* **Schema Drift (DAT-01):** The migration script `supabase/migrations/20261024000006_data_foundation_integrity_and_audit_hardening.sql` and the live setup script `supabase/live_database_setup.sql` have **divergent column names, constraints, and duplicate columns** for `tour_reports`, `trainings`, `training_nominations`, and `training_participations`.
* **Employee Lockout on Rejection (DAT-02):** The composite constraint `uq_regularisation_employee_date UNIQUE(employee_id, attendance_date)` combined with the lack of an employee UPDATE policy permanently locks an employee out of regularizing attendance for a date once a request has been rejected.
* **Audit Truncate Vulnerability (SEC-04):** `trg_protect_system_activity_logs` is a row-level trigger (`BEFORE UPDATE OR DELETE FOR EACH ROW`) and **does not block `TRUNCATE`**, allowing anyone with truncate privileges to wipe the audit trail in a single statement.
* **Documentation Hallucination (DOC-01):** `docs/database-design.md` and `docs/audit-policy.md` document fictitious column names (`actor_id`, `actor_role`, `old_values`, `date`, `category`) and reference non-existent tables (`user_roles`).
* **Test Suite Illusion:** 100% of the 48 passing tests in `npm test` are static string regex matches and mocked JavaScript simulations. **Zero tests execute against a live PostgreSQL engine.**

---

## 2. Files, Migrations, and Specifications Inspected

### 2.1 Code and Migration Files
* `supabase/migrations/20261024000006_data_foundation_integrity_and_audit_hardening.sql` (Phase 4 Additive Migration)
* `supabase/live_database_setup.sql` (Unified One-Click Live Script)
* `src/types/database.ts` (Generated TypeScript Database Typings)
* `src/lib/sync/syncEngine.ts` (Offline Sync Engine dispatch logic)
* `src/config/env.ts` & `src/lib/supabase/health.ts` (Environment and connection probe)
* `tests/database-integrity.test.mjs` (Phase 4 Integrity Test Suite)
* Earlier migrations:
  * `20261023000001_initial_schema.sql`
  * `20261024000001_phase1a_security_and_schema_remediation.sql`
  * `20261024000002_phase1a_security_hardening_and_scoping_fix.sql`
  * `20261024000003_phase1c_offline_sync_and_idempotency.sql`
  * `20261024000004_account_provisioning_and_requests.sql`
  * `20261024000005_nullable_user_id_for_pre_provisioning.sql`

### 2.2 Governance & Specification Documents
* `docs/functional-specification.md` (Modules 1–20)
* `docs/requirements-traceability-matrix.md` (FR-001 through FR-034, BR-01 through BR-16)
* `docs/role-permission-matrix.md` (Action-level matrix across 7 roles)
* `docs/database-design.md` (Phase 4 Foundation Design Document)
* `docs/audit-policy.md` (Phase 4 Audit Policy Document)

---

## 3. Confirmed Strengths & Architectural Foundations

1. **Strictly Additive Migration Architecture:**
   Inspection of `20261024000006_data_foundation_integrity_and_audit_hardening.sql` confirms zero destructive `DROP TABLE`, `DROP COLUMN`, or `TRUNCATE` commands. All existing operational data in `employees`, `attendance_records`, `field_visits`, `daily_activities`, `tour_plans`, `tour_reports`, `leave_requests`, and `leave_ledger` remain intact.
2. **Standardized Lifecycle & Timestamp Management:**
   Implementation of `fn_set_updated_at()` and automated attachment via `trg_set_updated_at_<table_name>` across 16 transactional and master tables guarantees uniform UTC modification tracking.
3. **Robust Metadata Attribution:**
   Addition of `created_by` and `updated_by` foreign keys referencing `auth.users(id) ON DELETE SET NULL` ensures mutations are attributed to authenticated actors while preventing cascading deletions when accounts are removed.
4. **Automated DPDP Act 2023 Redaction Engine:**
   `fn_record_audit_log()` explicitly strips 10 sensitive credentials and PII fields (`password`, `access_token`, `token`, `service_role_key`, `refresh_token`, `secret`, `secret_key`, `aadhaar_number`, `pan_number`, `bank_account_number`, `ifsc_code`, `salary`) from both `old_data` and `new_data` before inserting into `system_activity_logs`.
5. **Session Invalidation for Deactivated Staff:**
   Security definer functions (`get_auth_employee_id()`, `get_auth_user_role()`, `is_super_admin()`) include `AND is_active = TRUE`. Deactivating an employee via `is_active = FALSE` immediately revokes their RLS data access without requiring asynchronous token revocation.
6. **Query Optimization Coverage:**
   Migration 6 deploys 22 composite B-tree indexes covering high-cardinality foreign keys (`employee_id`, `reporting_manager_id`, `project_id`, `district_id`) combined with temporal descending order (`created_at DESC`, `attendance_date DESC`, `visit_date DESC`).

---

## 4. Critical and High-Severity Findings

### SEC-01: Broken Training Workflow — Missing INSERT and UPDATE Policies (Severity: CRITICAL)
* **Location:** `supabase/migrations/20261024000006_data_foundation_integrity_and_audit_hardening.sql` (Lines 664–690)
* **Description:**
  Row Level Security is enabled on `training_nominations` and `training_participations`.
  * On `training_nominations`, only `SELECT` and `INSERT` policies exist. **No `UPDATE` policy exists.** Managers cannot approve or reject nominations via the Supabase API; any `UPDATE` statement is silently rejected by PostgreSQL default-deny.
  * On `training_participations`, **only a `SELECT` policy exists.** Neither `INSERT` nor `UPDATE` policies are defined. Neither managers, trainers, nor staff can record attendance, feedback, grades, or upload certificate URLs.
* **Impact:** Module 8 (Training Management) is completely inoperable for end-users.
* **Remediation Required:** Add explicit `UPDATE` policy for managers on `training_nominations` and `INSERT/UPDATE` policies for managers/super admins on `training_participations`.

---

### SEC-02: Privilege Inversion — Unrestricted Task Assignment (Severity: HIGH)
* **Location:** `supabase/migrations/20261024000006_data_foundation_integrity_and_audit_hardening.sql` (Lines 703–709)
* **Description:**
  The RLS INSERT policy on `assigned_tasks` is defined as:
  ```sql
  CREATE POLICY "Tasks insert managers" ON assigned_tasks
      FOR INSERT TO authenticated
      WITH CHECK (
          assigned_by_id = get_auth_employee_id()
          OR is_super_admin()
      );
  ```
  The policy validates that the caller sets `assigned_by_id` to themselves, but **does not check their role or reporting hierarchy**.
* **Impact:** Any junior field assistant or animator can assign arbitrary tasks with `URGENT` priority to Block Managers, District Managers, or the State Director. This violates the functional specification (Module 10: "Applicable Roles: REPORTING_MANAGER (Assign Tasks)").
* **Remediation Required:** Restrict task creation to management roles (`get_auth_user_role() IN ('SUPER_ADMIN', 'PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')`) and verify that the target `employee_id` reports directly to the assigner or is within their geographic/project scope.

---

### SEC-03: Scope Breach — Unscoped Regularisation Viewing for Managers (Severity: HIGH)
* **Location:** `supabase/migrations/20261024000006_data_foundation_integrity_and_audit_hardening.sql` (Lines 615–630)
* **Description:**
  The SELECT policy on `attendance_regularisations` contains:
  ```sql
  OR (get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER'))
  ```
  This clause grants Programme Managers and State Managers global read access across all projects, all states, and all districts without checking `project_id` or `state_id`.
* **Impact:** Violates the geographic and project multi-tenancy isolation mandated in `docs/organisation-and-data-scope.md`. A Gujarat State Manager can inspect records from other state initiatives or non-assigned projects.
* **Remediation Required:** Filter Programme Manager access by assigned project IDs (`project_id = ANY(get_auth_user_project_ids())`) and State Manager access by assigned state boundaries.

---

### DAT-01: Critical Schema Drift Between Migration 6 and Live Setup Script (Severity: CRITICAL)
* **Location:** Comparison between `20261024000006_data_foundation_integrity_and_audit_hardening.sql` and `supabase/live_database_setup.sql`
* **Description:**
  A side-by-side comparison reveals significant schema divergence between the migration file and the one-click setup script:

| Feature / Table | Migration 6 (`...000006...sql`) | Live Setup (`live_database_setup.sql`) | Consequence |
| :--- | :--- | :--- | :--- |
| `tour_reports` expense column | `total_expenses_claimed` (Existing in Phase 1) | Adds duplicate column `total_claimed_expenses` (Lines 966, 969) | Two competing expense columns created in live database; queries expecting one fail. |
| `trainings` columns | `organizer`, `trainer_name`, `venue`, `max_participants` | `training_category`, `location`, `capacity` | Complete mismatch with `src/types/database.ts` (lines 891–907). |
| `training_nominations` status column | `status` (`NOMINATED`, `APPROVED`, `REJECTED`, etc.) | `nomination_status` (`PENDING`, `APPROVED`, etc.) | Client queries and ORM mapping fail depending on which script was executed. |
| `training_participations` columns | `attendance_status`, `completion_grade`, `feedback`, `certificate_storage_path` | `attended` (BOOLEAN), `pre_test_score`, `post_test_score`, `certificate_url` | Complete mismatch between database and TypeScript types. |

* **Impact:** Running `supabase db push` yields a schema completely incompatible with running `supabase/live_database_setup.sql`. Code typed against `src/types/database.ts` will crash against a database provisioned using `live_database_setup.sql`.
* **Remediation Required:** Reconcile `supabase/live_database_setup.sql` so that Sections 12–17 use the exact DDL from migration `20261024000006`.

---

### DAT-02: Permanent User Lockout on Rejected Regularisation (Severity: HIGH)
* **Location:** `supabase/migrations/20261024000006_data_foundation_integrity_and_audit_hardening.sql` (Line 221)
* **Description:**
  `attendance_regularisations` declares:
  ```sql
  CONSTRAINT uq_regularisation_employee_date UNIQUE (employee_id, attendance_date)
  ```
  In combination with:
  1. The INSERT policy: Allows insert only.
  2. The UPDATE policy: Allows only managers and admins to update.
* **Impact:** If an employee submits a regularisation request for `2026-10-20` and the manager marks it `REJECTED`:
  * The employee cannot edit the rejected row to fix errors (blocked by RLS UPDATE).
  * The employee cannot insert a corrected request for `2026-10-20` (blocked by `uq_regularisation_employee_date`).
  * The employee cannot delete the rejected row (blocked by RLS default-deny).
  The employee is permanently locked out from ever regularizing attendance for that day.
* **Remediation Required:** Replace the table-level `UNIQUE (employee_id, attendance_date)` constraint with a partial unique index:
  ```sql
  CREATE UNIQUE INDEX uq_regularisation_active ON attendance_regularisations (employee_id, attendance_date)
  WHERE approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED');
  ```
  Alternatively, grant employees UPDATE rights on rows where `approval_status IN ('DRAFT', 'REJECTED')`.

---

### SEC-04: Incomplete Immutability — `system_activity_logs` Vulnerable to `TRUNCATE` (Severity: HIGH)
* **Location:** `supabase/migrations/20261024000006_data_foundation_integrity_and_audit_hardening.sql` (Lines 66–69)
* **Description:**
  The immutability trigger is attached as:
  ```sql
  CREATE TRIGGER trg_protect_system_activity_logs
      BEFORE UPDATE OR DELETE ON system_activity_logs
      FOR EACH ROW EXECUTE FUNCTION fn_protect_audit_logs();
  ```
  In PostgreSQL, **row-level triggers (`FOR EACH ROW`) do not fire on `TRUNCATE` operations**.
* **Impact:** Any database role with `TRUNCATE` privileges (or any script executed with elevated credentials) can execute `TRUNCATE system_activity_logs;` and erase the entire historical audit trail without firing `fn_protect_audit_logs()`.
* **Remediation Required:**
  1. Explicitly revoke `TRUNCATE` on `system_activity_logs` from all roles (`REVOKE TRUNCATE ON system_activity_logs FROM PUBLIC, authenticated, anon;`).
  2. Add a statement-level trigger:
     ```sql
     CREATE TRIGGER trg_protect_truncate_audit_logs
         BEFORE TRUNCATE ON system_activity_logs
         FOR EACH STATEMENT EXECUTE FUNCTION fn_protect_audit_logs();
     ```

---

## 5. Medium- and Low-Severity Findings

### DOC-01: Documentation Mismatch and Phantom Schema (Severity: MEDIUM)
* **Location:** `docs/database-design.md` and `docs/audit-policy.md`
* **Description:**
  * `docs/audit-policy.md` (lines 20–34) documents a fictitious table definition with column names `actor_id`, `actor_role`, `old_values`, `new_values`, and `timestamp`. The real PostgreSQL table uses `performed_by_user_id`, `old_data`, `new_data`, and `performed_at`.
  * `docs/database-design.md` specifies non-existent columns: `date` on `attendance_records` (actual: `attendance_date`), `status` on `tour_plans` and `leave_requests` (actual: `approval_status`), `category` on `employee_documents` (actual: `document_type`), and `assigned_to_id` on `assigned_tasks` (actual: `employee_id`).
  * `docs/database-design.md` lists `user_roles` as a table (Module 3.2), but no such table exists in the schema; roles are stored on `employees.primary_role`.
  * `docs/database-design.md` lists `PROGRAM_COORDINATOR` and `HR_ADMIN`, roles that were formally quarantined and removed in Phase 1A.
* **Remediation Required:** Update both documents to reflect the actual PostgreSQL columns, enums, and role names.

---

### DAT-03: Undefined Overnight Attendance Model (Severity: MEDIUM)
* **Location:** `supabase/migrations/20261024000006_data_foundation_integrity_and_audit_hardening.sql` (Section 2.4)
* **Description:**
  Requirement 2 mandates particular attention to overnight attendance.
  The current schema contains:
  * `attendance_date DATE NOT NULL`
  * `check_in_time TIMESTAMPTZ NOT NULL`
  * `check_out_time TIMESTAMPTZ`
  * `UNIQUE (employee_id, attendance_date, attendance_type)`
  If field staff check in at 21:00 on Day 1 and check out at 05:00 on Day 2:
  * If the mobile app creates a Day 2 record for check-out, Day 2 has an evening punch with no morning punch, while Day 1 remains marked `INCOMPLETE`.
  * The check constraint `check_out_time >= check_in_time` functions correctly across calendar boundaries only if check-out updates the Day 1 row. However, offline sync currently issues `INSERT` commands (`syncEngine.ts:273`).
* **Impact:** Overnight shifts trigger false `INCOMPLETE` attendance flags and require unnecessary manual regularisation.
* **Remediation Required:** Formalize whether overnight shifts update the original check-in row or establish a dedicated session-pairing trigger.

---

### DAT-04: Daily Activity Duration Discrepancy (Severity: LOW)
* **Location:** `supabase/migrations/20261024000006_data_foundation_integrity_and_audit_hardening.sql` (Line 129)
* **Description:**
  Constraint `chk_daily_activities_duration` enforces `duration_hours > 0 AND duration_hours <= 24.0`.
  Approved business rule `BR-12` in `docs/functional-specification.md` explicitly specifies:
  `Individual activity duration must be between 0.5 and 24.0 hours.`
  The database permits micro-durations (e.g., 0.05 hours / 3 minutes). Furthermore, cumulative daily hours cannot be capped at 24 hours by a row check constraint.
* **Remediation Required:** Adjust lower bound to `0.5` hours or document that sub-30-minute entries are intentionally permitted.

---

### SEC-05: Document Classification Tier Bypass on Upload (Severity: MEDIUM)
* **Location:** `supabase/migrations/20261024000006_data_foundation_integrity_and_audit_hardening.sql` (Lines 751–757)
* **Description:**
  `employee_documents` RLS INSERT policy allows an employee to insert any row where `employee_id = get_auth_employee_id()`.
  There is no `WITH CHECK` constraint on `classification_tier` or `document_type`.
* **Impact:** An ordinary employee can insert a document record tagged as `classification_tier = 'TIER_1_PUBLIC'` or `document_type = 'APPRAISAL_LETTER'`, misclassifying sensitive files or fabricating performance appraisal metadata.
* **Remediation Required:** Restrict employee uploads to `document_type IN ('IDENTITY_PROOF', 'ACADEMIC_CREDENTIAL', 'OTHER')` and force `classification_tier` to `TIER_3_CONFIDENTIAL` or `TIER_2_INTERNAL`.

---

## 6. Requirement Traceability Gaps Matrix

| Req ID | Specification Requirement | Phase 4 Implementation Status | Gap / Discrepancy Identified |
| :--- | :--- | :--- | :--- |
| **FR-006 / BR-07** | Attendance regularisation dispute workflow | **Partially Implemented** | RLS allows insert and manager update, but lacks employee update/cancel; rejected requests cause permanent date lockouts (DAT-02). |
| **FR-012 / BR-06** | Atomic leave ledger balance tracking | **Partially Implemented** | `balance_after` column and non-negative check added, but atomic debit function `process_leave_approval()` is not implemented in SQL. |
| **FR-013 / AC-07** | Capacity building & training management | **Blocked by Security Policy** | Tables created, but missing RLS INSERT/UPDATE policies render nominations and participations read-only or unusable (SEC-01). |
| **FR-015** | Work planning & task management | **Overly Permissive** | Table created, but lack of hierarchy validation in RLS allows subordinate staff to assign tasks to senior management (SEC-02). |
| **FR-016 / FR-017**| Community institutions mapping | **Implemented Correctly** | Table created with unique registration codes, spatial foreign keys, and scoped RLS policies. |
| **FR-020 / NFR-13**| Document repository with DPDP tiers | **Partially Implemented** | Table and tiers created with 15MB file constraint; RLS blocks reporting managers from viewing legitimate Tier 1/2 documents of their subordinates. |
| **FR-034** | Master system configuration parameters | **Implemented Correctly** | `system_configurations` created with strict Super Admin access and public non-sensitive read. |
| **NFR-11** | Immutable audit trail & PII redaction | **Partially Implemented** | Redaction works on top-level keys; row-level immutability trigger fails to protect against `TRUNCATE` (SEC-04). |

---

## 7. Test Quality & Coverage Classification

### 7.1 Classification of Current 48-Test Suite

| Test Category | Count | Files | Methodology | Real Engine Verification |
| :--- | :---: | :--- | :--- | :---: |
| **Static File / Source Inspection** | 17 | `security.test.mjs`, `database-integrity.test.mjs` | Node.js `fs.readFileSync` + RegExp pattern matching on SQL files | **NO** (0%) |
| **Mocked / Simulated Logic** | 19 | `security.test.mjs`, `auth.test.mjs`, `offline-sync.test.mjs` | In-memory JS objects simulating database roles and sync | **NO** (0%) |
| **Unit Tests (JS/TS Modules)** | 11 | `architecture.test.mjs`, `auth.test.mjs` | Direct invocation of TypeScript utility functions | **NO** (0%) |
| **Diagnostic Probe** | 1 | `architecture.test.mjs` (Health probe) | Lightweight HTTP probe to Supabase auth endpoint | Yes (connectivity only) |
| **Live PostgreSQL Integration Tests** | **0** | None | Real DDL, RLS policies, foreign keys, or trigger execution | **NO** (0%) |

### 7.2 Critical Test Blindspots
1. **Zero Negative RLS Tests:** No automated tests attempt an unauthorized `UPDATE` or `SELECT` using a real Supabase JWT to verify that PostgreSQL returns error `42501`.
2. **Untested Trigger Runtime:** `fn_record_audit_log()` has never been tested against live table mutations in PostgreSQL to verify that `NEW.id` is valid across all 11 audited tables.
3. **No Migration Replay Test:** Neither `20261024000006` nor `live_database_setup.sql` has been executed on a fresh PostgreSQL database instance during CI to verify that syntax errors, constraint naming collisions, or dependency cycles do not occur.

---

## 8. Tests Actually Executed vs. Tests Requiring Live Database

### 8.1 Tests Actually Executed (Local Node.js Test Runner)
The full test suite was executed locally via `npm test` using `tsx --test`:
```
✔ Environment Configuration Invariants (5.20ms)
✔ Environment Security Boundary (0.91ms)
✔ Supabase Health Diagnostic Probe (42.48ms)
✔ Domain Error Classes & Status Codes (2.07ms)
✔ Logger PII and Secret Redaction (2.64ms)
✔ Application Shell: No Hardcoded User Identity or Mock Profiles (1.27ms)
✔ Security Boundary: Secret Isolation in Client and Bundle Code (0.83ms)
✔ Auth State Machine: Deterministic Profile Resolution & State Handling (0.12ms)
✔ Login Validation & Error Mapping: User Feedback Invariants (0.12ms)
✔ Role-Aware Navigation: 7 Agreed Account Types Strictly Enforced (0.16ms)
✔ Route Protection Architecture: Client Guard & RLS Boundary (0.07ms)
✔ Web & Mobile Compatibility: Next.js Export & Capacitor Config (0.39ms)
✔ Login Options: All 7 Agreed Account Types Available in Unified Auth (0.10ms)
✔ Password Recovery & Pending Requests: Anti-Enumeration & Access Control (0.39ms)
✔ Session Lifecycle: Expiration Detection, Reauthentication Banner & Cache Purge (0.34ms)
✔ Super Admin Provisioning: Controlled Access & Absence of Public Self-Registration (1.19ms)
✔ Role Manipulation Defense: Client-Side Override Blocked & Backend Trigger Guard (0.31ms)
✔ Foundation Migration: File exists and is non-empty (0.80ms)
✔ Conventions: Updated At Trigger Function and Attachment (0.86ms)
✔ Conventions: Core Tables Attribution and Soft Deletion (3.42ms)
✔ Database Constraints: Duplicate Prevention and Range Validation (0.89ms)
✔ Audit Coverage: Critical Operations Covered by Audit Triggers (0.51ms)
✔ PII and Secret Redaction: Verification of Redacted Fields (0.64ms)
✔ Audit Immutability & Privileged Role Boundaries (0.51ms)
✔ Query Optimization: Composite and Filtered Indexes Catalog (0.78ms)
✔ Row Level Security (RLS): Enabled on All New and Core Tables (0.31ms)
✔ Additive Safety: No Destructive Commands in Main Migration (0.30ms)
✔ Rollback Instructions: Documented and Syntactically Coherent (0.11ms)
✔ Offline Queue: Durable Persistence & Restart Recovery (2.23ms)
✔ Retention Policy: Purges Expired Synced Mutations while Preserving Pending/Failed (0.13ms)
✔ Sync Engine: Exponential Backoff Formula & Retry Cap Invariant (0.05ms)
✔ Data Integrity: Idempotency De-duplication vs Business Conflict Classification (0.07ms)
✔ Security Boundary: User Isolation in Local Mutation Queue (0.08ms)
✔ Attendance Event Integrity: Device Timestamp vs Server Receipt Invariants (0.39ms)
✔ Security Invariant: Offline Store Does Not Store Passwords or Service Keys (0.19ms)
✔ Offline Queue: Stalled SYNCHRONIZING Recovery & Pending Isolation from FAILED (0.13ms)
✔ Authentication: Offline Employee Profile Caching & Fallback Invariant (0.38ms)
✔ Role Model: Seven Agreed Account Types (5.22ms)
✔ Migration DDL: Seven-Role Constraint & Safe Data Migration (0.14ms)
✔ Migration DDL: Security Definer Helper Functions (0.10ms)
✔ Migration DDL: Self-Role Escalation Protection (0.06ms)
✔ Migration DDL: Audit Logging Engine & Trigger Coverage (0.08ms)
✔ Migration DDL: RLS Policy Security Baseline (0.07ms)
✔ Database Schema Synchronization: TypeScript Types (4.19ms)
✔ Simulated Authorization Logic: Requester vs. Approver Separation (0.08ms)
✔ Simulated Authorization Logic: Attendance Check-out Invariants (0.12ms)
✔ Corrective Migration DDL: Role Quarantine & Approval Scoping Hardening (0.42ms)
✔ Simulated Authorization Logic: Cross-District and Cross-Block Approval Isolation (0.09ms)

Total: 48 passed, 0 failed, 0 skipped (Duration: 181ms)
```

Additionally, `npm run type-check` (`tsc --noEmit`) completed with **0 errors**, verifying type compatibility between `src/types/database.ts` and the UI application.

### 8.2 Tests That Require a Live Staging Database
Because no staging Supabase instance with administrative credentials was connected during this test run, the following verification items **have not been executed against a live database**:
1. Applying `20261024000006_data_foundation_integrity_and_audit_hardening.sql` using `psql` or `supabase db push`.
2. Verifying that `chk_attendance_checkout_after_checkin` throws an error on `check_out_time < check_in_time`.
3. Verifying that inserting into `attendance_records` actually fires `trg_audit_attendance` and creates a row in `system_activity_logs`.
4. Testing real RLS boundaries across all 7 account types using authenticated Supabase client sessions.
5. Verifying that `TRUNCATE` and `DELETE` on `system_activity_logs` are blocked for ordinary application users.

---

## 9. Required Corrective Actions

Prior to promoting Phase 4 to staging or production, the following corrective migration must be applied:

### Action 1: Reconcile `live_database_setup.sql` with Migration 6
Remove the redundant `total_claimed_expenses` column from `tour_reports` in `live_database_setup.sql`, and align `trainings`, `training_nominations`, and `training_participations` to the exact columns defined in `src/types/database.ts` and Migration 6.

### Action 2: Fix RLS Policies for Training and Task Modules
Execute corrective DDL:
```sql
-- 1. Training Nominations Update Policy
CREATE POLICY "Nominations update managers" ON training_nominations
    FOR UPDATE TO authenticated
    USING (
        is_super_admin()
        OR get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    );

-- 2. Training Participations Insert and Update Policies
CREATE POLICY "Participations manage managers" ON training_participations
    FOR ALL TO authenticated
    USING (
        is_super_admin()
        OR get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    )
    WITH CHECK (
        is_super_admin()
        OR get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    );

-- 3. Restrict Task Creation to Managers Only
DROP POLICY IF EXISTS "Tasks insert managers" ON assigned_tasks;
CREATE POLICY "Tasks insert managers" ON assigned_tasks
    FOR INSERT TO authenticated
    WITH CHECK (
        (assigned_by_id = get_auth_employee_id()
         AND get_auth_user_role() IN ('SUPER_ADMIN', 'PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER'))
        OR is_super_admin()
    );
```

### Action 3: Resolve Attendance Regularisation Rejection Lockout
```sql
-- Replace strict unique constraint with partial active-state index
ALTER TABLE attendance_regularisations DROP CONSTRAINT IF EXISTS uq_regularisation_employee_date;
CREATE UNIQUE INDEX IF NOT EXISTS uq_regularisation_active_punch
    ON attendance_regularisations (employee_id, attendance_date)
    WHERE approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED');
```

### Action 4: Statement-Level Audit Truncate Guard
```sql
REVOKE TRUNCATE ON system_activity_logs FROM PUBLIC, authenticated, anon;

DROP TRIGGER IF EXISTS trg_protect_truncate_system_activity_logs ON system_activity_logs;
CREATE TRIGGER trg_protect_truncate_system_activity_logs
    BEFORE TRUNCATE ON system_activity_logs
    FOR EACH STATEMENT EXECUTE FUNCTION fn_protect_audit_logs();
```

### Action 5: Reconcile Documentation
Update `docs/database-design.md` and `docs/audit-policy.md` to remove references to `actor_id`, `actor_role`, `old_values`, `new_values`, and `user_roles`, replacing them with `performed_by_user_id`, `old_data`, `new_data`, and `employees.primary_role`.

---

## 10. Explicit Production-Readiness Blockers

The following items are **HARD BLOCKERS** that prevent production release:

1. **[BLOCKER-1] Migration / Setup Script Divergence:** `live_database_setup.sql` contains conflicting column definitions and must be reconciled before deployment.
2. **[BLOCKER-2] Inoperable Training Management RLS:** `training_nominations` and `training_participations` cannot be written to by any role under current RLS policies.
3. **[BLOCKER-3] Task Assignment Privilege Inversion:** Subordinate employees can currently assign arbitrary tasks to senior management.
4. **[BLOCKER-4] Regularisation Rejection Deadlock:** Rejected attendance regularisations permanently lock employees out of resubmission.
5. **[BLOCKER-5] Absence of Live Database Verification:** No test has verified that the SQL runs error-free against an actual PostgreSQL 15+ engine.

---

### Conclusion & Next Steps
Phase 4 successfully delivers the necessary structural data expansion and security foundations. However, the production blockers identified above must be remediated in a targeted bugfix migration prior to advancing to Phase 5. In accordance with the audit guidelines, work is now paused pending review of this report.
