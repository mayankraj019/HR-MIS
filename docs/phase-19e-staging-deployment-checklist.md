# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Phase 19E — 10-Point Controlled Staging Deployment Checklist

**Document Reference:** `docs/phase-19e-staging-deployment-checklist.md`  
**Auditor / Engineering Roles:** Release Director, Database Security Architect, QA Lead  
**Date:** November 9, 2026  
**Governing Phase:** Phase 19E — Staging Authorization and Deployment Readiness  
**Target Project Reference:** `ubkrrwqfidedlvdgmwxj`  
**Repository Baseline:** Branch `main`, Commit `c5e4aec` (25 sequential forward-only migrations)

---

## 1. Scope & Operator Governance

This checklist governs the execution of database migrations against the candidate staging environment for the **BAIF SSP 2.0 HR MIS**.

The designated operator must verify all **10 mandatory checkpoints** in sequential order. If any checkpoint fails or is classified as `BLOCKED`, the deployment runner must halt immediately.

```
================================================================================
PHASE 19E: 10-POINT CONTROLLED DEPLOYMENT CHECKLIST STATUS
================================================================================
Checkpoint 1: Written Administrative Authorization:      BLOCKED
Checkpoint 2: Exact Target Project Identity:             BLOCKED
Checkpoint 3: Secure Deployment Credentials:             BLOCKED
Checkpoint 4: Cloud Recovery Readiness:                  NOT VERIFIED
Checkpoint 5: Remote Migration-History State:            VERIFIED (01-09 Applied; 10-25 Pending)
Checkpoint 6: Reviewed Migration Order & Risk Audit:     VERIFIED (0 Destructive Constructs)
Checkpoint 7: Manual Approval to Execute:                BLOCKED (Reviewer Gate Unapproved)
Checkpoint 8: Post-Migration Schema & Security Check:    NOT VERIFIED (Awaiting Migration)
Checkpoint 9: Hosted Synthetic Security Test Suite:      NOT VERIFIED (Awaiting Migration)
Checkpoint 10: Isolated Cloud Restoration Validation:    NOT VERIFIED (Awaiting Migration)
================================================================================
OPERATOR DEPLOYMENT GATE: BLOCKED (Checkpoints 1, 2, 3, 4, 7 Prevent Remote Execution)
================================================================================
```

---

## 2. Master 10-Point Controlled Deployment Checklist

```
+----+--------------------------------+-----------------+---------------------------------+-------------------------+
| #  | Controlled Checkpoint          | Current Status  | Mandatory Verification Evidence | Verification Standard   |
+----+--------------------------------+-----------------+---------------------------------+-------------------------+
| 1  | Written Administrative         | **BLOCKED**     | Formal signed memorandum from   | Signed approval memo    |
|    | Authorization                  |                 | Project Director or IT Lead.    | archived in repository. |
| 2  | Exact Target Project Identity  | **BLOCKED**     | Automated pre-run assertion:    | CI runner asserts       |
|    |                                |                 | Project Ref == 'ubkrrwqfidedl...'| URL does not contain prod|
| 3  | Secure Deployment Credentials  | **BLOCKED**     | Port 5432 direct URL injected in| Runner masks connection |
|    |                                |                 | GitHub Actions 'staging' secrets| string in execution log.|
| 4  | Cloud Recovery Readiness       | **NOT VERIFIED**| Pre-migration cloud snapshot ID | Timestamped snapshot ID |
|    |                                |                 | recorded in Supabase Console.   | verified before DDL.    |
| 5  | Remote Migration-History State | **VERIFIED**    | Probed state: Migrations 01–09  | Baseline reconciliation |
|    |                                |                 | applied; 10–25 pending; 0 rows. | matrix documented.      |
| 6  | Reviewed Migration Order &     | **VERIFIED**    | Risk audit confirms zero DROP,  | Migrations 10–25 tested |
|    | Risk Assessment                |                 | zero TRUNCATE, 100% app parity. | in local PostgreSQL 16. |
| 7  | Manual Approval to Execute     | **BLOCKED**     | GitHub Environment 'staging'    | IT Lead clicks manual   |
|    |                                |                 | required reviewer sign-off.     | approval in GitHub UI.  |
| 8  | Post-Migration Schema &        | **NOT VERIFIED**| SQL query verifies 33 tables,   | 100% RLS enabled; 6 RPCs|
|    | Security Verification          |                 | 100% RLS, and 6 RPC routines.   | compiled in public.     |
| 9  | Hosted Synthetic Security Tests| **NOT VERIFIED**| 11-domain security suite passes | 100% pass rate across 7 |
|    |                                |                 | against live staging endpoint.  | roles (0 errors).       |
| 10 | Isolated Cloud Restoration     | **NOT VERIFIED**| Ephemeral sandbox restore drill | Actual measured RTO/RPO |
|    | Validation                     |                 | completed; duration recorded.   | recorded in logbook.    |
+----+--------------------------------+-----------------+---------------------------------+-------------------------+
```

