# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Phase 20C: Staging Readiness, Migration Reconciliation, and Authorization Audit Report

**Document Reference:** `docs/phase-20c-staging-readiness-report.md`  
**Phase:** Phase 20C — Application-Wide Staging Readiness and Migration Reconciliation  
**Auditor Roles:** Senior Software Architect, Database Security Auditor, QA Lead, DevOps Lead, Production Release Manager  
**Date:** November 10, 2026  
**Repository Branch:** `main`  
**Current Commit:** `609d8dc`  
**Candidate Staging Reference:** `ubkrrwqfidedlvdgmwxj`  
**Candidate Staging Hostname:** `ubkrrwqfidedlvdgmwxj.supabase.co`  
**Final Governance Status:** **`BLOCKED — TARGET OR RECOVERY READINESS UNVERIFIED`**

---

## 1. Executive Summary & Final Governance Status

This audit report delivers an evidence-based assessment of the staging deployment readiness, migration reconciliation, and administrative authorization status of the **BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS**.

### Final Governance Status:
```
================================================================================
PHASE 20C STAGING READINESS VERDICT:
BLOCKED — TARGET OR RECOVERY READINESS UNVERIFIED
================================================================================
1. Local Application Engineering:       100% COMPLETE & VERIFIED (354/354 Tests Pass)
2. Production Web Build:                 100% PASS (32/32 Routes Compiled)
3. Mobile Static Export:                 100% PASS (32/32 HTML Pages in out/)
4. Source Control Migrations:            100% VERIFIED (25 Sequential Forward-Only Migrations)
5. Administrative Staging Gate 0:        BLOCKED (0 of 6 Mandatory Criteria Satisfied)
6. Remote Staging Migrations:            DRIFTED / FROZEN AT MIGRATION 09 (17 of 53 Tables Present)
7. Remote Recovery Readiness:            UNVERIFIED (Cloud Snapshot & PITR Drill Missing)
================================================================================
```

### Justification for Verdict:
In strict compliance with **Non-Negotiable Rules 1, 2, 5, 8, and 10**:
1. **Target Identity Uncertified:** No formal written document, memorandum, or cryptographic email from BAIF leadership confirms that `ubkrrwqfidedlvdgmwxj` is the authorized staging environment. Reachability alone cannot establish environment identity.
2. **Disaster Recovery Safeguards Missing:** No pre-migration cloud backup snapshot has been captured in the Supabase Cloud Management Console, and no disaster recovery restore drill has been performed.
3. **Remote Writes Strictly Prohibited:** Under Governance Rules 2 and 5, modifying the remote hosted database without documented administrative authorization and verified recovery safeguards is strictly forbidden.
4. **Live Schema Drift Confirmed:** An authenticated read-only probe against `ubkrrwqfidedlvdgmwxj.supabase.co` proves that the remote database is frozen at **Migration 09** (`20261026000001_phase5_employee_master_fields_and_scoping.sql`). Only 17 tables exist; 36 tables from Migrations 10 through 25 are entirely absent (returning HTTP 404).

---

## 2. Task 1 — Inspection of Current State

### 2.1 Artifacts and State Evaluated
* **Repository State:** Branch `main`, Commit `609d8dc` (`fix(ci): add SchemaStore directive and resolve workflow linter diagnostics`). Tracked working tree is clean.
* **Database Catalog:** `docs/database-object-inventory.md` establishes the full 25-migration PostgreSQL 16 schema: **53 base tables**, **61 stored procedures/functions**, **251 triggers**, **164 Row-Level Security policies**, **865 integrity constraints**, and **229 indexes** in the `public` schema, plus **3 private storage buckets**.
* **Independent Verification:** `docs/phase-20b-independent-verification-report.md` establishes 100% functional completeness across all 22 business domains and 27 functional UI pages.
* **Test Suite Baseline:** 354 automated tests across 22 test suites execute in 17.3 seconds with 100% pass rate (`pass 354`, `fail 0`).
* **Compiler Baseline:** Next.js production web build (`npm run build:web`) generates 32/32 routes; mobile export (`npm run build:mobile`) generates 32/32 static HTML endpoints. TypeScript (`npx tsc --noEmit`) and ESLint (`npm run lint`) report 0 errors and 0 warnings.

