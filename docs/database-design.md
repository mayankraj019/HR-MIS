# HR MIS Database Design & Foundation Specification

**Document Version:** 2.1.0  
**Status:** Approved & Remediated (Phase 4 Foundation Hardening)  
**Target Environment:** PostgreSQL 15+ / Supabase (with PostGIS extensions)  
**Classification:** Core Data Foundation Architecture  

---

## 1. Executive Summary

This document establishes the relational data architecture, schema conventions, integrity constraints, indexing strategies, and security boundaries for the BAIF Institute for Sustainable Livelihoods and Development (BISLD) Human Resource Management Information System (HR MIS).

The shared data foundation is designed around **high data integrity**, **offline-first sync resilience**, **strict geographic multi-tenancy**, and **zero-trust auditability**. All modifications are managed via additive, non-breaking migrations (`supabase/migrations/20261024000006_data_foundation_integrity_and_audit_hardening.sql` and `supabase/migrations/20261024000007_phase4_data_foundation_remediation.sql`) ensuring full backward compatibility and strict security policy enforcement.

---

## 2. Core Conventions & Standards

To ensure cross-module reliability and eliminate inconsistencies across functional modules, every database entity strictly adheres to the following conventions:

### 2.1 Identifiers & Primary Keys
* **Standard:** All tables use universally unique identifiers (`UUIDv4`) as primary keys generated via PostgreSQL `gen_random_uuid()`.
* **Rationale:** Eliminates serial ID exhaustion, prevents cross-tenant enumeration attacks, and supports offline client generation of conflict-free entity keys during synchronization.
* **Format:** `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`

### 2.2 Timestamps & Lifecycle Triggers
* **Standard:** Every mutable table includes dual UTC timestamps:
  * `created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP`
  * `updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP`
* **Trigger Automation:** Changes to `updated_at` are enforced by the trigger `trg_set_updated_at` calling `public.fn_set_updated_at()`:
  ```sql
  CREATE OR REPLACE FUNCTION public.fn_set_updated_at()
  RETURNS TRIGGER AS $$
  BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
  END;
  $$ LANGUAGE plpgsql;
  ```

### 2.3 Attribution & Audit References
* **Standard:** Mutation attribution is recorded via nullable foreign keys to `auth.users(id)`:
  * `created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL`
  * `updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL`
* **Rationale:** Tracks the authenticated actor without causing cascading deletes if an administrative or staff user account is decommissioned.

### 2.4 Status Fields & Lifecycle State Machines
* **Standard:** All lifecycle status fields are stored as `TEXT` constrained by explicit PostgreSQL `CHECK` constraints.
* **Rationale:** Allows controlled enum evolution without requiring complex PostgreSQL `ALTER TYPE ... ADD VALUE` schema locks that block writes during live migrations.
* **Key Lifecycle Constraints:**
  * `employees.is_active` (`BOOLEAN DEFAULT true`)
  * `account_requests.status` (`'PENDING'`, `'APPROVED'`, `'REJECTED'`)
  * `attendance_records.sync_status` (`'PENDING'`, `'SYNCED'`, `'FAILED'`)
  * `attendance_regularisations.approval_status` (`'DRAFT'`, `'SUBMITTED'`, `'APPROVED'`, `'REJECTED'`, `'CANCELLED'`)
  * `leave_requests.approval_status` (`'DRAFT'`, `'SUBMITTED'`, `'APPROVED'`, `'REJECTED'`, `'CANCELLED'`)
  * `tour_plans.approval_status` (`'DRAFT'`, `'SUBMITTED'`, `'APPROVED'`, `'REJECTED'`, `'CANCELLED'`)
  * `tour_reports.approval_status` (`'DRAFT'`, `'SUBMITTED'`, `'APPROVED'`, `'REJECTED'`)
  * `trainings.status` (`'SCHEDULED'`, `'IN_PROGRESS'`, `'COMPLETED'`, `'CANCELLED'`)
  * `training_nominations.status` (`'NOMINATED'`, `'APPROVED'`, `'REJECTED'`, `'WITHDRAWN'`)
  * `assigned_tasks.status` (`'PENDING'`, `'IN_PROGRESS'`, `'COMPLETED'`, `'CANCELLED'`)

