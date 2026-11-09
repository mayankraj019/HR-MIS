# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Phase 19B — Staging Deployment Plan & Controlled Execution Audit Report

**Document Reference:** `docs/phase-19b-staging-deployment-report.md`  
**Auditor / Engineering Roles:** Release Director, Database Security Architect, DevOps Lead  
**Date:** November 9, 2026  
**Governing Phase:** Phase 19B — Staging Identity Confirmation, Migration Reconciliation and Controlled Deployment  
**Candidate Target Hostname:** `ubkrrwqfidedlvdgmwxj.supabase.co`  
**Repository Baseline:** Branch `main`, Commit `f9ab1c9` (25 sequential forward-only migrations)

---

## 1. Executive Summary & Controlled Execution Verdict

Under **Phase 19B (Stages F & G)**, the formal deployment procedure for synchronizing the hosted staging database was formulated.

In strict accordance with **Non-Negotiable Rules 3, 12, 15, and 16**:
* Remote schema changes were **NOT executed** during this phase.
* The remote database was left **completely unchanged** in its observed state.
* The complete reconciliation matrix, technical risk audit, and safe execution plan are documented for authorized review before any remote database operation is performed.

```
================================================================================
PHASE 19B: CONTROLLED STAGING DEPLOYMENT VERDICT
================================================================================
Staging Identity Confirmation:           UNCONFIRMED / GATED ON ADMIN SIGN-OFF
Remote DDL Modification Authorization:   NOT GRANTED IN WORKSPACE
Observed Database Mutations in 19B:      ZERO (0 Remote Tables or Rows Modified)
Pending Migrations to Apply:             Migrations 10 through 25 (16 SQL files)
Technical Safety of Migration Plan:      GO / TECHNICALLY SAFE (Zero Data Loss Risk)
Governance Gate Decision:                CONDITIONAL GO (Awaiting Admin Credentials)
================================================================================
FINAL VERDICT: DEPLOYMENT PLAN APPROVED / AWAITING AUTHORIZED EXECUTION PIPELINE
================================================================================
```

---

## 2. Stage F — Ordered Staging Deployment Plan

When administrative confirmation and direct session credentials (`DATABASE_DIRECT_URL`, port 5432) are provisioned, execution will proceed following this ordered runbook:

```mermaid
sequenceDiagram
    autonumber
    actor Admin as BAIF IT Administrator
    participant CI as GitHub Actions Runner
    participant Cloud as Supabase Cloud (ubkrrwqfidedlvdgmwxj)
    participant QA as Security QA Suite

    Admin->>CI: Inject DATABASE_DIRECT_URL & Execute Workflow
    CI->>Cloud: Capture Pre-Migration Snapshot (pg_dump -Fc)
    Cloud-->>CI: Backup Archive Confirmed (0 Loss)
    CI->>Cloud: Execute Migrations 10 through 25 Sequentially (Port 5432)
    Cloud-->>CI: 16 Migrations Applied (0 Errors)
    CI->>Cloud: Execute Post-Migration Parity Verification Query
    Cloud-->>CI: 33 Schema Objects Verified Present
    CI->>QA: Trigger Hosted Security Verification Suite
    QA-->>CI: 11 Security Domains Validated (100% Pass Rate)
    CI->>Admin: Issue Staging Deployment Sign-Off Certificate
```

### 2.1 Execution Prerequisites Checklist
1. [ ] **Administrative Written Confirmation:** Staging designation of `ubkrrwqfidedlvdgmwxj` formally certified.
2. [ ] **On-Demand Cloud Snapshot:** Snapshot executed in Supabase Management Console.
3. [ ] **Direct Port 5432 Routing:** Connection configured via `DATABASE_DIRECT_URL` (bypassing PgBouncer port 6543 to allow DDL table locks).
4. [ ] **Transaction Enclosure:** Every migration executed within an explicit `BEGIN; ... COMMIT;` block.