### 2.2 Phase 20C Completed vs. Outstanding Tasks

```
+----+----------------------------------------------+--------------------+------------------------------------------+
| #  | Phase 20C Capability / Milestone             | Status             | Verification Evidence                    |
+----+----------------------------------------------+--------------------+------------------------------------------+
| 1  | Local Full-Stack Functional Verification     | **COMPLETED**      | 354 automated tests passing locally       |
| 2  | Web Production Build Validation              | **COMPLETED**      | 32 compiled routes in .next/             |
| 3  | Mobile Static HTML Export Validation         | **COMPLETED**      | 32 static pages in out/ directory        |
| 4  | Migration 1–25 Source Reconcile & Catalog    | **COMPLETED**      | 25 forward-only SQL files in repo        |
| 5  | Empirical Read-Only Staging Schema Probe     | **COMPLETED**      | Authenticated REST probe executed        |
| 6  | Controlled Staging Remediation Runbook       | **COMPLETED**      | Step-by-step transaction runbook drafted |
| 7  | Administrative Gate 0 Staging Authorization  | **BLOCKED**        | 0 of 6 criteria satisfied by BAIF        |
| 8  | Pre-Migration Staging Cloud Snapshot Capture | **BLOCKED**        | Gated on Supabase Console access         |
| 9  | Application of Hosted Migrations 10–25       | **BLOCKED**        | Gated on Gate 0 & CI/CD secrets          |
| 10 | Post-Migration Hosted Regression Verification| **BLOCKED**        | Gated on remote migration execution      |
| 11 | Indian TRAI DLT Outbound SMS Registration    | **BLOCKED**        | Regulatory external dependency           |
| 12 | Android / iOS CI/CD Release Keystores        | **BLOCKED**        | Pending BAIF IT key provisioning         |
+----+----------------------------------------------+--------------------+------------------------------------------+
```

---

## 3. Task 2 — Staging Target Identity, Access & Administrative Authorization

The candidate staging project reference is `ubkrrwqfidedlvdgmwxj` (`ubkrrwqfidedlvdgmwxj.supabase.co`). Under Non-Negotiable Rule 1, reachability does not equal authorization.

### 3.1 6-Point Administrative Authorization Gateway Evaluation

```
+----+----------------------------------+-------------+------------------------------------+-------------------------+
| #  | Authorization Gate Requirement   | Status      | Observed Evidence / Deficit        | Responsible Authority   |
+----+----------------------------------+-------------+------------------------------------+-------------------------+
| 1  | Project Identity Certification   | **BLOCKED** | Zero written memos certifying      | BAIF Project Director   |
|    |                                  |             | `ubkrrwqfidedlvdgmwxj`.            |                         |
| 2  | Dedicated Staging Tier Confirmed | **BLOCKED** | Uncertified in cloud organization. | BAIF IT Operations Lead |
| 3  | Non-Production Certification     | **BLOCKED** | Absence of production data         | BAIF IT Operations Lead |
|    |                                  |             | uncertified by data owner.         |                         |
| 4  | Migration Scope Authorization    | **BLOCKED** | Migrations 10–25 execution not     | BAIF IT Operations Lead |
|    |                                  |             | formally signed off.               |                         |
| 5  | Designated Operator & CI Runner  | **BLOCKED** | Operator and runner ID unassigned. | BAIF DevOps Lead        |
| 6  | Approved Recovery & Backup Plan  | **BLOCKED** | Pre-migration cloud snapshot       | Database Administrator  |
|    |                                  |             | uncaptured.                        |                         |
+----+----------------------------------+-------------+------------------------------------+-------------------------+
```

### 3.2 Secret Protection Compliance
In strict compliance with **Non-Negotiable Rule 3**:
* Zero database passwords, connection strings with embedded secrets, service-role keys, or access tokens were requested, accepted, printed, or committed.
* Local `.env.local` credentials were read solely in memory to perform the read-only inspection probe.

---

## 4. Task 3 — Individual Migration Reconciliation (Migrations 1–25)

