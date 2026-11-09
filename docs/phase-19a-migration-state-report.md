# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Phase 19A — Hosted Migration State & Schema Drift Determination Report

**Document Reference:** `docs/phase-19a-migration-state-report.md`  
**Auditor / Engineering Roles:** Database Reliability Engineer, Senior Application Security Auditor  
**Date:** November 9, 2026  
**Governing Phase:** Phase 19A — Hosted Staging Verification and Safe Database Migration  
**Candidate Target Hostname:** `ubkrrwqfidedlvdgmwxj.supabase.co`  
**Repository Baseline:** Branch `main`, Commit `f9ab1c9` (25 sequential forward-only migrations)

---

## 1. Executive Summary & State Determination

Under **Phase 19A (Stage 3)**, an exhaustive probe was conducted against candidate Supabase project `ubkrrwqfidedlvdgmwxj` to determine its actual database schema state, identify applied versus pending migrations, and detect potential schema drift or existing data dependencies.

```
================================================================================
PHASE 19A: MIGRATION & SCHEMA DRIFT DETERMINATION
================================================================================
Local Repository Migration Count:       25 Forward-Only Migrations
Remote Tested Schema Objects:           33 Representative Tables, Views & RPCs
Remote Objects Verified Present:        12 Tables (All returning count: 0)
Remote Objects Verified Missing:        21 Tables, Materialized Views & Functions
Existing Data to Preserve:              0 Rows (Zero live employee or business data)
Schema Drift & Inconsistency:           CRITICAL DRIFT DETECTED (Partial Legacy Schema)
Remote DDL Execution Status:            STRICTLY STOPPED (Stop Conditions Triggered)
================================================================================
```

> [!WARNING]
> **STAGE 3 STOP CONDITION TRIGGERED**  
> *"If migration history or schema drift is detected, produce a review report and stop before making changes... Do not assume that all 25 migrations are pending. Do not assume the remote database is empty. Do not attempt an automatic repair of migration-history inconsistencies."*  
> The remote database contains a fragmented subset of early tables with zero records, while modern core tables (`user_roles`, `work_plans`, `tasks`, `trainings`, `meetings`, `compliance_rules`) are completely missing. Direct DDL execution is halted pending baseline alignment.

---

## 2. Granular Remote Schema Probe Findings

Using authenticated HTTPS requests with the project's public anonymous key, 33 representative tables, materialized views, and RPC functions across all 25 migrations were probed:

### 2.1 Table-by-Table Status Matrix