### 2.5 Soft Deletion, Deactivation & Archival
* **Hard Deletes Disallowed:** Transactional records, employee profiles, attendance logs, and documents must never be hard-deleted.
* **Mechanisms:**
  * **Employee Profiles:** Deactivation is tracked using `is_active = false`, `deactivated_at TIMESTAMPTZ`, and `deactivated_by UUID REFERENCES auth.users(id)`.
  * **Operational Records:** Archival is tracked using `is_archived BOOLEAN NOT NULL DEFAULT false`.
* **Queries:** Client queries and RLS policies default to `WHERE is_archived = false` to preserve high query selectivity and operational clean-views.

### 2.6 Geographic & Multi-Tenant Scoping
* **Hierarchy:** `states` -> `districts` -> `blocks` -> `panchayats` -> `villages`.
* **Project Scope:** `projects` linked with `project_locations` (linking projects to states, districts, and blocks) and `employee_project_mappings` (allocating staff to projects).
* **Isolation Pattern:** Geographic coordinates are stored as both latitude/longitude decimal pairs and PostGIS geometries (`location GEOMETRY(Point, 4326)`), enabling spatial geofencing for field attendance and village coverage.

---

## 3. Entity Domain Architecture

```mermaid
erDiagram
    STATES ||--o{ DISTRICTS : contains
    DISTRICTS ||--o{ BLOCKS : contains
    BLOCKS ||--o{ PANCHAYATS : contains
    PANCHAYATS ||--o{ VILLAGES : contains
    
    USERS ||--o| EMPLOYEES : "profile of"
    EMPLOYEES ||--o{ EMPLOYEES : "reports to"
    EMPLOYEES ||--o{ ATTENDANCE_RECORDS : "logs"
    EMPLOYEES ||--o{ ATTENDANCE_REGULARISATIONS : "requests"
    EMPLOYEES ||--o{ FIELD_VISITS : "executes"
    EMPLOYEES ||--o{ DAILY_ACTIVITIES : "submits"
    EMPLOYEES ||--o{ LEAVE_REQUESTS : "applies"
    EMPLOYEES ||--o{ LEAVE_LEDGER : "balance for"
    EMPLOYEES ||--o{ TOUR_PLANS : "plans"
    TOUR_PLANS ||--o| TOUR_REPORTS : "reports"
    EMPLOYEES ||--o{ EMPLOYEE_DOCUMENTS : "holds"
    EMPLOYEES ||--o{ ASSIGNED_TASKS : "assigned"
    
    TRAININGS ||--o{ TRAINING_NOMINATIONS : "nominates"
    TRAININGS ||--o{ TRAINING_PARTICIPATIONS : "records"
    COMMUNITY_INSTITUTIONS ||--o{ FIELD_VISITS : "visited in"
    
    SYSTEM_ACTIVITY_LOGS }o--|| USERS : "performed_by_user_id"
```

### 3.1 Organizational & Geographic Foundation
* `states` — Master state records (code, name, active flag).
* `districts` — District boundaries linked to states.
* `blocks` — Administrative block units linked to districts.
* `panchayats` — Gram Panchayat entities linked to blocks.
* `villages` — Revenue villages with Census codes and lat/long coordinates.
* `community_institutions` — Community-based organizations (SHGs, VOs, CLFs, FPOs, User Groups) targeted by BAIF field initiatives.