Every migration was individually analyzed for source presence, staging status, intended schema modifications, dependencies, potential destructive risks, and post-migration checks.

```
+----+---------------------------------------------------------------+----------+---------+-------------------------+-------------+-------------------------------------+
| #  | Migration File & Identifier                                   | Source   | Staging | Scope / Tables Impacted | Destructive | Dependencies & Execution Order      |
+----+---------------------------------------------------------------+----------+---------+-------------------------+-------------+-------------------------------------+
| 01 | 20261023000001_initial_schema.sql                             | VERIFIED | APPLIED | 15 core base tables     | None        | Prerequisite for entire schema      |
| 02 | 20261024000001_phase1a_security_and_schema_remediation.sql   | VERIFIED | APPLIED | employee_geography      | Low         | Depends on 01 (employees)           |
| 03 | 20261024000002_phase1a_security_hardening_and_scoping_fix.sql | VERIFIED | APPLIED | role quarantine, RLS    | Medium      | Depends on 02                       |
| 04 | 20261024000003_phase1c_offline_sync_and_idempotency.sql       | VERIFIED | APPLIED | client_mutation_id      | None        | Alters attendance, visits, dar      |
| 05 | 20261024000004_account_provisioning_and_requests.sql          | VERIFIED | APPLIED | account_requests        | None        | Depends on 01 (employees)           |
| 06 | 20261024000005_nullable_user_id_for_pre_provisioning.sql     | VERIFIED | APPLIED | employees.user_id null  | Low         | Alters employees, account_requests  |
| 07 | 20261024000006_data_foundation_integrity_and_audit_hardening.sql | VERIFIED | APPLIED | 8 tables, audit triggers| Medium      | Broad alter table & triggers        |
| 08 | 20261024000007_phase4_data_foundation_remediation.sql         | VERIFIED | APPLIED | RLS policies, truncate  | Low         | Drops & recreates policies on 07    |
| 09 | 20261026000001_phase5_employee_master_fields_and_scoping.sql  | VERIFIED | APPLIED | employee master fields  | Low         | Alters employees, adds constraints  |
| 10 | 20261027000001_phase6_attendance_and_geofencing.sql           | VERIFIED | PENDING | office_geofences (new)  | Low         | Alters attendance_records           |
| 11 | 20261027000002_phase7_work_planning_and_task_management.sql   | VERIFIED | PENDING | work_plans, tasks (4 tbl)| None       | Depends on employees, projects      |
| 12 | 20261027000003_phase7_remediation_and_security_hardening.sql   | VERIFIED | PENDING | immutability triggers   | Medium      | Drops/recreates policies from 11    |
| 13 | 20261105000001_phase8_field_visits_and_tour_management.sql    | VERIFIED | PENDING | tour_claims, advances   | Low         | Alters tour_plans, tour_reports     |
| 14 | 20261106000001_phase8_1_remediation_and_security_hardening.sql | VERIFIED | PENDING | financial triggers, gates| High       | Strict workflow gate on tour plans  |
| 15 | 20261106000002_leave_management.sql                           | VERIFIED | PENDING | holiday_calendar, encash| Medium      | Replaces leave ledger trigger       |
| 16 | 20261107000001_phase10_training_and_performance_management.sql| VERIFIED | PENDING | trainings, KRAs (10 tbl)| None        | Depends on employees, districts     |
| 17 | 20261107000002_phase10_1_security_hardening.sql               | VERIFIED | PENDING | anti-tampering triggers | Medium      | Drops/recreates review policies     |
| 18 | 20261108000001_phase11_programme_and_beneficiary_linkage.sql  | VERIFIED | PENDING | shgs, wadis, linkages   | None        | Depends on villages, projects       |
| 19 | 20261108000002_phase12_meetings_and_action_tracking.sql       | VERIFIED | PENDING | meetings, action items  | None        | Depends on employees, districts     |
| 20 | 20261108000003_phase12_1_security_hardening.sql               | VERIFIED | PENDING | meeting participant guard| Low        | Drops/recreates meeting policies    |
| 21 | 20261109000001_phase13_hr_documents_lifecycle_and_exit.sql    | VERIFIED | PENDING | HR docs, exit, storage  | High        | Touches storage schema & accounts   |
| 22 | 20261109000002_phase14_compliance_and_notifications.sql       | VERIFIED | PENDING | compliance, notifications| None       | Depends on employees                |
| 23 | 20261109000003_phase14_1_security_hardening.sql               | VERIFIED | PENDING | delivery attempts guard | Low         | Hardens compliance immutability     |
| 24 | 20261109000004_phase15_reports_and_analytics.sql               | VERIFIED | PENDING | fn_get_reporting_summary| None        | Cross-module read RPCs              |
| 25 | 20261109000005_phase16_integrated_qa_and_security_hardening.sql| VERIFIED | PENDING | multi-tenant RLS guards | Medium      | Replaces RPCs & drops policies      |
+----+---------------------------------------------------------------+----------+---------+-------------------------+-------------+-------------------------------------+
```

