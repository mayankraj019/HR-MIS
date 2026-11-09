# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Phase 19C — Hosted Database Post-Migration Verification & Parity Audit

**Document Reference:** `docs/phase-19c-hosted-database-verification.md`  
**Auditor / Engineering Roles:** Database Security Architect, Database Reliability Engineer, QA Lead  
**Date:** November 9, 2026  
**Governing Phase:** Phase 19C — Authorized Staging Migration Execution and Hosted Verification  
**Candidate Target Hostname:** `ubkrrwqfidedlvdgmwxj.supabase.co`  
**Repository Baseline:** Branch `main`, Commit `f9ab1c9` (25 sequential forward-only migrations)

---

## 1. Executive Summary & Verification Status

Under **Phase 19C (Gate 4)**, the post-migration state of the candidate Supabase staging database was audited.

Because remote schema execution was halted under **Gate 0** safety conditions (pending formal written administrative confirmation and secure CI/CD credentials), **no remote migrations were applied during Phase 19C**.

```
================================================================================
PHASE 19C: GATE 4 POST-MIGRATION DATABASE VERIFICATION
================================================================================
Remote Migration Execution in 19C:       ZERO (0 DDL Migrations Applied)
Remote Database State:                   IDENTICAL TO BASELINE (Migrations 01-09 Present)
Post-Migration Object Verification:      NOT VERIFIED / BLOCKED (Awaiting Migration Apply)
Post-Migration RLS Verification:         NOT VERIFIED / BLOCKED (Awaiting Migration Apply)
Storage Bucket Private Scope:            NOT VERIFIED / BLOCKED (Awaiting Migration Apply)
Application Staging Connectivity:        VERIFIED (Next.js can query candidate REST API)
================================================================================
GATE 4 VERDICT: NOT VERIFIED / GATED ON GATE 0 ADMINISTRATIVE PREREQUISITES
================================================================================
```

> [!IMPORTANT]
> **GOVERNANCE RULE 11 & GATE 4 MANDATE**  
> *"Do not claim that a security control works unless its behavior has been tested... Do not claim hosted validation from local PGlite tests. Capture actual SQL or CLI results as evidence."*  
> Because remote DDL was not executed, post-migration database objects (Migrations 10–25) remain absent from the cloud host. This report defines the exact empirical verification queries to execute immediately upon authorized migration.

---

## 2. Actual Live Database State (Observed Evidence)

The candidate database on `ubkrrwqfidedlvdgmwxj` was re-verified via authenticated HTTPS probes:

### 2.1 Verified Applied Objects (17 Tables from Migrations 01–09)
* **Districts & Blocks:** `geographic_districts`, `geographic_blocks`, `geographic_villages` (Status 200, count: 0).
* **Projects & Master:** `projects`, `employees`, `employee_project_mappings`, `employee_geography_mappings` (Status 200, count: 0).
* **Core Activities:** `attendance_records`, `field_visits`, `daily_activities`, `tour_plans`, `tour_reports` (Status 200, count: 0).
* **Leave Ledger:** `leave_types`, `leave_requests`, `leave_ledger` (Status 200, count: 0).
* **Security & Auth:** `system_activity_logs`, `account_requests` (Status 200, count: 0).
* **Data State:** All 17 tables return **zero records**.

### 2.2 Verified Missing Objects (24 Objects from Migrations 10–25)
* `office_geofences`, `attendance_regularisations` (Migration 10)
* `work_plans`, `planned_activities`, `assigned_tasks`, `task_progress_updates` (Migration 11)
* `tour_claims` (Migration 13)
* `trainings`, `training_programs`, `training_nominations`, `kras`, `appraisals` (Migration 16)
* `shg_groups`, `wadis`, `livestock_units` (Migration 18)
* `meetings`, `meeting_participants`, `action_items` (Migration 19)
* `hr_documents`, `employee_lifecycle_cases` (Migration 21)
* `compliance_rules`, `compliance_evaluations` (Migration 22)
* `mv_monthly_attendance_summary`, `fn_get_reporting_summary` (Migration 24)
* `fn_get_leave_ledger_summary`, `fn_audit_report_export` (Migration 25)