### 3.2 Human Capital & Access Management
* `users` (`auth.users`) — Supabase managed authentication records.
* `employees` — Core authoritative employee master. Stores the 11 client-required operational attributes:
  1. **Employee ID:** `employee_code` (TEXT UNIQUE NOT NULL, indexed format e.g. `BAIF-XXX`).
  2. **Name:** `full_name` (TEXT NOT NULL).
  3. **Designation:** `designation` (TEXT NOT NULL).
  4. **Department:** `department` (TEXT).
  5. **Project / Programme:** Linked via authoritative `employee_project_mappings` relation (allocated to Swayamshree Project 2.0 or other programmes).
  6. **District / Block:** Anchored via `home_district_id` (UUID REFERENCES `geographic_districts`), `home_block_id` (UUID REFERENCES `geographic_blocks`), and multi-scope `employee_geography_mappings`.
  7. **Joining Date:** `joining_date` (DATE).
  8. **Employment Type:** `employment_type` (TEXT CHECK in `'REGULAR'`, `'CONTRACTUAL'`, `'CONSULTANT'`, `'INTERN'`, `'PROBATIONARY'`).
  9. **Qualification:** `qualification` (TEXT).
  10. **Contact Details:** `official_email` (TEXT UNIQUE NOT NULL), `phone_number` (TEXT NOT NULL), `personal_email` (TEXT), `emergency_contact_name` (TEXT), `emergency_contact_phone` (TEXT), `blood_group` (TEXT).
  11. **Reporting Manager:** `reporting_manager_id` (UUID REFERENCES `employees(id)`).
* **Hierarchy & Integrity Triggers (Phase 5):**
  * `trg_validate_employee_reporting` (`fn_validate_employee_reporting`): Enforces active manager validation, eligible management role verification (`SUPER_ADMIN`, `PROGRAMME_MANAGER`, `STATE_MANAGER`, `DISTRICT_MANAGER`, `BLOCK_MANAGER`), prohibits self-reporting (`NEW.reporting_manager_id = NEW.id`), and implements recursive cycle detection up to 30 levels.
  * `trg_enforce_employee_field_security` (`fn_enforce_employee_field_security`): Restricts self-service updates by non-super-admins to contact fields only (`phone_number`, `personal_email`, `emergency_contact_name`, `emergency_contact_phone`, `blood_group`). Rejects unauthorized changes to official attributes with SQLSTATE `42501`.
  * `trg_protect_employees_hard_delete` (`fn_protect_employees_hard_delete`): Strictly prevents `DELETE` operations on employee records (SQLSTATE `23504`), enforcing soft-deactivation (`is_active = FALSE`, `deactivated_at`, `deactivated_by`) to ensure historical transactional integrity across attendance, leave, tasks, and audit logs.
* **Role Binding Architecture:** The platform stores each employee's active role on `employees.primary_role`. There is no auxiliary `user_roles` table. Multi-role delegation is handled via explicit supervisory and project mappings (`employee_project_mappings`).
* `account_requests` — Self-service onboarding and registration workflow with administrative approvals.

### 3.3 Attendance, Time & Field Operations
* `attendance_records` — Daily punch-in/out records capturing timestamp, device geolocation, geofence radius check (`is_within_geofence`), sync status, and verification notes.
* **Overnight Attendance Architecture (DAT-03):**
  * Attendance records are uniquely identified by `(employee_id, attendance_date, attendance_type)`.
  * For shifts spanning midnight (e.g. check-in at 21:00 Day 1, checkout at 05:00 Day 2), the record is anchored to the check-in calendar day (`attendance_date = Day 1`).
  * The check-out timestamp (`check_out_time`) reflects the actual next-day timestamp (`2026-10-25 05:00:00+00`).
  * The check constraint `chk_attendance_checkout_after_checkin` (`check_out_time > check_in_time`) operates on full timestamps (`TIMESTAMPTZ`) and naturally succeeds across midnight.
  * Mobile and offline sync engines must issue an `UPDATE` to the existing Day 1 session record rather than creating an orphan Day 2 check-in row.
