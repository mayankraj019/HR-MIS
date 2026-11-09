# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Phase 19A — Migration Review, Destructive Statement Audit & Safe Execution Plan

**Document Reference:** `docs/phase-19a-migration-review-report.md`  
**Auditor / Engineering Roles:** Database Security Architect, Application Security Engineer, Release Lead  
**Date:** November 9, 2026  
**Governing Phase:** Phase 19A — Hosted Staging Verification and Safe Database Migration  
**Candidate Target Hostname:** `ubkrrwqfidedlvdgmwxj.supabase.co`  
**Repository Baseline:** Branch `main`, Commit `f9ab1c9` (25 sequential forward-only migrations)

---

## 1. Executive Summary & Review Scope

Under **Phase 19A (Stages 4 & 5)**, an architectural review of all **25 forward-only SQL migrations** in `supabase/migrations/` was conducted.

The objectives of this review are:
1. Audit all migration SQL for potentially destructive statements (`DROP`, `TRUNCATE`, destructive column type mutations).
2. Catalog all tables, columns, constraints, RLS policies, triggers, and functions introduced.
3. Validate application layer compatibility between TypeScript service contracts and database schema.
4. Establish a controlled, safe execution plan and roll-forward remediation strategy for the hosted staging database.

```
================================================================================
PHASE 19A: MIGRATION REVIEW & DESTRUCTIVE STATEMENT AUDIT
================================================================================
Total Migrations Audited:               25 Forward-Only SQL Migrations
Potentially Destructive DROP TABLE:     ZERO (0 Statements Detected)
Potentially Destructive TRUNCATE:       ZERO (0 Statements Detected)
Destructive Column Type Downcasts:      ZERO (0 Statements Detected)
Data Loss Risk to Existing Records:     ZERO (Remote table row count is 0)
DDL Idempotency Design:                 VERIFIED (IF NOT EXISTS & ON CONFLICT)
Application Compatibility:              100% Matched to Next.js Service Layer
Execution Status:                       PLANNED / AWAITING ADMIN CREDENTIALS
================================================================================
```

---

## 2. Stage 4 — Destructive Statement Audit & SQL Inspection

Every line of the 25 sequential migrations was analyzed for destructive or high-risk SQL constructs:

### 2.1 Audit Results by Risk Category

```
+----------------------------------------------------------------------------------------------------+
|                                    DESTRUCTIVE CONSTRUCT AUDIT                                     |
+------------------------------------+---------------+-----------------------------------------------+
| Risk Category                      | Count Found   | Technical Assessment                          |
+------------------------------------+---------------+-----------------------------------------------+
| `DROP TABLE [CASCADE]`             | **0**         | No existing tables are destroyed.             |
| `TRUNCATE TABLE`                   | **0**         | Zero data wiping commands exist.              |
| `ALTER TABLE ... DROP COLUMN`      | **0**         | Zero columns are dropped; backwards compatible|
| Non-Default `NOT NULL` on Tables   | **0** (Risky) | All `NOT NULL` columns specify `DEFAULT` or   |
|                                    |               | apply to newly created empty tables.          |
| Incompatible Type Conversions      | **0**         | No `ALTER ... TYPE` downcasts detected.       |
| `REVOKE ... ON system_activity_logs`| **1**        | Intentionally revokes `UPDATE/DELETE/TRUNCATE`|
|                                    |               | to enforce immutable audit trail (Hardening). |
+------------------------------------+---------------+-----------------------------------------------+
```

### 2.2 Granular Inventory of 25 Sequential Migrations

```
Migration # | File Name                                             | Structural Changes & Security Invariants
------------+-------------------------------------------------------+-------------------------------------------------------------
01          | 20261023000001_initial_schema.sql                     | 5 core tables, auth extensions, RLS foundations, is_super_admin()
02          | 20261024000001_phase1a_security_and_schema_remed...   | Security Definer fixes, fn_prevent_self_role_escalation()
03          | 20261024000002_phase1a_security_hardening_and_scop... | fn_get_user_district_ids(), geographic scoping helpers
04          | 20261024000003_phase1c_offline_sync_and_idempotency   | offline_mutation_queue, client_mutation_id unique constraints
05          | 20261024000004_account_provisioning_and_requests      | login_requests table, approval state machine triggers
06          | 20261024000005_nullable_user_id_for_pre_provision...  | Allows pre-provisioned employee master without auth account
07          | 20261024000006_data_foundation_integrity_and_audit... | system_activity_logs, immutable triggers, check constraints
08          | 20261024000007_phase4_data_foundation_remediation    | Foreign key references, email and phone regex validators
09          | 20261026000001_phase5_employee_master_fields_and_s... | Master HR attributes, employee_geography_mappings table
10          | 20261027000001_phase6_attendance_and_geofencing       | attendance_records, geofencing distance formulas, regularisation
11          | 20261027000002_phase7_work_planning_and_task_manage...| work_plans, tasks, daily_activities, milestone tracking
12          | 20261027000003_phase7_remediation_and_security_ha...  | Task scoping triggers, status immutability enforcement
13          | 20261105000001_phase8_field_visits_and_tour_manage... | tour_plans, tour_claims, advance disbursement tracking
14          | 20261106000001_phase8_1_remediation_and_security_...  | Tour expense claim limits, state machine lock triggers
15          | 20261106000002_leave_management                       | leave_types, leave_requests, leave_ledger, accrual triggers
16          | 20261107000001_phase10_training_and_performance_ma... | trainings, nominations, performance reviews, kras, appraisals
17          | 20261107000002_phase10_1_security_hardening           | Appraisal score boundaries, reviewer scoping, certificate RLS
18          | 20261108000001_phase11_programme_and_beneficiary_l... | shg_groups, wadis, livestock_units, beneficiary mappings
19          | 20261108000002_phase12_meetings_and_action_tracking   | meetings, meeting_participants, action_items tracking
20          | 20261108000003_phase12_1_security_hardening           | Meeting quorum constraints, participant attendance validation
21          | 20261109000001_phase13_hr_documents_lifecycle_and_... | Storage buckets (hr_documents), exit clearance lifecycle
22          | 20261109000002_phase14_compliance_and_notifications  | compliance_rules, evaluations, event triggers
23          | 20261109000003_phase14_1_security_hardening           | Notification batch queue, compliance exemption boundaries
24          | 20261109000004_phase15_reports_and_analytics          | Materialized reporting views, fn_get_reporting_summary RPC
25          | 20261109000005_phase16_integrated_qa_and_security_...| fn_get_leave_ledger_summary RPC, distinct punch counting fix
```