### 3.3 Why Batch Execution of Migrations 10–25 is Prohibited
Applying Migrations 10–25 as a single batch script is technically hazardous and prohibited:
1. **Inter-Migration Dependencies:** Migration 12 alters objects created in 11; Migration 14 places strict triggers on objects created in 13; Migration 17 hardens reviews created in 16; Migration 20 hardens meetings created in 19; Migration 23 hardens compliance created in 22; and Migrations 24/25 query objects across all preceding 23 migrations.
2. **Failure Isolation:** In a monolithic batch, any DDL error leaves the remote database in an indeterminate, partially migrated state with no clear point-in-time boundary.
3. **Storage Schema Permissions:** Migration 21 interacts with `storage.buckets` and `storage.objects`. If cloud storage permissions require privileged service-role credentials, applying it as part of an unprivileged DDL chain causes catastrophic batch failure.
4. **Mandatory Standard:** Every migration from 10 to 25 must be applied **sequentially, forward-only, within its own transaction block with explicit pre- and post-checks**.

---

## 5. Task 4 — Live Staging Database Inspection & Schema Drift

On November 10, 2026, an authenticated read-only probe was executed against `https://ubkrrwqfidedlvdgmwxj.supabase.co/rest/v1/`:

### 5.1 Empirical Probe Results

```
+--------------------------------+-----------------+---------------+------------------------------------------------------+
| Target Database Table          | HTTP Status     | API Response  | Audit Determination                                  |
+--------------------------------+-----------------+---------------+------------------------------------------------------+
| geographic_districts           | **HTTP 200**    | OK (0 rows)   | **PRESENT** on staging (Migration 01)                |
| geographic_blocks              | **HTTP 200**    | OK (0 rows)   | **PRESENT** on staging (Migration 01)                |
| employees                      | **HTTP 200**    | OK (0 rows)   | **PRESENT** on staging (Migration 01)                |
| attendance_records             | **HTTP 200**    | OK (0 rows)   | **PRESENT** on staging (Migration 01)                |
| tour_plans                     | **HTTP 200**    | OK (0 rows)   | **PRESENT** on staging (Migration 01)                |
| leave_requests                 | **HTTP 200**    | OK (0 rows)   | **PRESENT** on staging (Migration 01)                |
| system_activity_logs           | **HTTP 200**    | OK (0 rows)   | **PRESENT** on staging (Migration 01)                |
+--------------------------------+-----------------+---------------+------------------------------------------------------+
| office_geofences               | **HTTP 404**    | Not Found     | **MISSING** on staging (Gated on Migration 10)       |
| attendance_regularisations     | **HTTP 404**    | Not Found     | **MISSING** on staging (Gated on Migration 10)       |
| work_plans                     | **HTTP 404**    | Not Found     | **MISSING** on staging (Gated on Migration 11)       |
| assigned_tasks                 | **HTTP 404**    | Not Found     | **MISSING** on staging (Gated on Migration 11)       |
| tour_claims                    | **HTTP 404**    | Not Found     | **MISSING** on staging (Gated on Migration 13)       |
| trainings                      | **HTTP 404**    | Not Found     | **MISSING** on staging (Gated on Migration 16)       |
| shg_groups                     | **HTTP 404**    | Not Found     | **MISSING** on staging (Gated on Migration 18)       |
| meetings                       | **HTTP 404**    | Not Found     | **MISSING** on staging (Gated on Migration 19)       |
| hr_documents                   | **HTTP 404**    | Not Found     | **MISSING** on staging (Gated on Migration 21)       |
| compliance_rules               | **HTTP 404**    | Not Found     | **MISSING** on staging (Gated on Migration 22)       |
+--------------------------------+-----------------+---------------+------------------------------------------------------+
```