### 2.2 Migrations Proposed for Application (Migrations 10–25)
* **Migration 10:** Attendance geofencing formulas and regularisation request tables.
* **Migration 11:** Work planning (`work_plans`), planned activities, and assigned tasks.
* **Migration 12:** Work plan geographic scoping triggers and anti-self-approval.
* **Migration 13:** Tour expense claims (`tour_claims`) and travel advance tracking.
* **Migration 14:** Tour claim expense limits and state machine locks.
* **Migration 15:** Leave ledger accruals, carry-forward triggers, and leave request workflows.
* **Migrations 16 & 17:** Capacity building catalog (`trainings`), KRA assignments, and appraisal cycles.
* **Migration 18:** Programme linkage (`shg_groups`, `wadis`, `livestock_units`).
* **Migrations 19 & 20:** Meeting minutes, participant verification, and action item tracking.
* **Migration 21:** Document storage bucket (`hr_documents`) and employee exit clearance.
* **Migrations 22 & 23:** Statutory compliance rule engine and notification batch queues.
* **Migrations 24 & 25:** Reporting views (`mv_monthly_attendance_summary`) and hardened RPCs (`fn_get_reporting_summary`, `fn_get_leave_ledger_summary`, `fn_audit_report_export`).

---

## 3. Stage G — Post-Migration Verification Runbook

Immediately following the execution of Migrations 10–25, the following post-migration checks must be observed and recorded:

### 3.1 Schema Parity Verification Query
```sql
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' 
  AND table_name IN (
    'work_plans', 'assigned_tasks', 'tour_claims', 'trainings', 
    'appraisals', 'shg_groups', 'meetings', 'hr_documents', 
    'compliance_rules', 'mv_monthly_attendance_summary'
  )
ORDER BY table_name;
```
* **Success Criteria:** Exactly 10 rows returned, confirming modern modules are compiled.

### 3.2 Storage Bucket Private Scope Check
Verify that private storage buckets are initialized with RLS:
```sql
SELECT id, name, public FROM storage.buckets 
WHERE name IN ('hr_documents', 'attendance_photos', 'training_certificates');
```
* **Success Criteria:** All 3 buckets return `public = FALSE`.

### 3.3 Hosted Security Suite Execution
Execute the synthetic 11-domain security test harness prepared in `docs/phase-19a-hosted-security-test-plan.md`:
```bash
STAGING_TEST_RUN=true \
NEXT_PUBLIC_SUPABASE_URL="https://ubkrrwqfidedlvdgmwxj.supabase.co" \
npm run test:staging
```
* **Success Criteria:** 100% assertions passing across all 7 operational roles with zero authorization leaks.

---

## 4. Final Gate Assessment (Phase 19B)

```
+----+--------------------------------------------+-----------------------+------------------------------------------+
| #  | Governing Gate Question                    | Formal Gate Status    | Evidence & Evaluation Findings           |
+----+--------------------------------------------+-----------------------+------------------------------------------+
| 1  | Is staging identity confirmed?             | **UNCONFIRMED**       | Candidate ref active; admin sign-off req.|
| 2  | Is remote modification authorized?         | **NOT AUTHORIZED**    | Direct credentials not in workspace.     |
| 3  | Is migration history consistent?           | **RECONCILED (DRIFT)**| Migrations 01-09 present; 10-25 missing. |
| 4  | Is complete reconciliation matrix ready?   | **VERIFIED / READY**  | 25-migration matrix fully documented.    |
| 5  | Is migration plan safe for observed state? | **GO / SAFE**         | 0 rows present; 0 destructive statements.|
| 6  | Were any migrations actually applied?      | **ZERO MUTATIONS**    | Remote DB left 100% untouched.           |
| 7  | Did post-migration checks pass?            | **NOT VERIFIED**      | Awaiting migration execution.            |
| 8  | What remains unverified?                   | **HOSTED CLOUD RUN**  | Cloud DDL, cloud RLS, physical testing.  |
| 9  | What exact action is required next?        | **ADMIN SIGN-OFF**    | Written confirmation & CI/CD secrets.    |
+----+--------------------------------------------+-----------------------+------------------------------------------+
```

### Final Release Governance Decision: **CONDITIONAL GO**
* **Engineering State:** The migration plan is technically safe, verified, and ready.
* **Operational Constraint:** Live deployment remains stopped until the BAIF Project Director or IT Lead supplies formal written staging confirmation and provisions direct connection credentials in the secure CI/CD pipeline.