* `attendance_regularisations` — Disputed attendance correction workflow with justification, approval lineage, and punch-override audit trail.
  * **Resubmission Lifecycle (DAT-02):** Duplicate protection is governed by a partial unique index:
    `uq_regularisation_active_punch ON attendance_regularisations (employee_id, attendance_date) WHERE approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED')`
    This guarantees no duplicate active requests can exist for the same punch date while permitting rejected or cancelled requests to be corrected and resubmitted.
* `field_visits` — On-site village and institution visits with GPS check-in/check-out, purpose, and outcomes.
* `daily_activities` — Operational timesheets logging hours spent against specific project interventions.

### 3.4 Leave & Movement Management
* `leave_types` — Configurable leave quotas (Casual, Sick, Earned, Maternity, Paternity, Bereavement) with annual quotas and carry-forward rules.
* `leave_requests` — Employee leave applications with multi-tier approval states (`DRAFT`, `SUBMITTED`, `APPROVED`, `REJECTED`, `CANCELLED`).
* `leave_ledger` — Immutable double-entry balance tracking per employee per leave type (credits, debits, adjustments).
* `tour_plans` — Advance travel requests with geographic itinerary, purpose, and budget estimate (`approval_status`).
* `tour_reports` — Post-travel claims and reports with verified actuals and manager approval. Canonical expense field is `total_expenses_claimed`.

### 3.5 Capacity Building & Task Management
* `trainings` — Training calendar master (title, description, training_category, organizer, venue, dates, max_participants).
* `training_nominations` — Employee nominations by managers with approval workflow (`NOMINATED`, `APPROVED`, `REJECTED`, `WITHDRAWN`).
* `training_participations` — Actual attendance, completion status, evaluation scores, and employee feedback.
* `assigned_tasks` — Work distribution and action items with priority (`LOW`, `MEDIUM`, `HIGH`, `URGENT`), due dates, and progress percentage. Assigned by managers to subordinates within their reporting hierarchy or geographic/project scope.

### 3.6 Document Management & DPDP Compliance
* `employee_documents` — Secure document registry for educational credentials, service letters, certificates, and identity proofs.
  * **Classification Tiers:** `TIER_1_PUBLIC`, `TIER_2_INTERNAL`, `TIER_3_CONFIDENTIAL`, `TIER_4_RESTRICTED`.
  * **Document Types:** `IDENTITY_PROOF`, `ACADEMIC_CREDENTIAL`, `APPOINTMENT_LETTER`, `CONTRACT`, `APPRAISAL_LETTER`, `EXIT_CLEARANCE`, `DISCIPLINARY`, `OTHER`.
  * **Upload & Access Policy (SEC-05):** Standard employees can only upload KYC and academic documents (`IDENTITY_PROOF`, `ACADEMIC_CREDENTIAL`, `OTHER`) under `TIER_2_INTERNAL` or `TIER_3_CONFIDENTIAL`. High-sensitivity corporate instruments (`APPOINTMENT_LETTER`, `CONTRACT`, `APPRAISAL_LETTER`, `EXIT_CLEARANCE`, `DISCIPLINARY`) are restricted to `SUPER_ADMIN` uploads. Operational documents (`TIER_1_PUBLIC`, `TIER_2_INTERNAL`) are viewable by reporting managers in scope, while `TIER_3_CONFIDENTIAL` and `TIER_4_RESTRICTED` remain restricted to the document owner and `SUPER_ADMIN`.

### 3.7 System Configuration & Governance
* `system_configurations` — Dynamic operational parameters (geofence radius thresholds, SLA windows, notification targets, sync batch sizes).
* `system_activity_logs` — Immutable audit log recording all administrative, permission, profile, and critical transactional changes.
  * Fields: `id`, `performed_by_user_id`, `table_name`, `record_id`, `action`, `old_data`, `new_data`, `performed_at`.
  * Hardened against `UPDATE`, `DELETE`, and `TRUNCATE` operations via engine-level grant revocations and dual row/statement triggers.

