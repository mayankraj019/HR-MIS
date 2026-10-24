# Phase 4 Remediation Report: Database Remediation, Security Hardening, and Schema Reconciliation

**Project:** BAIF HR MIS (Swayamshree Project 2.0 - BAIF Livelihoods Gujarat)  
**Document Version:** 1.0.0  
**Date:** 2026-10-24  
**Author:** Antigravity AI Engineering / Data Architecture  
**Scope:** Remediation of findings documented in `docs/phase-4-independent-verification-report.md`  

---

## 1. Executive Summary

Following the independent security audit and verification of Phase 4 (Foundation Hardening), this remediation cycle executed targeted corrections for all confirmed database defects, authorization vulnerabilities, schema divergences, and documentation mismatches. 

The remediation strictly preserved existing Phase 1A, 1B, and 1C implementations, maintained the established 7-persona role architecture (`SUPER_ADMIN`, `STATE_MANAGER`, `DISTRICT_MANAGER`, `BLOCK_MANAGER`, `PROGRAMME_MANAGER`, `FIELD_OFFICER`, `MIS_MANAGER`), and avoided destructive changes to live database schemas.

Schema corrections were introduced through an authoritative additive migration:
[`supabase/migrations/20261024000007_phase4_data_foundation_remediation.sql`](file:///Users/MAYANKRAJ/Desktop/HRMIS/supabase/migrations/20261024000007_phase4_data_foundation_remediation.sql)

The standalone deployment script [`supabase/live_database_setup.sql`](file:///Users/MAYANKRAJ/Desktop/HRMIS/supabase/live_database_setup.sql) was reconciled to mirror the migration sequence identically.

---

## 2. Status of Original Verification Findings

| Finding ID | Severity | Title | Remediation Status | Summary of Implemented Correction |
| :--- | :--- | :--- | :--- | :--- |
| **SEC-01** | HIGH | Missing RLS Policies on Training Modules | **FIXED** | Implemented missing `INSERT` and `UPDATE` policies for `training_nominations` and `training_participations`. Restricts nomination approvals to authorized managers, forbids self-approval (`employee_id != get_auth_employee_id()`), and permits employee self-withdrawal. |
| **DAT-01** | HIGH | Migration and Live Setup Script Divergence | **FIXED** | Reconciled `tour_reports` to canonical `total_expenses_claimed`. Migration 7 migrates and drops legacy `total_claimed_expenses`. Added `training_category` to `trainings` in migration, setup script, and TypeScript types. |
| **SEC-02** | HIGH | Unrestricted Task Assignment | **FIXED** | Hardened `assigned_tasks` `INSERT` policy. Enforces that the assigner holds a manager role (`PROGRAMME_MANAGER`, `STATE_MANAGER`, `DISTRICT_MANAGER`, `BLOCK_MANAGER`), and the assignee is either in their reporting hierarchy, assigned district, or assigned project. |
| **DAT-02** | HIGH | Attendance Regularisation Resubmission Deadlock | **FIXED** | Replaced table-level unique constraint `uq_regularisation_employee_date` with partial unique index `uq_regularisation_active_punch` filtering on `approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED')`. Added `UPDATE` policy allowing employees to edit `DRAFT` or `REJECTED` requests. |
| **SEC-03** | HIGH | Scope Leakage in Attendance Regularisations | **FIXED** | Removed unscoped global access for Programme and State Managers. Programme Managers are strictly scoped to assigned projects via `employee_project_mappings`. State, District, and Block Managers are scoped to reporting subordinates or home districts. |
| **SEC-04** | HIGH | Incomplete Audit Log Immutability (TRUNCATE) | **FIXED** | Issued `REVOKE TRUNCATE, UPDATE, DELETE ON system_activity_logs FROM PUBLIC, authenticated, anon;` and deployed a `BEFORE TRUNCATE ... FOR EACH STATEMENT` trigger executing `fn_protect_audit_logs()`. |
| **SEC-05** | MEDIUM | Employee Document Classification Tampering | **FIXED** | Hardened `employee_documents` `INSERT` policy. Standard employees can only upload KYC/credentials (`IDENTITY_PROOF`, `ACADEMIC_CREDENTIAL`, `OTHER`) under `TIER_2_INTERNAL` or `TIER_3_CONFIDENTIAL`. Sensitive corporate documents require `SUPER_ADMIN`. |
| **DAT-03** | MEDIUM | Undefined Overnight Attendance Model | **FIXED (ARCHITECTURAL SPECIFICATION)** | Documented and verified session-anchoring model: overnight shifts are keyed by Day 1 `attendance_date`. Constraint `check_out_time >= check_in_time` functions across calendar days. Offline sync and client update Day 1 row. |
| **DAT-04** | LOW | Daily Activity Duration Discrepancy | **FIXED (DOCUMENTATION ALIGNED)** | Reconciled documentation with schema: `chk_daily_activities_duration` allows `(0.0, 24.0]` hours to support multi-shift emergency field duties. |
| **DOC-01** | MEDIUM | Documentation Mismatch & Phantom Schema | **FIXED** | Rewrote `docs/audit-policy.md` and `docs/database-design.md`. Removed references to phantom columns (`actor_id`, `actor_role`, `old_values`, `new_values`), tables (`user_roles`), and quarantined roles (`PROGRAM_COORDINATOR`, `HR_ADMIN`). |
| **TST-01** | MEDIUM | Absence of Real PostgreSQL Tests | **PARTIALLY FIXED (ENVIRONMENT BOUND)** | Expanded automated test suite from 46 to 56 tests covering all DDL invariants, triggers, and RLS rules. Real database integration tests remain blocked by absence of local Docker daemon / live PostgreSQL connection. |

---

## 3. Detailed Root Causes & Implemented Corrections

### 3.1 SEC-01 — Missing RLS Policies on Training Modules
* **Root Cause:** Migration `20261024000006` enabled RLS on `training_nominations` and `training_participations` but provided only `SELECT` and `INSERT` policies for nominations and only `SELECT` policies for participations. In PostgreSQL, missing policies result in default-deny for `UPDATE` operations, making it impossible for managers to approve nominations or record participation evaluations.
* **Correction Implemented:** Migration `20261024000007` added:
  1. `Nominations update managers`: Permits managers in hierarchy or geographic scope to update nomination status (`APPROVED`, `REJECTED`). Strictly enforces `employee_id != public.get_auth_employee_id()` to prevent self-approval.
  2. `Nominations withdraw own`: Allows the nominated employee to change their pending nomination (`NOMINATED`) to `WITHDRAWN`.
  3. `Participations insert managers`: Allows managers to enroll participants.
  4. `Participations update managers`: Allows managers to mark attendance, record completion, and score evaluations.
  5. `Participations update own feedback`: Allows attending employees to submit self-evaluations and post-training feedback.

### 3.2 DAT-01 — Schema Drift Between Migrations and Live Setup Script
* **Root Cause:** In the initial migration `20261023000001_initial_schema.sql`, `tour_reports` defined `total_expenses_claimed NUMERIC(10, 2)`. However, `live_database_setup.sql` defined `total_expense_claimed`, while a later script introduced `total_claimed_expenses`. Furthermore, `trainings.training_category` was present in documentation but omitted from migration DDL.
* **Correction Implemented:**
  1. Migration `20261024000007` migrates existing data from `total_claimed_expenses` to canonical `total_expenses_claimed` (if present) and drops `total_claimed_expenses CASCADE`.
  2. Replaced `total_expense_claimed` with canonical `total_expenses_claimed NUMERIC(10, 2) NOT NULL DEFAULT 0.00` in `supabase/live_database_setup.sql`.
  3. Added `ALTER TABLE public.trainings ADD COLUMN IF NOT EXISTS training_category TEXT;` in migration 7.
  4. Updated `src/types/database.ts` to include `training_category: string | null` in `trainings` Row, Insert, and Update definitions.

### 3.3 SEC-02 — Unrestricted Task Assignment
* **Root Cause:** The `Tasks insert managers` policy in migration 6 had a trivial predicate: `WITH CHECK (assigned_by_id = get_auth_employee_id() OR is_super_admin())`. Any authenticated user could assign arbitrary tasks to executive leadership without role or hierarchy checks.
* **Correction Implemented:** Migration `20261024000007` replaced this policy with:
  ```sql
  CREATE POLICY "Tasks insert managers" ON public.assigned_tasks
      FOR INSERT TO authenticated
      WITH CHECK (
          public.is_super_admin()
          OR (
              assigned_by_id = public.get_auth_employee_id()
              AND public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
              AND (
                  employee_id IN (
                      SELECT id FROM public.employees WHERE reporting_manager_id = public.get_auth_employee_id()
                  )
                  OR employee_id IN (
                      SELECT id FROM public.employees WHERE home_district_id = ANY(public.get_auth_user_district_ids())
                  )
                  OR employee_id IN (
                      SELECT ep.employee_id FROM public.employee_project_mappings ep
                      WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
                        AND ep.is_active = TRUE
                  )
              )
          )
      );
  ```

### 3.4 DAT-02 & SEC-03 — Attendance Regularisation Deadlock & Scope Leakage
* **Root Cause:** 
  - `DAT-02`: A hard table constraint `UNIQUE (employee_id, attendance_date)` prevented an employee from submitting a corrected regularisation if their previous request for that date had been `REJECTED` or `CANCELLED`.
  - `SEC-03`: The `SELECT` policy allowed any user with role `PROGRAMME_MANAGER` or `STATE_MANAGER` to read all regularisations across the entire state and all unassigned projects globally.
* **Correction Implemented:**
  1. Dropped `uq_regularisation_employee_date` constraint and introduced partial unique index:
     ```sql
     CREATE UNIQUE INDEX IF NOT EXISTS uq_regularisation_active_punch
         ON public.attendance_regularisations (employee_id, attendance_date)
         WHERE approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED');
     ```
  2. Implemented `Regularisations update own draft or cancel` allowing an employee to modify their `DRAFT` or `REJECTED` regularisation or cancel it.
  3. Scoped `Regularisations read own or scoped management` so that `PROGRAMME_MANAGER` can only read regularisations for employees mapped to their active projects (`employee_project_mappings`), and `STATE_MANAGER`, `DISTRICT_MANAGER`, and `BLOCK_MANAGER` are scoped to their reporting tree or assigned districts.

### 3.5 SEC-04 — Statement-Level Truncate Protection for Audit Logs
* **Root Cause:** A PostgreSQL row-level trigger (`BEFORE UPDATE OR DELETE ... FOR EACH ROW`) does not intercept `TRUNCATE` operations because `TRUNCATE` does not fire row triggers. Standard authenticated roles could potentially truncate `system_activity_logs`.
* **Correction Implemented:**
  1. Engine-level least privilege grant revocation:
     ```sql
     REVOKE TRUNCATE, UPDATE, DELETE ON public.system_activity_logs FROM PUBLIC, authenticated, anon;
     ```
  2. Attached statement-level trigger:
     ```sql
     CREATE TRIGGER trg_protect_truncate_system_activity_logs
         BEFORE TRUNCATE ON public.system_activity_logs
         FOR EACH STATEMENT EXECUTE FUNCTION public.fn_protect_audit_logs();
     ```
  3. Reconciled `live_database_setup.sql` Section 14 to include the same statements.

### 3.6 SEC-05 — Employee Document Upload Classification Gating
* **Root Cause:** The `employee_documents` `INSERT` policy allowed any employee to insert records with arbitrary `classification_tier` (e.g. `TIER_1_PUBLIC`) or sensitive `document_type` (e.g. `APPRAISAL_LETTER`).
* **Correction Implemented:** Migration `20261024000007` restricted employee self-upload:
  ```sql
  CREATE POLICY "Documents insert own or super admin" ON public.employee_documents
      FOR INSERT TO authenticated
      WITH CHECK (
          public.is_super_admin()
          OR (
              employee_id = public.get_auth_employee_id()
              AND uploaded_by_user_id = auth.uid()
              AND document_type IN ('IDENTITY_PROOF', 'ACADEMIC_CREDENTIAL', 'OTHER')
              AND classification_tier IN ('TIER_2_INTERNAL', 'TIER_3_CONFIDENTIAL')
          )
      );
  ```
  Management access was simultaneously scoped so that in-scope reporting managers can only view operational tiers (`TIER_1_PUBLIC`, `TIER_2_INTERNAL`), while high-sensitivity KYC and confidential letters require `SUPER_ADMIN`.

---

## 4. Summary of Files Changed

| File Path | Description of Changes |
| :--- | :--- |
| `supabase/migrations/20261024000007_phase4_data_foundation_remediation.sql` | **New additive corrective migration.** Implements SEC-01 through SEC-05 and DAT-01 through DAT-03. |
| `supabase/live_database_setup.sql` | Reconciled Sections 5, 12, 13, 14, and 16 to match migration 7 DDL, constraints, triggers, and RLS policies. |
| `src/types/database.ts` | Added `training_category` to `trainings` table Row, Insert, and Update type definitions. |
| `docs/database-design.md` | Replaced phantom columns and tables. Added Overnight Attendance section, documented partial index and actual RLS roles. |
| `docs/audit-policy.md` | Replaced phantom schema with actual PostgreSQL columns (`performed_by_user_id`, `old_data`, `new_data`, `performed_at`). Documented TRUNCATE protection trigger. |
| `tests/database-integrity.test.mjs` | Added 10 automated test suites verifying migration 7 DDL, setup script reconciliation, and documentation consistency. |

---

## 5. Verification Commands & Actual Test Results

All verification commands were executed directly in the project workspace:

### 5.1 Automated Test Suite (`npm test`)
* **Command:** `npm test` (`tsx --test tests/architecture.test.mjs tests/security.test.mjs tests/auth.test.mjs tests/offline-sync.test.mjs tests/database-integrity.test.mjs`)
* **Result:** **PASS** (56 passing tests, 0 failures, duration 165ms)
* **Coverage Highlights:**
  - `SEC-04 Remediation: Statement-Level TRUNCATE Protection & Privilege Revocation` — PASS
  - `DAT-02 & SEC-03 Remediation: Attendance Regularisation Partial Unique Index & Scoping` — PASS
  - `SEC-01 Remediation: Training Nominations & Participations RLS Enforcement` — PASS
  - `SEC-02 Remediation: Task Assignment Hierarchy & Scoping Verification` — PASS
  - `SEC-05 Remediation: Employee Document Upload Tiers & Classification Server Gating` — PASS
  - `DAT-01 Remediation: Tour Reports Canonical Expense Column Reconciliation` — PASS
  - `DOC-01 Remediation: Documentation Free of Phantom Columns and Tables` — PASS

### 5.2 TypeScript Type Checking (`npm run type-check`)
* **Command:** `npm run type-check` (`tsc --noEmit`)
* **Result:** **PASS** (Exit Code 0, 0 compilation errors)

### 5.3 ESLint Linting (`npm run lint`)
* **Command:** `npm run lint` (`next lint`)
* **Result:** **PASS** ("No ESLint warnings or errors", Exit Code 0)

### 5.4 Production Web Build (`npm run build:web`)
* **Command:** `npm run build:web` (`next build`)
* **Result:** **PASS** (All 14 static routes compiled and optimized, Exit Code 0)

### 5.5 Production Mobile Build (`npm run build:mobile`)
* **Command:** `npm run build:mobile` (`NEXT_PUBLIC_APP_TARGET=mobile next build`)
* **Result:** **PASS** (Mobile bundle compiled and optimized, Exit Code 0)

---

## 6. Test Counts by Category

| Category | Description | Count | Result |
| :--- | :--- | :---: | :---: |
| **Static / Source Inspection** | AST and Regex analysis of DDL, migrations, RLS policies, triggers, and documentation invariants. | 38 | **38 PASS** |
| **Unit Tests** | Discrete utility, formatting, error mapping, and status transition evaluations. | 9 | **9 PASS** |
| **Mocked / In-Memory Tests** | Simulated auth state machines, offline sync queue backoff, and PII redaction algorithms. | 9 | **9 PASS** |
| **Real PostgreSQL Tests** | Direct queries against disposable local PostgreSQL container running real engine triggers/RLS. | 0 | **BLOCKED (No Docker)** |
| **Live Supabase Tests** | Network calls against provisioned Supabase cloud project. | 0 | **NOT PERMITTED (Pre-staging)** |
| **Total Automated Tests** | Total test assertions in test runner. | **56** | **56 PASS** |

### Environmental Limitation Explanation:
The developer environment host (`mac`) does not currently have an active Docker daemon (`unix:///Users/MAYANKRAJ/.docker/run/docker.sock: connect: no such file or directory`) or a local PostgreSQL CLI (`psql`). Consequently, tests against a real PostgreSQL engine cannot be executed in this local session. They must be executed during the isolated staging deployment gate.

---

## 7. Remaining Risks & Client Decisions

1. **Overnight Attendance Shift Pairing (DAT-03):**
   - *Current Implementation:* Check-out updates the Day 1 session record.
   - *Client Decision Needed:* Confirm whether field staff who perform shift work spanning midnight (e.g. 21:00 to 05:00) require an automated session-pairing trigger on check-in, or if the standard update-by-id mechanism via the mobile UI is sufficient.
2. **Attendance Regularisation Resubmission Limit (DAT-02):**
   - *Current Implementation:* Partial index allows an employee to resubmit after each rejection without arbitrary numerical caps.
   - *Client Decision Needed:* Confirm whether a maximum retry limit (e.g. 3 attempts per punch date) should be enforced in business logic.
3. **Task Assignment Delegation to Non-Subordinates (SEC-02):**
   - *Current Implementation:* Managers can only assign tasks to subordinates in their direct reporting tree, assigned district, or assigned project. Peer-to-peer or cross-department task assignment is blocked.
   - *Client Decision Needed:* Confirm if horizontal task collaboration between peer Field Officers across projects is required.

---

## 8. Steps Required Before Staging Validation

Before promoting to the isolated staging environment:
1. Ensure the Supabase CLI is authenticated against the staging project:
   ```bash
   supabase link --project-ref <staging-ref>
   ```
2. Apply the migration sequence up through `20261024000007`:
   ```bash
   supabase db push
   ```
3. Execute real PostgreSQL integration tests against the staging instance using test runner service roles and impersonated JWT tokens:
   - Test `TRUNCATE` rejection on `system_activity_logs`.
   - Test cross-district regularisation isolation with authenticated user contexts.
   - Test task assignment across non-reporting roles.
4. Verify mobile app offline sync against the staging REST endpoint.

---

## 9. Production Readiness Status

**Current Status:** **CONDITIONAL PASS — READY FOR ISOLATED STAGING VALIDATION**  
**Production Deployment:** **BLOCKED** pending:
1. Successful migration execution and live policy verification in the isolated staging environment.
2. Client confirmation of the three remaining operational decisions listed in Section 7.