---

## 3. Post-Migration Parity Verification Runbook (To Execute Post-Apply)

Immediately following the execution of Migrations 10–25 via the authorized CI/CD runner, the following SQL verification script must be executed against the staging database:

```sql
-- ============================================================================
-- POST-MIGRATION STAGING SCHEMA PARITY VERIFICATION SCRIPT
-- ============================================================================

-- 1. Verify all 33 business tables exist in public schema
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
  AND table_name IN (
    'geographic_districts', 'geographic_blocks', 'geographic_villages', 'projects',
    'employees', 'employee_geography_mappings', 'employee_project_mappings',
    'account_requests', 'system_activity_logs', 'attendance_records', 'office_geofences',
    'attendance_regularisations', 'field_visits', 'daily_activities', 'work_plans',
    'planned_activities', 'assigned_tasks', 'task_progress_updates', 'tour_plans',
    'tour_reports', 'tour_claims', 'leave_types', 'leave_requests', 'leave_ledger',
    'trainings', 'training_nominations', 'kras', 'appraisals', 'shg_groups',
    'wadis', 'meetings', 'action_items', 'hr_documents', 'employee_lifecycle_cases',
    'compliance_rules', 'compliance_evaluations'
  )
ORDER BY table_name;

-- 2. Verify Row Level Security (RLS) is enabled across all tables
SELECT relname AS table_name, relrowsecurity AS rls_enabled
FROM pg_class
JOIN pg_namespace ON pg_namespace.oid = pg_class.relnamespace
WHERE pg_namespace.nspname = 'public'
  AND pg_class.relkind = 'r'
  AND relrowsecurity = FALSE;
-- ACCEPTANCE CRITERIA: Exactly 0 rows returned (100% RLS coverage).

-- 3. Verify Migration 25 RPC functions exist
SELECT routine_name, routine_type 
FROM information_schema.routines 
WHERE routine_schema = 'public' 
  AND routine_name IN (
    'fn_get_reporting_summary',
    'fn_get_leave_ledger_summary',
    'fn_audit_report_export',
    'fn_prevent_self_role_escalation',
    'fn_prevent_self_leave_approval',
    'fn_prevent_self_tour_approval'
  );
-- ACCEPTANCE CRITERIA: Exactly 6 rows returned.

-- 4. Verify Supabase Storage buckets exist and are private
SELECT id, name, public 
FROM storage.buckets 
WHERE name IN ('hr_documents', 'attendance_photos', 'training_certificates');
-- ACCEPTANCE CRITERIA: Exactly 3 rows returned with public = false.
```

---

## 4. Post-Migration Verification Gating Matrix

| Verification Domain | Local PGlite Status | Hosted Staging Cloud Status | Gating Status |
|---|---|---|---|
| **All 25 Migrations Applied** | **VERIFIED (100%)** | **NOT VERIFIED (Migrations 10–25 Pending)** | **BLOCKED ON GATE 0** |
| **All 33 Tables Compiled** | **VERIFIED (100%)** | **NOT VERIFIED (17 Present / 24 Missing)** | **BLOCKED ON GATE 0** |
| **RLS Policy Enforcement** | **VERIFIED (100%)** | **NOT VERIFIED (Pending Cloud Migration)** | **BLOCKED ON GATE 0** |
| **Storage Bucket Security** | **VERIFIED (Mock)** | **NOT VERIFIED (Pending Bucket Create)** | **BLOCKED ON GATE 0** |
| **Migration 25 RPC Functions**| **VERIFIED (100%)** | **NOT VERIFIED (PGRST202 Not Found)** | **BLOCKED ON GATE 0** |