---

## 4. Integrity Constraints & Duplicate Prevention Catalog

| Entity | Constraint Name | Type | Description |
| :--- | :--- | :--- | :--- |
| `employees` | `uq_employees_employee_code` | UNIQUE | Enforces unique employee codes across the entire organisation. |
| `employees` | `uq_employees_official_email` | UNIQUE | Prevents duplicate corporate email accounts. |
| `employees` | `employees_user_id_key` | UNIQUE | Enforces 1-to-1 mapping between `auth.users` and employee master. |
| `attendance_records` | `uq_attendance_emp_date` | UNIQUE | Prevents duplicate attendance check-in records for the same employee, date, and attendance type. |
| `attendance_records` | `chk_attendance_checkout_after_checkin` | CHECK | Guarantees check-out timestamp is strictly after check-in timestamp (`check_out_time > check_in_time`). |
| `attendance_regularisations` | `chk_regularisation_times` | CHECK | Enforces valid corrected punch intervals (`requested_check_in < requested_check_out`). |
| `attendance_regularisations` | `uq_regularisation_active_punch` | UNIQUE INDEX (PARTIAL) | Prevents duplicate active regularisations on `(employee_id, attendance_date)` for statuses `'DRAFT'`, `'SUBMITTED'`, `'APPROVED'`. |
| `field_visits` | `chk_field_visits_checkout` | CHECK | Guarantees departure timestamp is after arrival timestamp. |
| `daily_activities` | `chk_daily_activities_duration` | CHECK | Restricts activity duration to realistic working hours (0.1 to 24.0 hours). |
| `leave_types` | `uq_leave_types_code` | UNIQUE | Ensures unique leave category codes (`CL`, `SL`, `EL`, etc.). |
| `leave_requests` | `chk_leave_requests_dates` | CHECK | Enforces `end_date >= start_date` and positive day count (`total_days > 0`). |
| `leave_ledger` | `chk_leave_ledger_balance_nonnegative` | CHECK | Prevents negative leave balances from being persisted in the ledger. |
| `tour_plans` | `chk_tour_plans_dates` | CHECK | Enforces travel `end_date >= start_date`. |
| `tour_plans` | `chk_tour_plans_budget` | CHECK | Enforces non-negative estimated expense budgets. |
| `tour_reports` | `chk_tour_reports_dates` | CHECK | Enforces travel completion `actual_end_date >= actual_start_date`. |
| `tour_reports` | `chk_tour_reports_expenses` | CHECK | Enforces non-negative total travel claim amounts (`total_expenses_claimed >= 0`). |
| `assigned_tasks` | `chk_assigned_tasks_progress` | CHECK | Restricts task completion percentage between 0 and 100. |
| `system_configurations` | `uq_system_configurations_key` | UNIQUE | Prevents duplicate configuration parameters. |

---

## 5. Query Optimization & Indexing Catalog

To support high-concurrency mobile field sync, geographic aggregation, and fast administrative filtering, the schema deploys dedicated indexes covering all primary filter and join dimensions:

