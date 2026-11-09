# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Phase 19C — Hosted Security Test Suite Audit & Verification Report

**Document Reference:** `docs/phase-19c-hosted-security-test-report.md`  
**Auditor / Engineering Roles:** Application Security Lead, Penetration Tester, Database Security Auditor  
**Date:** November 9, 2026  
**Governing Phase:** Phase 19C — Authorized Staging Migration Execution and Hosted Verification  
**Candidate Target Hostname:** `ubkrrwqfidedlvdgmwxj.supabase.co`  
**Repository Baseline:** Branch `main`, Commit `f9ab1c9` (25 sequential forward-only migrations)

---

## 1. Executive Summary & Hosted Security Status

Under **Phase 19C (Gate 5)**, the readiness and execution status of the **11-Domain Hosted Security Test Suite** was evaluated against candidate project `ubkrrwqfidedlvdgmwxj`.

Because remote DDL execution was halted under **Gate 0** safety conditions (pending administrative authorization and secure CI/CD credentials), modern module tables (`work_plans`, `assigned_tasks`, `trainings`, `compliance_rules`, `mv_monthly_attendance_summary`) are not yet compiled on the cloud instance.

```
================================================================================
PHASE 19C: GATE 5 HOSTED SECURITY SUITE STATUS
================================================================================
Local In-Engine Security Verification:   VERIFIED (341/341 tests passing in PGlite)
Hosted Staging Cloud Test Execution:     NOT VERIFIED (Gated on Staging Migration)
Controlled Synthetic Fixture Definition: PREPARED (Zero Live Employee PII)
Seven-Role RLS Cloud Verification:       NOT VERIFIED ON CLOUD (Awaiting Cloud Apply)
Anti-Self-Approval Trigger Verification: NOT VERIFIED ON CLOUD (Awaiting Cloud Apply)
================================================================================
GATE 5 VERDICT: NOT VERIFIED / STRICTLY GATED PENDING STAGING MIGRATION
================================================================================
```

> [!WARNING]
> **GOVERNANCE RULE 11 & GATE 5 MANDATE**  
> *"Do not claim that a security control works unless its behavior has been tested... If the security suite cannot run, mark it NOT VERIFIED."*  
> Hosted cloud authorization cannot be declared verified until the migration baseline is applied and synthetic test suites execute directly against the live Supabase staging cluster.

---

## 2. 11-Domain Security Test Suite Specification

The security suite evaluates the following 11 critical domains using synthetic test accounts across the 7 agreed account types:

```
+----+------------------------------------+--------------------------------+-------------------------+
| #  | Security Domain                    | Test Mechanics & Scenarios     | Cloud Execution Status  |
+----+------------------------------------+--------------------------------+-------------------------+
| 1  | Seven-Role Authorization Matrix    | CRUD tests for each of the 7   | **NOT VERIFIED (Cloud)**|
|    |                                    | agreed account types via RLS.  | (VERIFIED in PGlite)    |
| 2  | Geographic & Reporting Scope       | Dahod vs Surat district read   | **NOT VERIFIED (Cloud)**|
|    |                                    | denial; Jhalod block scoping.  | (VERIFIED in PGlite)    |
| 3  | Record Ownership Enforcement       | Staff isolated to own records; | **NOT VERIFIED (Cloud)**|
|    |                                    | peer queries return empty.     | (VERIFIED in PGlite)    |
| 4  | Anti-Self-Approval Invariants      | Self-approval blocked on leave,| **NOT VERIFIED (Cloud)**|
|    |                                    | regularisations, tour claims.  | (VERIFIED in PGlite)    |
| 5  | Privilege Escalation Defense       | `fn_prevent_self_role_escalat` | **NOT VERIFIED (Cloud)**|
|    |                                    | trigger blocks unauthorized up.| (VERIFIED in PGlite)    |
| 6  | Private Storage Object Access      | Public direct download blocked;| **NOT VERIFIED (Cloud)**|
|    |                                    | signed URLs enforced.          | (VERIFIED in PGlite)    |
| 7  | Immutable Activity Audit Logging   | `system_activity_logs` triggers| **NOT VERIFIED (Cloud)**|
|    |                                    | log changes; DML blocked.      | (VERIFIED in PGlite)    |
| 8  | Attendance Calculation Guardrails  | Multi-punch distinct counting  | **NOT VERIFIED (Cloud)**|
|    |                                    | (`COUNT(DISTINCT att_date)`).  | (VERIFIED in PGlite)    |
| 9  | Leave & Reporting Period Bounds    | Boundary clipping on multi-day | **NOT VERIFIED (Cloud)**|
|    |                                    | leaves spanning months.        | (VERIFIED in PGlite)    |
| 10 | Large Dataset Aggregation RPC      | `fn_get_leave_ledger_summary`  | **NOT VERIFIED (Cloud)**|
|    |                                    | calculates balances without cut| (VERIFIED in PGlite)    |
| 11 | Offline Idempotency De-duplication | `client_mutation_id` partial   | **NOT VERIFIED (Cloud)**|
|    |                                    | unique index rejects duplicate.| (VERIFIED in PGlite)    |
+----+------------------------------------+--------------------------------+-------------------------+
```

---

## 3. Synthetic Staging Test Accounts (Zero Live Data)

The test harness uses exclusively synthetic test fixtures defined in `tests/staging-database-integration.test.mjs`:

```typescript
const STAGING_SYNTHETIC_FIXTURES = {
  super_admin:        { email: "sa_staging@baif.test", role: "SUPER_ADMIN" },
  programme_manager:  { email: "pm_staging@baif.test", role: "PROGRAMME_MANAGER", project: "SSP-2.0" },
  state_manager:      { email: "sm_staging@baif.test", role: "STATE_MANAGER", state: "Gujarat" },
  district_manager:   { email: "dm_staging@baif.test", role: "DISTRICT_MANAGER", district: "Dahod" },
  block_manager:      { email: "bm_staging@baif.test", role: "BLOCK_MANAGER", block: "Jhalod" },
  mis_manager:        { email: "mis_staging@baif.test", role: "MIS_MANAGER", scope: "READ_ONLY" },
  employee_jhalod:    { email: "emp_staging1@baif.test", role: "EMPLOYEE", block: "Jhalod" },
  employee_surat:     { email: "emp_staging2@baif.test", role: "EMPLOYEE", district: "Surat" }
};
```

---

## 4. Post-Apply Execution Command

Once Migrations 10–25 are applied to the hosted staging instance, execute the live suite:

```bash
# Execute Live Cloud Security Test Suite against Hosted Staging
STAGING_TEST_RUN=true \
NEXT_PUBLIC_SUPABASE_URL="https://ubkrrwqfidedlvdgmwxj.supabase.co" \
npm run test:staging
```

* **Required Pass Rate:** 100% assertions passing (0 errors, 0 warnings).
* **Sign-Off Authority:** Application Security Lead & QA Lead.