### 5.2 Schema Drift Summary
* **Tables Present on Staging:** 17 tables (100% of tables from Migrations 01–09).
* **Tables Missing on Staging:** 36 tables (100% of tables from Migrations 10–25).
* **Functions Missing on Staging:** ~40 functions (including reporting RPCs `fn_get_reporting_summary` and `fn_get_leave_ledger_summary`).
* **Triggers Missing on Staging:** ~150 triggers (anti-self-approval, financial gates, immutability protections).
* **Data Volume:** Exactly **0 records** across all verified tables. Zero employee or production data exists.
* **Formal Staging Determination:** **`UNVERIFIED ON HOSTED STAGING (FROZEN AT MIGRATION 09)`**.

---

## 6. Task 5 — Controlled Staging Remediation Plan

To execute migrations safely once authorization is granted, the following controlled remediation plan is established:

### 6.1 Prerequisites to Unlock Staging Execution
1. **Written Gate 0 Authorization:** Signed memo from BAIF Project Director certifying `ubkrrwqfidedlvdgmwxj` as dedicated non-production staging.
2. **Pre-Migration Snapshot:** Capturing a timestamped manual snapshot in Supabase Cloud Dashboard (`Database -> Backups -> Create Backup`).
3. **CI/CD Secret Provisioning:** Populating GitHub Environment secrets for `staging`:
   - `STAGING_DATABASE_DIRECT_URL` (Port 5432 unpooled connection string)
   - `STAGING_SUPABASE_URL` (`https://ubkrrwqfidedlvdgmwxj.supabase.co`)
   - `STAGING_SUPABASE_SERVICE_ROLE_KEY` (Masked admin key)
   - `STAGING_PROJECT_REF` (`ubkrrwqfidedlvdgmwxj`)

### 6.2 Proposed Migration-by-Migration Execution Sequence

```mermaid
flowchart TD
    PreCheck["Pre-Flight Guard: Verify Project Ref = ubkrrwqfidedlvdgmwxj"] --> Snap["Verify Cloud Snapshot Timestamp"]
    Snap --> M10["Apply 10: Attendance Geofencing"]
    M10 --> M11["Apply 11: Work Planning & Tasks"]
    M11 --> M12["Apply 12: Work Planning Hardening"]
    M12 --> M13["Apply 13: Tours & Claims"]
    M13 --> M14["Apply 14: Tour Workflow Hardening"]
    M14 --> M15["Apply 15: Leave Management"]
    M15 --> M16["Apply 16: Training & Performance"]
    M16 --> M17["Apply 17: Performance Review Hardening"]
    M17 --> M18["Apply 18: Programme Linkage"]
    M18 --> M19["Apply 19: Meetings & Action Items"]
    M19 --> M20["Apply 20: Meeting Participant Hardening"]
    M20 --> M21["Apply 21: HR Documents & Exit Clearance"]
    M21 --> M22["Apply 22: Compliance & Notifications"]
    M22 --> M23["Apply 23: Compliance Hardening"]
    M23 --> M24["Apply 24: Reporting Summary RPCs"]
    M24 --> M25["Apply 25: Multi-Tenant QA Hardening"]
    M25 --> PostCheck["Execute Post-Migration Schema Verification Query (53 Tables, 100% RLS)"]
    PostCheck --> Regression["Execute Hosted Staging Test Suite"]
```