```sql
-- 1. Employees (Search, filtering, and hierarchy)
CREATE INDEX idx_employees_code ON employees (employee_code);
CREATE INDEX idx_employees_primary_role ON employees (primary_role);
CREATE INDEX idx_employees_reporting_manager ON employees (reporting_manager_id);
CREATE INDEX idx_employees_home_district ON employees (home_district_id);
CREATE INDEX idx_employees_is_active ON employees (is_active) WHERE is_active = true;

-- 2. Attendance (Daily punching and timesheets)
CREATE INDEX idx_attendance_emp_date ON attendance_records (employee_id, attendance_date DESC);
CREATE INDEX idx_attendance_sync_status ON attendance_records (sync_status) WHERE sync_status = 'PENDING';
CREATE INDEX idx_attendance_date_range ON attendance_records (attendance_date DESC);

-- 3. Field Visits & Activities (Geographic and temporal reports)
CREATE INDEX idx_field_visits_emp_date ON field_visits (employee_id, visit_date DESC);
CREATE INDEX idx_field_visits_geo ON field_visits (district_id, block_id, village_id);
CREATE INDEX idx_daily_activities_emp_date ON daily_activities (employee_id, activity_date DESC);

-- 4. Tours & Travel (Itinerary and approvals)
CREATE INDEX idx_tour_plans_emp_dates ON tour_plans (employee_id, start_date DESC);
CREATE INDEX idx_tour_plans_status ON tour_plans (approval_status);
CREATE INDEX idx_tour_reports_plan ON tour_reports (tour_plan_id);

-- 5. Leaves (Ledger tracking and approvals)
CREATE INDEX idx_leave_requests_emp ON leave_requests (employee_id, start_date DESC);
CREATE INDEX idx_leave_requests_status ON leave_requests (approval_status);
CREATE INDEX idx_leave_ledger_emp_type ON leave_ledger (employee_id, leave_type_id);

-- 6. Documents & Tasks
CREATE INDEX idx_employee_docs_emp_cat ON employee_documents (employee_id, document_type);
CREATE INDEX idx_assigned_tasks_lookup ON assigned_tasks (employee_id, status, due_date);

-- 7. Audit & Security Activity
CREATE INDEX idx_audit_logs_record ON system_activity_logs (table_name, record_id);
CREATE INDEX idx_audit_logs_timestamp ON system_activity_logs (performed_at DESC);
CREATE INDEX idx_audit_logs_user ON system_activity_logs (performed_by_user_id);
```

---

## 6. Row Level Security (RLS) Policy Architecture

