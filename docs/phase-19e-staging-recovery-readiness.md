# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Phase 19E — Staging Disaster Recovery & Cloud Restoration Readiness Specification

**Document Reference:** `docs/phase-19e-staging-recovery-readiness.md`  
**Auditor / Engineering Roles:** Database Reliability Engineer, Infrastructure Lead, Privacy Reviewer  
**Date:** November 9, 2026  
**Governing Phase:** Phase 19E — Staging Authorization and Deployment Readiness  
**Target Project Reference:** `ubkrrwqfidedlvdgmwxj`  
**Repository Baseline:** Branch `main`, Commit `c5e4aec` (25 sequential forward-only migrations)

---

## 1. Executive Summary & Recovery Gate Status

Under **Phase 19E (Task 4)**, this document specifies the **Cloud Recovery Readiness Requirements** that must be fulfilled to establish disaster recovery resilience for the candidate Supabase staging project `ubkrrwqfidedlvdgmwxj`.

In strict adherence to **Mandatory Safety Rules 8, 9, and 10**:
* Local in-engine database restore tests do **not** constitute proof of cloud backup recoverability.
* Cloud restoration readiness is formally classified as **`NOT VERIFIED / KEPT OPEN`**.
* No recovery objectives (RPO/RTO) may be declared met until an empirical, isolated cloud restore drill has been completed and its duration recorded.

```
================================================================================
PHASE 19E: CLOUD DISASTER RECOVERY READINESS STATUS
================================================================================
Requirement 1: Cloud Recovery Point Existence:   NOT VERIFIED (Cloud Snapshot Unverified)
Requirement 2: Project & Environment Parity:    NOT VERIFIED (Cloud Project Tag Uncertified)
Requirement 3: Isolated Restoration Environment: NOT VERIFIED (Ephemeral Sandbox Unprovisioned)
Requirement 4: Non-Destructive Restore Runbook:  VERIFIED (Protocol Documented)
Requirement 5: Measured Cloud RTO/RPO Metrics:   NOT VERIFIED (Cloud Drill Unperformed)
================================================================================
CURRENT CLUSTER RECOVERY VERDICT: NOT VERIFIED / DISASTER RECOVERY GATE REMAINS OPEN
================================================================================
```

---

## 2. 5-Point Recovery Readiness Evidence Specification

To satisfy Step 4 and close the disaster recovery gate, the following five evidentiary items must be verified:

```
+----+--------------------------------+-----------------+---------------------------------+-------------------------+
| #  | Recovery Readiness Requirement | Current Status  | Evidence Required to Satisfy    | Responsible Authority   |
+----+--------------------------------+-----------------+---------------------------------+-------------------------+
| 1  | Active Cloud Recovery Point    | **NOT VERIFIED**| Timestamped backup snapshot ID  | BAIF IT Operations Lead |
|    |                                |                 | in Supabase Cloud Console.      |                         |
| 2  | Environment & Project Parity   | **NOT VERIFIED**| Verification that snapshot      | Database Reliability    |
|    |                                |                 | belongs to `ubkrrwqfidedlvdgmwxj`| Engineer                |
| 3  | Isolated Restoration Sandbox   | **NOT VERIFIED**| Ephemeral PostgreSQL 16 cluster | DevOps Lead             |
|    |                                |                 | provisioned for drill only.     |                         |
| 4  | Non-Destructive Restore Safety | **VERIFIED**    | Runbook strictly forbids        | Application Security    |
|    |                                |                 | restoring over live staging.    | Lead                    |
| 5  | Measured Cloud RTO/RPO Metrics | **NOT VERIFIED**| Real execution log recording    | Database Reliability    |
|    |                                |                 | exact restore duration (ms).    | Engineer                |
+----+--------------------------------+-----------------+---------------------------------+-------------------------+
```

---

## 3. Local In-Engine vs Cloud Restoration Parity Analysis

| Dimension | Local In-Engine Restore (Verified) | Cloud Staging Restore Drill (Required) |
|---|---|---|
| **Target Engine** | `@electric-sql/pglite` v0.5.11 (In-process PostgreSQL 16) | Supabase Managed Cloud PostgreSQL 16 (AWS Mumbai `ap-south-1`) |
| **Execution Tool** | Node.js Test Runner (`new PGlite()`) | `pg_restore` against dedicated ephemeral cloud instance |
| **Measured Duration** | **`3,097 ms` (Local Schema Replay)** | **UNMEASURED (Requires Cloud Restore Drill)** |
| **Observed Data Loss**| **`0.0%` (Local)** | **UNMEASURED (Requires Cloud Restore Drill)** |
| **Governance Verdict**| **VERIFIED LOCALLY** | **NOT VERIFIED ON HOSTED CLOUD** |

---

## 4. Controlled Cloud Restoration Drill Runbook (To Execute on Staging)

The cloud restore drill must execute strictly within an **isolated ephemeral sandbox**, never overwriting the candidate staging project:

```mermaid
sequenceDiagram
    autonumber
    actor SRE as Database Reliability Eng
    participant Staging as Staging DB (ubkrrwqfidedlvdgmwxj)
    participant S3 as Backup Vault
    participant Sandbox as Isolated Ephemeral Sandbox DB

    Note over SRE, Sandbox: STEP 1: CAPTURE ON-DEMAND LOGICAL SNAPSHOT
    SRE->>Staging: Execute pg_dump -Fc -d "$STAGING_DATABASE_DIRECT_URL"
    Staging-->>S3: Generate baif_staging_recovery_point.dump
    SRE->>S3: Validate SHA-256 Checksum

    Note over SRE, Sandbox: STEP 2: MEASURE CLOUD RESTORATION DURATION (RTO)
    SRE->>Sandbox: Provision Ephemeral PostgreSQL 16 Instance
    SRE->>Sandbox: Execute pg_restore --clean --if-exists -d "$SANDBOX_URL"
    Sandbox-->>SRE: Restore Completed (Record Elapsed Time T1 - T0)

    Note over SRE, Sandbox: STEP 3: EXECUTE PARITY & ROW COUNT VERIFICATION
    SRE->>Sandbox: Execute Verification SQL (33 Tables, 100% RLS Coverage)
    Sandbox-->>SRE: Schema & Security Parity Confirmed (0 Errors)

    Note over SRE, Sandbox: STEP 4: TEARDOWN & RECOVERY SIGN-OFF
    SRE->>Sandbox: Terminate & Destroy Ephemeral Sandbox
    SRE->>SRE: Record Measured Cloud RTO/RPO in Operational Logbook
```

### Measured Recovery Metric Standards:
* **Measured RTO (Recovery Time Objective):** Actual measured duration between restore command invocation and completion (Engineering standard: `< 4 Hours`).
* **Measured RPO (Recovery Point Objective):** Actual measured delta between backup snapshot timestamp and failure injection point (Engineering standard: `< 1 Hour`).
* **Governance Mandate:** The Project Director and IT Lead must formally endorse the measured metrics before closing the DR gate.