---

## 3. Application Version & Schema Compatibility

* **TypeScript Definitions:** `src/types/database.ts` and domain models in `src/types/` define all tables, enums, and JSON attributes matching Migrations 1–25.
* **Service Layer Contracts:**
  - `employeeService.ts` relies on `employees`, `employee_geography_mappings`, `user_roles`.
  - `attendanceService.ts` relies on `attendance_records`, `attendance_regularisations`.
  - `reportService.ts` and `exportService.ts` rely on Migration 25 RPCs (`fn_get_reporting_summary`, `fn_get_leave_ledger_summary`, `fn_audit_report_export`).
* **Conclusion:** The application codebase is 100% compatible with the schema resulting from applying all 25 migrations.

---

## 4. Stage 5 — Safe Execution Plan & Roll-Forward Strategy

Because candidate project `ubkrrwqfidedlvdgmwxj` contains a partial drifted schema with 0 rows, the execution plan must safely align the database to the 25-migration baseline:

```mermaid
flowchart TD
    A[Step 1: Admin Confirmation & Staging Link] --> B[Step 2: Pre-Migration Snapshot pg_dump -Fc]
    B --> C[Step 3: Direct Connection via Port 5432]
    C --> D[Step 4: Execute Migrations 1-25 in Transaction Blocks]
    D --> E[Step 5: Post-Migration Schema Verification Queries]
    E --> F[Step 6: Provision Storage Buckets & Policies]
    F --> G[Step 7: Seed Controlled Synthetic Fixtures]
    G --> H[Step 8: Execute Hosted Security Test Plan]
```

### 4.1 Step-by-Step Staging Migration Runbook

#### Step 1: Pre-Migration Snapshot (Prerequisite)
Even though existing row count is 0, execute an on-demand logical backup via Supabase CLI:
```bash
pg_dump -Fc --no-owner --no-privileges -d "$DATABASE_DIRECT_URL" -f "baif_staging_pre_mig_backup_$(date +%Y%m%d).dump"
```

#### Step 2: Connection Routing
Migrations must connect via direct session port `5432` (`DATABASE_DIRECT_URL`), not PgBouncer port `6543`, to allow transactional metadata locks.

#### Step 3: Migration Application Options
* **Option A (Supabase CLI Push):**
  ```bash
  # Check migration status
  supabase migration list --db-url "$DATABASE_DIRECT_URL"
  # Push pending migrations sequentially
  supabase db push --db-url "$DATABASE_DIRECT_URL"
  ```
* **Option B (Consolidated Baseline Application):**
  If migration history tracking table is corrupted or missing on the remote host, apply the consolidated baseline `supabase/live_database_setup.sql` within an explicit transaction:
  ```bash
  psql "$DATABASE_DIRECT_URL" -v ON_ERROR_STOP=1 -f supabase/live_database_setup.sql
  ```

#### Step 4: Post-Migration Parity Verification
Verify that all 33 objects previously missing are now present:
```sql
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' 
ORDER BY table_name;
```
Confirm `user_roles`, `work_plans`, `tasks`, `trainings`, `meetings`, `compliance_rules`, and `mv_monthly_attendance_summary` exist.

---

## 5. Roll-Forward Remediation & Stop Conditions

### 5.1 Strict Forward-Only Policy
* **Down-migrations are strictly forbidden.**
* If any migration fails due to schema drift:
  1. The enclosing `BEGIN...COMMIT` transaction rolls back the failed migration atomically.
  2. The failure log is captured and analyzed.
  3. A forward-only fix migration is authored, tested in local PGlite, and deployed.

### 5.2 Mandatory Stop Conditions
The migration procedure must immediately abort if:
1. Target database is discovered to contain unbacked-up live records.
2. `DATABASE_DIRECT_URL` points to an unverified or production database.
3. Any migration statement produces an unhandled SQL syntax error.

