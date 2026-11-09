# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Phase 19A — Hosted Staging Database Security Test Plan & Verification Runbook

**Document Reference:** `docs/phase-19a-hosted-security-test-plan.md`  
**Author / Engineering Roles:** Application Security Engineer, Database Security Reviewer, QA Lead  
**Date:** November 9, 2026  
**Governing Phase:** Phase 19A — Hosted Staging Verification and Safe Database Migration  
**Target Environments:** Hosted Supabase Staging (`ubkrrwqfidedlvdgmwxj.supabase.co`)  
**Repository Baseline:** Branch `main`, Commit `f9ab1c9` (25 sequential forward-only migrations)

---

## 1. Scope & Objective

This document defines the **Hosted Security & Authorization Verification Suite** designed to execute against the dedicated Supabase Staging environment (`ubkrrwqfidedlvdgmwxj.supabase.co`) immediately following the completion of the migration baseline alignment.

```
================================================================================
HOSTED SECURITY TEST SUITE VERIFICATION STATUS
================================================================================
Local In-Engine Test Verification:       VERIFIED (341/341 tests passing in PGlite)
Hosted Staging Cloud Execution Status:   PENDING HOSTED MIGRATION EXECUTION
Controlled Test Fixture Definition:      PREPARED (Zero Live Employee PII)
Seven-Role Cloud Verification:           GATED ON STAGING MIGRATION APPLY
================================================================================
```

> [!IMPORTANT]
> **GOVERNANCE STAGE 6 MANDATE**  
> *"Use controlled staging test accounts and synthetic test data only. Do not declare hosted authorization verified until these tests have actually run against the hosted environment."*  
> Hosted authorization remains unverified until these test scenarios are executed against the live PostgreSQL staging cluster with real JWT claims.

---

## 2. Controlled Synthetic Test Fixtures (Staging Only)

All security verification scenarios operate exclusively with synthetic, deterministic test records. **No real employee names, national IDs, or telephone numbers are utilized.**

```
+----------------------------------------------------------------------------------------------------+
|                                    CONTROLLED TEST FIXTURES                                        |
+--------------------------+--------------------------------------+----------------------------------+
| Fixture Identifier       | Primary Role                         | Scope Assignment                 |
+--------------------------+--------------------------------------+----------------------------------+
| `staging_super_admin`    | `SUPER_ADMIN`                        | Organization-wide Governance     |
| `staging_prog_mgr`       | `PROGRAMME_MANAGER`                  | Project: Swayamshree 2.0 (SSP)   |
| `staging_state_mgr`      | `STATE_MANAGER`                      | State: Gujarat                   |
| `staging_dist_mgr_dahod` | `DISTRICT_MANAGER`                   | District: Dahod                  |
| `staging_block_mgr_jhal` | `BLOCK_MANAGER`                      | Block: Jhalod (Dahod District)   |
| `staging_mis_mgr`        | `MIS_MANAGER`                        | Organization-wide (Read-Only)    |
| `staging_emp_jhalod`     | `EMPLOYEE`                           | Jhalod Block / SSP 2.0 Project   |
| `staging_emp_surat`      | `EMPLOYEE`                           | Surat District (Foreign Scope)   |
+--------------------------+--------------------------------------+----------------------------------+
```

---

## 3. Itemized Security Verification Scenarios

The hosted test harness verifies 11 critical security and data integrity domains:

### 3.1 Domain 1: Seven-Role Row Level Security (RLS) Isolation
* **Scenario 1.1 (Cross-District Read Isolation):** Authenticate as `staging_dist_mgr_dahod`. Execute query against `attendance_records` and `daily_activities` for `staging_emp_surat`.
  - **Expected Result:** HTTP 200 with empty array (`[]`). RLS strictly filters out foreign district rows.
* **Scenario 1.2 (Peer Employee Read Isolation):** Authenticate as `staging_emp_jhalod`. Query attendance records of `staging_emp_surat`.
  - **Expected Result:** Empty array (`[]`). Employees can only view records where `employee_id = auth.uid()`.
* **Scenario 1.3 (MIS Manager Read-Only Verification):** Authenticate as `staging_mis_mgr`. Attempt `INSERT` into `attendance_records`.
  - **Expected Result:** HTTP 403 Forbidden / PostgREST RLS policy denial.

