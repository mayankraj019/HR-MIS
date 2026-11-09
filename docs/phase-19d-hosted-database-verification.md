# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Phase 19D — Hosted Database Inspection & Post-Migration Verification Plan

**Document Reference:** `docs/phase-19d-hosted-database-verification.md`  
**Auditor / Engineering Roles:** Database Security Architect, QA Lead, Database Reliability Engineer  
**Date:** November 9, 2026  
**Governing Phase:** Phase 19D — Authorized Staging Readiness and Migration Execution  
**Candidate Target Hostname:** `ubkrrwqfidedlvdgmwxj.supabase.co`  
**Repository Baseline:** Branch `main`, Commit `6e86a27` (25 sequential forward-only migrations)

---

## 1. Executive Summary & Step 7 Audit Verdict

Under **Phase 19D (Step 7)**, the actual live database state on candidate project `ubkrrwqfidedlvdgmwxj` was re-verified via authenticated HTTPS probes.

Because remote DDL execution was halted under Step 6 (Gate 0 administrative prerequisite failure), **no remote migrations were applied in Phase 19D**.

```
================================================================================
PHASE 19D: STEP 7 HOSTED DATABASE VERIFICATION MATRIX
================================================================================
Remote Schema Modification in 19D:       ZERO (0 DDL Migrations Applied)
Actual Cloud Database State:             IDENTICAL TO BASELINE (Mig 01-09 Present)
Post-Migration Object Verification:      NOT VERIFIED (Awaiting Migration Execution)
Post-Migration RLS Policy Verification:  NOT VERIFIED (Awaiting Migration Execution)
Private Storage Bucket Verification:     NOT VERIFIED (Awaiting Migration Execution)
PostgREST Staging API Connectivity:      VERIFIED (REST Gateway Reachable)
================================================================================
STEP 7 VERDICT: NOT VERIFIED / GATED ON ADMINISTRATIVE PREREQUISITES
================================================================================
```

---

## 2. Actual Live Hosted Database State (Observed Evidence)

The candidate database on `ubkrrwqfidedlvdgmwxj` was audited to distinguish objects genuinely present from those pending application:

### 2.1 Verified Present Objects (17 Tables from Migrations 01–09)
Every one of the 17 tables created by early development migrations was probed and returned `HTTP 200` with **`[{"count":0}]`**:
1. `geographic_districts` (Migration 01)
2. `geographic_blocks` (Migration 01)
3. `geographic_villages` (Migration 01)
4. `projects` (Migration 01)
5. `employees` (Migration 01)
6. `employee_project_mappings` (Migration 01)
7. `attendance_records` (Migration 01)
8. `field_visits` (Migration 01)
9. `daily_activities` (Migration 01)
10. `tour_plans` (Migration 01)
11. `tour_reports` (Migration 01)
12. `leave_types` (Migration 01)
13. `leave_requests` (Migration 01)
14. `leave_ledger` (Migration 01)
15. `system_activity_logs` (Migration 01 / 07)
16. `employee_geography_mappings` (Migration 02)
17. `account_requests` (Migration 05)

### 2.2 Verified Pending Objects (24 Objects from Migrations 10–25)
All 24 objects introduced in subsequent phases return `HTTP 404 (PGRST205 / PGRST202)` because Migrations 10–25 were never applied to this cloud host:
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

## 3. Post-Migration Verification Readiness Runbook

Immediately upon execution of Migrations 10–25 via the authorized CI/CD runner, the following verification commands must be executed against staging:

```bash
# 1. Verify all 33 business tables exist in public schema
psql "$DATABASE_DIRECT_URL" -c "
  SELECT count(*) FROM information_schema.tables 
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
    );"
# EXPECTED: count = 33

# 2. Verify 100% RLS coverage
psql "$DATABASE_DIRECT_URL" -c "
  SELECT relname FROM pg_class 
  JOIN pg_namespace ON pg_namespace.oid = pg_class.relnamespace 
  WHERE pg_namespace.nspname = 'public' AND pg_class.relkind = 'r' AND relrowsecurity = FALSE;"
# EXPECTED: 0 rows returned
```