All application tables operate with `ROW LEVEL SECURITY` explicitly enabled (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`). The RLS architecture implements strict role boundaries across the 7 application personas:

1. **SUPER_ADMIN**: Full system administration and governance oversight.
2. **STATE_MANAGER**: Full read and approval authority across all districts and blocks within assigned state.
3. **PROGRAMME_MANAGER**: Cross-district project review, training coordination, and monitoring capabilities for assigned projects.
4. **DISTRICT_MANAGER**: Read and approval authority for all staff and activities in the assigned district.
5. **BLOCK_MANAGER**: First-line approval for subordinates, attendance, regularisations, and field tours in the assigned block.
6. **FIELD_OFFICER**: Self-service operational entry for field attendance, daily activities, and assigned tasks.
7. **MIS_MANAGER**: Operational analytics and organizational reporting across modules.

### Helper Functions for RLS
* `public.is_super_admin()` — Evaluates if the authenticated actor possesses `SUPER_ADMIN` role.
* `public.is_mis_manager()` — Evaluates if the authenticated actor possesses `MIS_MANAGER` role.
* `public.get_auth_employee_id()` — Resolves session `auth.uid()` to `employees.id` primary key.
* `public.get_auth_user_role()` — Resolves session `auth.uid()` to `employees.primary_role`.
* `public.get_auth_user_district_ids()` — Resolves assigned districts from employee mappings.
* `public.get_auth_user_block_ids()` — Resolves assigned blocks from employee mappings.
* `public.get_auth_user_project_ids()` — Resolves assigned projects from `employee_project_mappings`.
* All helper functions run with explicit `SECURITY DEFINER` and hardened `SET search_path = public, auth`.

---

## 7. Migration & Rollback Runbook

### Additive Migration Execution
The foundation hardening and Phase 4 remediations are deployed via migrations:
1. `supabase/migrations/20261024000006_data_foundation_integrity_and_audit_hardening.sql`
2. `supabase/migrations/20261024000007_phase4_data_foundation_remediation.sql`

To apply locally or on target environments:
```bash
supabase db push
# or via direct PostgreSQL connection:
psql -h <host> -U postgres -d postgres -f supabase/migrations/20261024000006_data_foundation_integrity_and_audit_hardening.sql
psql -h <host> -U postgres -d postgres -f supabase/migrations/20261024000007_phase4_data_foundation_remediation.sql
```

### Rollback Procedure
If rollback of remediation migration 7 is required:
```sql
BEGIN;
  -- Rollback SEC-04 truncate trigger
  DROP TRIGGER IF EXISTS trg_protect_truncate_system_activity_logs ON system_activity_logs;
  
  -- Rollback DAT-02 partial index and restore constraint
  DROP INDEX IF EXISTS uq_regularisation_active_punch;
  ALTER TABLE attendance_regularisations ADD CONSTRAINT uq_regularisation_employee_date UNIQUE (employee_id, attendance_date);
  
  -- Restore original policies as required
COMMIT;
```

---

## 8. Local Development Seed Data Policy

* **Strict Prohibition of Real PII:** Seed datasets and test fixtures must never contain actual employee phone numbers, Aadhaar numbers, PAN cards, or live email inboxes.
* **Synthetic Generation Pattern:**
  * Employee Codes: `BAIF-TEST-1001`, `BAIF-TEST-1002`, ...
  * Email domain: `@baif.test` or `@baif.org.in` (synthetic mock addresses).
  * Geolocation coordinates: Center around verified project clusters in Gujarat (e.g., Dahod: `22.8340° N, 74.2543° E`) with jitter.
  * Identity Documents: Dummy strings conforming to standard regex (e.g., `ABCDE1234F` for PAN, `9999-9999-9999` for Aadhaar).

---

## 9. Phase 7 Schema Additions (Work Planning, Tasks & Daily Activities)

### 9.1 New & Extended Tables
* `public.work_plans`: Weekly and monthly work plan master table with `plan_type` (`WEEKLY`, `MONTHLY`), date range (`chk_work_plans_dates`), approval lifecycle (`DRAFT`, `SUBMITTED`, `APPROVED`, `RETURNED_FOR_CORRECTION`, `REJECTED`, `CANCELLED`), review remarks, and partial unique index `uq_work_plan_active_period` on `(employee_id, plan_type, start_date) WHERE approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED')`.
* `public.planned_activities`: Line items linked to parent `work_plans` (ON DELETE CASCADE) and optional `assigned_tasks`. Contains target metrics, expected outputs, locations, and line-item execution status.
* `public.assigned_tasks`: Extended with `start_date`, geographic scope (`district_id`, `block_id`), `expected_output`, `completion_criteria`, `completion_evidence_url`, `reviewed_by_id`, `reviewed_at`, `review_remarks`, and candidate status values (`ON_HOLD`, `SUBMITTED_FOR_REVIEW`, `RETURNED_FOR_CORRECTION`).
* `public.task_progress_updates`: Monotonic progress tracking table (ON DELETE CASCADE) preserving historical work log entries, progress percentage (0–100), work performed, blockers, and attachments.
* `public.daily_activities`: Extended with multi-entity linkages (`work_plan_id`, `planned_activity_id`, `assigned_task_id`, `field_visit_id`, `tour_plan_id`, `district_id`, `block_id`, `remarks`). Duration constrained by `chk_daily_activities_duration` (0.1–24.0 hours). Legitimate multiple activities per employee per day supported.

### 9.2 Row Level Security (RLS) & Anti-Self-Approval
* `work_plans`: Owners can insert/update drafts and resubmit returned plans. Managers can review/approve within project or geographic scope, but cannot approve their own plans (`employee_id != get_auth_employee_id()`).
* `assigned_tasks`: Managers assign tasks to active employees within project/geographic scope. Assignees can log progress updates and submit for completion review, but cannot approve their own completion (`status = 'COMPLETED'` blocked for self-update).
* All Phase 7 tables protected with automated audit logging via `fn_record_audit_log()` writing to `system_activity_logs`.