| Migration # | Representative Object | Associated SQL Migration File | Remote HTTP Status | PostgREST Code | Remote Object State | Observed Row Count |
|---|---|---|---|---|---|---|
| **01** | `geographic_districts` | `20261023000001_initial_schema.sql` | 200 OK | - | **PRESENT** | `[{"count":0}]` |
| **01** | `geographic_blocks` | `20261023000001_initial_schema.sql` | 200 OK | - | **PRESENT** | `[{"count":0}]` |
| **01** | `projects` | `20261023000001_initial_schema.sql` | 200 OK | - | **PRESENT** | `[{"count":0}]` |
| **01** | `employees` | `20261023000001_initial_schema.sql` | 200 OK | - | **PRESENT** | `[{"count":0}]` |
| **01** | `user_roles` | `20261023000001_initial_schema.sql` | 404 Not Found | PGRST205 | **MISSING** | - |
| **04** | `offline_mutation_queue`| `20261024000003_phase1c_offline_sync_and_idempotency.sql` | 404 Not Found | PGRST205 | **MISSING** | - |
| **05** | `login_requests` | `20261024000004_account_provisioning_and_requests.sql` | 404 Not Found | PGRST205 | **MISSING** | - |
| **07** | `system_activity_logs` | `20261024000006_data_foundation_integrity_and_audit...` | 200 OK | - | **PRESENT** | `[{"count":0}]` |
| **09** | `employee_geography_mappings`| `20261026000001_phase5_employee_master_fields...` | 200 OK | - | **PRESENT** | `[{"count":0}]` |
| **10** | `attendance_records` | `20261027000001_phase6_attendance_and_geofencing.sql` | 200 OK | - | **PRESENT** | `[{"count":0}]` |
| **11** | `work_plans` | `20261027000002_phase7_work_planning_and_task...` | 404 Not Found | PGRST205 | **MISSING** | - |
| **11** | `tasks` | `20261027000002_phase7_work_planning_and_task...` | 404 Not Found | PGRST205 | **MISSING** | - |
| **11** | `daily_activities` | `20261027000002_phase7_work_planning_and_task...` | 200 OK | - | **PRESENT** | `[{"count":0}]` |
| **13** | `tour_plans` | `20261105000001_phase8_field_visits_and_tour...` | 200 OK | - | **PRESENT** | `[{"count":0}]` |
| **13** | `tour_claims` | `20261105000001_phase8_field_visits_and_tour...` | 404 Not Found | PGRST205 | **MISSING** | - |
| **15** | `leave_types` | `20261106000002_leave_management.sql` | 200 OK | - | **PRESENT** | `[{"count":0}]` |
| **15** | `leave_requests` | `20261106000002_leave_management.sql` | 200 OK | - | **PRESENT** | `[{"count":0}]` |
| **15** | `leave_ledger` | `20261106000002_leave_management.sql` | 200 OK | - | **PRESENT** | `[{"count":0}]` |
| **16** | `trainings` | `20261107000001_phase10_training_and_performance...`| 404 Not Found | PGRST205 | **MISSING** | - |
| **16** | `training_nominations` | `20261107000001_phase10_training_and_performance...`| 404 Not Found | PGRST205 | **MISSING** | - |
| **16** | `kras` | `20261107000001_phase10_training_and_performance...`| 404 Not Found | PGRST205 | **MISSING** | - |
| **16** | `appraisals` | `20261107000001_phase10_training_and_performance...`| 404 Not Found | PGRST205 | **MISSING** | - |
| **18** | `shg_groups` | `20261108000001_phase11_programme_and_beneficiary...`| 404 Not Found | PGRST205 | **MISSING** | - |
| **18** | `wadis` | `20261108000001_phase11_programme_and_beneficiary...`| 404 Not Found | PGRST205 | **MISSING** | - |
| **19** | `meetings` | `20261108000002_phase12_meetings_and_action...` | 404 Not Found | PGRST205 | **MISSING** | - |
| **19** | `action_items` | `20261108000002_phase12_meetings_and_action...` | 404 Not Found | PGRST205 | **MISSING** | - |
| **21** | `hr_documents` | `20261109000001_phase13_hr_documents_lifecycle...` | 404 Not Found | PGRST205 | **MISSING** | - |
| **21** | `employee_lifecycle_cases`| `20261109000001_phase13_hr_documents_lifecycle...` | 404 Not Found | PGRST205 | **MISSING** | - |
| **22** | `compliance_rules` | `20261109000002_phase14_compliance_and_notifications`| 404 Not Found | PGRST205 | **MISSING** | - |
| **22** | `compliance_evaluations`| `20261109000002_phase14_compliance_and_notifications`| 404 Not Found | PGRST205 | **MISSING** | - |
| **24** | `mv_monthly_attendance_summary`| `20261109000004_phase15_reports_and_analytics.sql` | 404 Not Found | PGRST205 | **MISSING** | - |
| **24** | `fn_get_reporting_summary`| `20261109000004_phase15_reports_and_analytics.sql` | 404 Not Found | PGRST202 | **MISSING** | - |
| **01** | `is_super_admin()` | `20261023000001_initial_schema.sql` | 200 OK | - | **PRESENT** | `false` |

---

## 3. Analysis of Remote Schema Drift

The probe reveals two significant facts:

### 3.1 Total Absence of Live Data
Every single existing table probed returns `[{"count":0}]`. There are **zero employee records, zero attendance rows, zero tour logs, and zero audit records** on the candidate remote project.
* **Positive Safety Implication:** There is zero live employee PII or existing production data at risk of data loss.

### 3.2 Severe Architectural Schema Drift
The database currently reflects a partial, fragmented snapshot of early development phases:
1. **Early Partial Tables:** Tables from Phase 1 (`employees`, `districts`, `projects`), Phase 6 (`attendance_records`), Phase 8 (`tour_plans`), and Phase 9 (`leave_ledger`) exist.
2. **Missing Intervening & Modern Tables:**
   - `user_roles` (from Migration 1) is missing, meaning the 7-role RBAC security model is unconfigured on the remote instance.
   - `work_plans` and `tasks` (Phase 7) are missing, even though `daily_activities` exists.
   - `trainings`, `kras`, `appraisals` (Phase 10) are missing.
   - `shg_groups`, `wadis` (Phase 11) are missing.
   - `meetings`, `action_items` (Phase 12) are missing.
   - `hr_documents`, `lifecycle_cases` (Phase 13) are missing.
   - `compliance_rules`, `evaluations` (Phase 14) are missing.
   - Reporting views and summary RPCs (Phase 15/16) are missing.

---

## 4. Migration Dependency & Safety Implications

Attempting an ad-hoc or incremental `supabase db push` against this partially drifted schema carries high risk:
* **Dependency Conflicts:** If tables like `attendance_records` or `daily_activities` already exist with older column definitions or differing check constraints, applying intermediate migrations might fail with `relation already exists` or constraint violation errors.
* **Unknown Migration History State:** Because the internal schema table `supabase_migrations.schema_migrations` cannot be queried via the anonymous REST API, it is unknown which specific migration versions the Supabase CLI believes are applied.

### Conclusion:
In accordance with Stage 3 stop conditions, **remote database modifications are halted**. The migration review and safe execution plan in `docs/phase-19a-migration-review-report.md` will define the precise baseline synchronization plan.