### 3.2 Domain 2: Anti-Self-Approval Enforcement
* **Scenario 2.1 (Leave Self-Approval):** Authenticate as `staging_dist_mgr_dahod`. Submit leave request for self. Attempt to set `approval_status = 'APPROVED'`.
  - **Expected Result:** Operation rejected by database trigger `fn_prevent_self_leave_approval()` with exception: `Security Invariant Violation: Approver cannot approve own leave request`.
* **Scenario 2.2 (Attendance Regularisation Self-Approval):** Attempt self-approval of attendance regularisation.
  - **Expected Result:** Rejected by trigger `chk_anti_self_approval`.
* **Scenario 2.3 (Tour Claim Self-Approval):** Attempt self-approval of tour advance or travel claim.
  - **Expected Result:** Rejected by trigger `fn_prevent_self_tour_approval()`.

### 3.3 Domain 3: Privilege Escalation & Role Tampering Defense
* **Scenario 3.1 (Direct Role Modification Attempt):** Authenticate as `staging_emp_jhalod`. Attempt `UPDATE` on `public.user_roles` to assign `role = 'SUPER_ADMIN'`.
  - **Expected Result:** Blocked by trigger `fn_prevent_self_role_escalation()` with exception: `Unauthorized: Only SUPER_ADMIN can modify account roles or activation status`.
* **Scenario 3.2 (Client Role Override Immunity):** Alter client JWT claim locally to spoof `SUPER_ADMIN`. Query `public.system_activity_logs`.
  - **Expected Result:** PostgREST gateway validates JWT signature with Supabase JWT secret; spoofed token immediately rejected with HTTP 401 Unauthorized.

### 3.4 Domain 4: Storage Bucket Security & Private Access
* **Scenario 4.1 (Unauthenticated Direct Storage Download):** Issue direct HTTP GET to `https://ubkrrwqfidedlvdgmwxj.supabase.co/storage/v1/object/public/hr_documents/sample_contract.pdf`.
  - **Expected Result:** HTTP 404 / 403. Public access disabled on bucket.
* **Scenario 4.2 (Signed URL Expiration):** Generate signed URL with 60-second TTL. Attempt download after 61 seconds.
  - **Expected Result:** HTTP 400 Expired Token.

### 3.5 Domain 5: Immutable Audit Logging Coverage
* **Scenario 5.1 (Tamper Defense on Audit Trail):** Authenticate as `staging_super_admin`. Attempt `DELETE FROM public.system_activity_logs` or `TRUNCATE`.
  - **Expected Result:** PostgreSQL error: `permission denied for table system_activity_logs` (Revocation of DML verified).
* **Scenario 5.2 (State Transition Attribution):** Approve a task or leave request. Verify corresponding record inserted into `system_activity_logs` capturing `performed_by_user_id`, old state, new state, and timestamp.

### 3.6 Domain 6: Data Integrity & Calculation Guardrails
* **Scenario 6.1 (Multi-Punch Attendance Day Inflation):** Insert `MORNING_CHECKIN` and `EVENING_CHECKOUT` for same employee on same date. Call `fn_get_reporting_summary`.
  - **Expected Result:** `totalPresentDays` returns exactly `1` (Distinct date counting verified).
* **Scenario 6.2 (Multi-Day Leave Window Clipping):** Create leave request spanning Oct 25 to Nov 5 (12 calendar days). Query summary for November (Nov 1 to Nov 30).
  - **Expected Result:** `approvedLeaveDays` returns exactly `5` (Clipped to period boundary).
* **Scenario 6.3 (Large Dataset Aggregation):** Call `fn_get_leave_ledger_summary` with employee having > 1,000 ledger records.
  - **Expected Result:** Returns exact closing balance without PostgREST row truncation.

### 3.7 Domain 7: Offline Synchronization & Idempotency
* **Scenario 7.1 (Duplicate Mutation Prevention):** Post two attendance inserts containing identical `client_mutation_id`.
  - **Expected Result:** Second insert rejected by partial unique index `idx_attendance_client_mutation_id`; zero duplicate records created.

---

## 4. Execution Harness & Post-Migration Verification Command

Upon completion of staging migration, the automated verification script will be executed via Node.js test runner against the live staging endpoint:

```bash
# Execute Hosted Staging Integration Test Suite
STAGING_TEST_RUN=true \
NEXT_PUBLIC_SUPABASE_URL="https://ubkrrwqfidedlvdgmwxj.supabase.co" \
npm run test:staging
```

### Required Sign-Off Authority
* **QA Lead:** Validates test execution logs and 100% pass rate.
* **Application Security Reviewer:** Confirms zero authorization bypasses or RLS leaks.