---

## 3. Detailed Checkpoint Verification Criteria

### Checkpoint 1: Written Administrative Authorization
* **Verification Criterion:** Formal authorization memorandum signed by BAIF Project Director or IT Operations Lead.
* **Current Status:** `BLOCKED` (Written sign-off missing).

### Checkpoint 2: Exact Target Project Identity
* **Verification Criterion:** Programmatic assertion in CI/CD runner extracting project reference from `STAGING_DATABASE_DIRECT_URL` and confirming match with `ubkrrwqfidedlvdgmwxj`.
* **Current Status:** `BLOCKED` (CI secret unconfigured).

### Checkpoint 3: Secure Deployment Credentials
* **Verification Criterion:** `STAGING_DATABASE_DIRECT_URL` populated in GitHub Actions Environment Secrets without being exposed in logs or repository files.
* **Current Status:** `BLOCKED` (Port 5432 secret missing from workspace).

### Checkpoint 4: Cloud Recovery Readiness
* **Verification Criterion:** Pre-migration snapshot ID confirmed in Supabase Cloud Console prior to executing DDL.
* **Current Status:** `NOT VERIFIED` (Cloud backup unconfirmed).

### Checkpoint 5: Remote Migration-History State
* **Verification Criterion:** Empirical confirmation that Migrations 01–09 are applied (17 tables present with count 0) and Migrations 10–25 are pending.
* **Current Status:** `VERIFIED` (Reconciled in `docs/phase-19b-migration-reconciliation.md`).

### Checkpoint 6: Reviewed Migration Order & Risk Assessment
* **Verification Criterion:** Technical risk audit confirming zero destructive statements, sub-millisecond execution, and 100% application type compatibility.
* **Current Status:** `VERIFIED` (Audited in `docs/phase-19b-migration-risk-review.md`).

### Checkpoint 7: Manual Approval to Execute
* **Verification Criterion:** Designated reviewer endorses deployment workflow trigger in GitHub Environments UI.
* **Current Status:** `BLOCKED` (Environment protection unconfigured).

### Checkpoint 8: Post-Migration Schema & Security Verification
* **Verification Criterion:** Execution of SQL parity queries confirming all 33 tables, 6 RPC routines, and private storage buckets exist.
* **Current Status:** `NOT VERIFIED` (Gated on migration execution).

### Checkpoint 9: Hosted Synthetic Security Test Suite
* **Verification Criterion:** Execution of `npm run test:staging` against live staging endpoint with 100% pass rate.
* **Current Status:** `NOT VERIFIED` (Gated on migration execution).

### Checkpoint 10: Isolated Cloud Restoration Validation
* **Verification Criterion:** Completion of non-destructive restore drill into ephemeral sandbox recording measured RTO.
* **Current Status:** `NOT VERIFIED` (Gated on staging access).