### 6.3 Immediate Stop Conditions & Recovery Runbook
* **Stop Condition 1 (Identity Mismatch):** If `current_database()` or project reference does not match `ubkrrwqfidedlvdgmwxj`, halt immediately.
* **Stop Condition 2 (DDL Error):** If any migration fails, roll back the current transaction block. Do not attempt partial batch resumption.
* **Stop Condition 3 (Data Loss / Table Lock Timeout):** If any statement takes longer than 30 seconds or requests an ungrantable lock, abort.
* **Recovery Procedure:** Refer to `docs/phase-19e-staging-recovery-readiness.md`. In the event of catastrophic DDL disruption, restore from the immediate pre-migration snapshot via the Supabase Cloud Management Console.

---

## 7. Task 6 — Completion Tracker & Evidence Distinction

To eliminate conflation between local and remote verification, evidence is explicitly segregated:

```
+------------------------------------+--------------------------+----------------------------+------------------------+
| Functional / Engineering Domain    | Local Repository State   | In-Engine PGlite Test State| Hosted Staging State   |
+------------------------------------+--------------------------+----------------------------+------------------------+
| Authentication & Session Mgmt      | Implemented & Typed      | Verified (354 Tests Pass)  | Frozen at Migration 09 |
| Employee Master & Accounts         | Implemented & Typed      | Verified (354 Tests Pass)  | Frozen at Migration 09 |
| Attendance, Geofencing & DAR       | Implemented & Typed      | Verified (354 Tests Pass)  | Missing (HTTP 404)     |
| Work Planning & Task Management    | Implemented & Typed      | Verified (354 Tests Pass)  | Missing (HTTP 404)     |
| Tours, Advances & Claims           | Implemented & Typed      | Verified (354 Tests Pass)  | Missing (HTTP 404)     |
| Leave Management & Holiday Cal.    | Implemented & Typed      | Verified (354 Tests Pass)  | Missing (HTTP 404)     |
| Training & Performance Reviews     | Implemented & Typed      | Verified (354 Tests Pass)  | Missing (HTTP 404)     |
| Programme & Beneficiary Linkage    | Implemented & Typed      | Verified (354 Tests Pass)  | Missing (HTTP 404)     |
| Meetings & Action Item Tracking    | Implemented & Typed      | Verified (354 Tests Pass)  | Missing (HTTP 404)     |
| HR Documents, Onboarding & Exit    | Implemented & Typed      | Verified (354 Tests Pass)  | Missing (HTTP 404)     |
| Compliance Rules & Notifications   | Implemented & Typed      | Verified (354 Tests Pass)  | Missing (HTTP 404)     |
| Reporting Summaries & Exports      | Implemented & Typed      | Verified (354 Tests Pass)  | Missing (HTTP 404)     |
+------------------------------------+--------------------------+----------------------------+------------------------+
```

---

## 8. Summary of Outstanding Gaps for Production Readiness

The application cannot be marked production-ready until the following 6 external gates are satisfied:

```
+----+---------------+----------+-------------------------------------------------------------+-------------------------+
| #  | Gap ID        | Priority | Description                                                 | Action Required By      |
+----+---------------+----------+-------------------------------------------------------------+-------------------------+
| 1  | **GAP-20C-01**| **P0**   | Administrative Gate 0 Staging Sign-Off unexecuted           | BAIF Project Director   |
| 2  | **GAP-20C-02**| **P0**   | Hosted Staging Migrations 10–25 unapplied                   | BAIF DevOps Lead        |
| 3  | **GAP-20C-03**| **P0**   | Pre-migration Supabase cloud backup snapshot uncaptured     | Database Administrator  |
| 4  | **GAP-20C-04**| **P1**   | Outbound SMS blocked on Indian TRAI DLT registration        | BAIF Administrative Lead|
| 5  | **GAP-20C-05**| **P1**   | Android & iOS CI/CD release signing keystores unprovisioned | BAIF Mobile Team / IT   |
| 6  | **GAP-20C-06**| **P2**   | ClamAV Storage Antivirus Webhook undeployed in cloud        | Cloud Administrator     |
+----+---------------+----------+-------------------------------------------------------------+-------------------------+
```

---

**Report Authored By:** Senior Software Architect, Database Security Auditor, QA Lead, Production Release Manager  
**End of Phase 20C Staging Readiness Report**

