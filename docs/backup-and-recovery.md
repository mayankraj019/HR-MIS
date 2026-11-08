# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Backup Architecture, Disaster Recovery & Business Continuity Plan

**Document Reference:** `docs/backup-and-recovery.md`  
**Author / Engineering Roles:** Database Reliability Engineer, DevOps Engineer, Privacy Reviewer  
**Date:** November 9, 2026  
**Governing Phase:** Phase 17 — Production Deployment Preparation, Operations & Release Governance  
**Target Environments:** Hosted Staging (`ssp2-staging`), Hosted Production (`ssp2-production`)  
**Repository Baseline:** Branch `main`, Commit `b8c7577` (25 Migrations, 11,069 lines SQL baseline)

---

## 1. Executive Summary & Continuity Principles

The **BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS** stores mission-critical records for rural development programs across Gujarat tribal belts, including employee attendance, field tour claims, performance appraisals, statutory compliance, and document repositories.

To safeguard organizational data assets against hardware failure, cloud provider outage, ransomware attack, accidental deletion, or administrative error, this document establishes the **Disaster Recovery (DR) and Backup Architecture**.

> [!WARNING]
> **GOVERNANCE & TESTING STATUS DISCLAIMER**  
> 1. Target Recovery Point Objectives (RPO), Recovery Time Objectives (RTO), and statutory retention schedules detailed herein represent engineering recommendations and **require formal BAIF administrative sign-off** from the Project Director and Executive Board.  
> 2. **Hosted Disaster Recovery restore testing has NOT yet been performed on cloud staging** in Phase 17. A full end-to-end sandbox restore test is a mandatory prerequisite prior to live production cutover.

---

## 2. Recovery Objectives & Service Level Indicators

```
+----------------------------------------------------------------------------------------------------+
|                                RECOVERY OBJECTIVES TARGET MATRIX                                   |
+--------------------------+-----------------------+-------------------------------------------------+
| Objective Metric         | Engineering Target    | Governance Status                               |
+--------------------------+-----------------------+-------------------------------------------------+
| Recovery Point Objective | Maximum 1 Hour        | Subject to Formal BAIF Executive Approval       |
| (RPO - Maximum Data Loss)| (via PITR & WAL)      |                                                 |
+--------------------------+-----------------------+-------------------------------------------------+
| Recovery Time Objective  | Maximum 4 Hours       | Subject to Formal BAIF Executive Approval       |
| (RTO - Maximum Downtime) | (Full DR Standby)     |                                                 |
+--------------------------+-----------------------+-------------------------------------------------+
| Statutory Retention      | 8 Years (Payroll/Tax) | Mandated by Indian Companies Act & Income Tax   |
| Period                   | 30 Days (Operational) | Operational snapshot cycle                      |
+--------------------------+-----------------------+-------------------------------------------------+
```

* **Recovery Point Objective (RPO):** The maximum tolerable period of data loss preceding a disaster event. Targeted at `< 1 hour` during standard operating days and `< 15 minutes` during peak payroll processing cycles via continuous PostgreSQL Write-Ahead Logging (WAL) archiving.
* **Recovery Time Objective (RTO):** The maximum allowable duration between declaration of disaster and complete restoration of core business services. Targeted at `< 4 hours` to provision a clean database replica, replay WAL logs, and redirect Vercel production edge traffic.

---

## 3. Comprehensive Backup Architecture

The backup architecture encompasses three distinct tiers: Relational Database, Private Object Storage, and Configuration/Secrets.

```mermaid
flowchart TD
    subgraph Primary ["Primary Production Tier (Mumbai ap-south-1)"]
        LiveDB[("PostgreSQL 16 Production DB")]
        WAL["Continuous WAL Archiving"]
        LiveStorage["Supabase Storage Buckets"]
        VercelEnv["Vercel Secrets Vault"]
    end

    subgraph BackupTier ["Automated Backup Pipeline"]
        PITR["Supabase Cloud PITR (7-30 Days)"]
        DailyDump["Daily Logical Dump (pg_dump -Fc)"]
        StorageSync["Nightly Rclone / S3 Bucket Mirror"]
        ConfigExport["Encrypted Vault Backup (AES-256)"]
    end

    subgraph DRVault ["Off-Site Cold Disaster Recovery Vault (Secondary Region)"]
        ColdDB[("Encrypted Cold S3 / GCS Vault")]
        ColdDocs[("Cold Storage Mirror (hr_documents, photos)")]
        ColdKeys[("GPG-Encrypted Credentials Vault")]
    end

    LiveDB -->|Continuous Stream| WAL
    WAL --> PITR
    LiveDB -->|Daily 02:00 IST Cron| DailyDump
    DailyDump -->|Encrypted Transit| ColdDB

    LiveStorage -->|Nightly Delta Sync| StorageSync
    StorageSync --> ColdDocs

    VercelEnv -->|Versioned Export| ConfigExport
    ConfigExport --> ColdKeys
```

### 3.1 Tier 1: Relational Database Backups
1. **Continuous Write-Ahead Log (WAL) Archiving & PITR:**
   - Production database continuously streams WAL segments to dedicated, encrypted cloud backup vaults managed by Supabase.
   - Enables Point-in-Time Recovery to any specific second within the retention window (minimum 7 days, recommended 30 days).
2. **Automated Daily Physical Backups:**
   - Automated full database filesystem snapshots captured daily at 02:00 AM IST (off-peak).
3. **Automated Daily Logical Backups (`pg_dump`):**
   - Scheduled cron job executes a complete logical export of schema and data using PostgreSQL custom format (`-Fc`):
     ```bash
     pg_dump -Fc --no-owner --no-privileges -d "$DATABASE_DIRECT_URL" -f "baif_hrmis_daily_$(date +%Y%m%d).dump"
     ```
   - Exports are compressed, verified, and pushed to an off-site S3-compatible cold bucket located in a geographically separate cloud region (e.g. AWS Hyderabad `ap-south-2` or Google Cloud Delhi).

### 3.2 Tier 2: Storage Object Backups
The database only contains file metadata (paths, MIME types, and sizes). The actual binary payload resides in Supabase Storage.
* **Target Buckets:**
  - `hr_documents`: Official contracts, employee identity scans, transfer orders, medical certificates.
  - `attendance_photos`: Daily selfie verification snapshots captured at field punch-in.
  - `training_certificates`: Verified participant completion certificates.
* **Replication Strategy:**
  - Nightly differential mirror executed via `rclone` or AWS CLI sync from Supabase Storage S3 API to an isolated, immutable (WORM - Write Once Read Many) cold storage bucket.
  - Bucket versioning enabled to protect against ransomware or malicious deletion.

### 3.3 Tier 3: Configuration, Code & Secrets Backups
* **Application Code:** Geographically distributed across GitHub enterprise repositories with branch protection on `main`.
* **Database Migrations:** 25 committed forward-only migrations committed in `supabase/migrations/` and consolidated in `supabase/live_database_setup.sql`.
* **Secrets & Environment Variables:**
  - Exported and encrypted using GPG with BAIF Security Committee public keys.
  - Stored in BAIF's offline physical security safe.

---

## 4. Encryption, Integrity Verification & Retention Governance

### 4.1 Cryptographic Controls
* **Data in Transit:** All database connections, API calls, and backup file transfers mandate **TLS 1.3** (minimum TLS 1.2) with strict certificate validation.
* **Data at Rest:** All automated backups, WAL archives, and cold storage buckets are encrypted using **AES-256** with customer-managed keys (CMK) or provider-managed KMS keys.
* **Integrity Validation:** Every completed backup archive generates an accompanying SHA-256 checksum file:
  ```bash
  sha256sum "baif_hrmis_daily_$(date +%Y%m%d).dump" > "baif_hrmis_daily_$(date +%Y%m%d).dump.sha256"
  ```
  The restore engine verifies the checksum prior to initiating decompression or ingestion.

### 4.2 Retention Schedules (Regulatory & Operational)

```
+----------------------------------------------------------------------------------------------------+
|                                    BACKUP RETENTION SCHEDULE                                       |
+----------------------+--------------------+-------------------+------------------------------------+
| Backup Type          | Frequency          | Retention Window  | Regulatory / Operational Basis     |
+----------------------+--------------------+-------------------+------------------------------------+
| PITR WAL Stream      | Continuous         | 30 Days           | Operational accident recovery      |
| Daily Logical Dump   | Every 24 Hours     | 90 Days           | Quarterly operational rollback     |
| Monthly Snapshot     | 1st of every month | 12 Months         | Annual HR & audit reconciliation   |
| Annual Financial Dump| End of Fiscal Year | 8 Years (Statutory| Indian Companies Act 2013 (Sec 128)|
|                      | (March 31)         | Requirement)      | & Income Tax Act 1961              |
+----------------------+--------------------+-------------------+------------------------------------+
```

---

## 5. Step-by-Step Disaster Recovery Procedures

### Scenario 1: Point-in-Time Recovery (Accidental Table Corruption / Malicious Modification)
* **Trigger:** An administrator accidentally drops a table or a script corrupts attendance records at `2026-11-15 14:22:10 IST`.
* **Execution Steps:**
  1. Notify users and enable Maintenance Mode in Vercel (`NEXT_PUBLIC_MAINTENANCE_MODE=true`).
  2. Open Supabase Console -> Project Settings -> Database -> Backups.
  3. Select **Point-in-Time Recovery (PITR)**.
  4. Specify target timestamp immediately prior to corruption event (`2026-11-15 14:21:00 IST`).
  5. Supabase provisions a cloned database instance restored to the exact second.
  6. Verify data integrity on the restored instance.
  7. Update Vercel `DATABASE_URL` and `DATABASE_DIRECT_URL` secrets to point to the restored instance.
  8. Disable Maintenance Mode.

### Scenario 2: Full Catastrophic Disaster Recovery (Complete Cloud Project Destruction)
* **Trigger:** Unrecoverable outage or termination of the primary Supabase project.
* **Execution Steps:**
  1. Declare Level-1 Disaster; convene Emergency Response Team.
  2. Provision a new Supabase Cloud project in AWS Mumbai (`ap-south-1`) or a dedicated self-hosted PostgreSQL 16 cluster.
  3. Retrieve the latest daily logical backup archive and SHA-256 checksum from the cold S3 vault:
     ```bash
     aws s3 cp s3://baif-hrmis-cold-dr/latest.dump ./latest.dump
     aws s3 cp s3://baif-hrmis-cold-dr/latest.dump.sha256 ./latest.dump.sha256
     sha256sum -c latest.dump.sha256
     ```
  4. Restore database schema, tables, functions, triggers, and data:
     ```bash
     pg_restore --clean --if-exists --no-owner --no-privileges -d "$NEW_DATABASE_URL" latest.dump
     ```
  5. Verify that all 25 migrations are recorded in `supabase_migrations.schema_migrations`.
  6. Recreate private storage buckets (`hr_documents`, `attendance_photos`, `training_certificates`) and mirror binary assets from cold storage:
     ```bash
     rclone sync s3-cold:baif-storage-cold/hr_documents s3-supabase:hr_documents
     rclone sync s3-cold:baif-storage-cold/attendance_photos s3-supabase:attendance_photos
     ```
  7. Update production environment variables in Vercel (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`).
  8. Redeploy Vercel production build.
  9. Execute post-recovery smoke tests; resume user traffic.

### Scenario 3: Granular Single-Table or Single-Record Recovery
* **Trigger:** A single employee record or appraisal cycle was accidentally deleted without cascading damage.
* **Execution Steps:**
  1. Spin up an ephemeral local or cloud database instance.
  2. Restore the latest daily dump into the ephemeral database.
  3. Extract only the missing records using `pg_dump -t`:
     ```bash
     pg_dump -Fc -d "$EPHEMERAL_DB_URL" -t appraisal_cycles --data-only -f appraisal_recovery.dump
     ```
  4. Ingest the extracted rows into production:
     ```bash
     pg_restore --no-owner -d "$PRODUCTION_DATABASE_URL" appraisal_recovery.dump
     ```
  5. Destroy the ephemeral database.

---

## 6. Disaster Recovery Testing & Sandbox Verification Protocol

### 6.1 Testing Cadence & Governance
* **Mandatory Semi-Annual DR Drill:** Disaster recovery procedures must be executed every six months in an isolated non-production sandbox environment.
* **Audit Trail:** Every DR drill must record:
  - Exact restore start time and completion time (measured RTO).
  - Timestamp of restored data vs drill start time (measured RPO).
  - Row count parity checks across core master tables (`employees`, `attendance_records`, `leave_ledger`).
  - Formal sign-off by Database Administrator and Independent QA Lead.

### 6.2 Phase 17 Readiness Declaration
> [!IMPORTANT]
> **READINESS STATUS: TEST UNEXECUTED ON HOSTED CLOUD**  
> While the logical backup format and migration sequences are verified locally in PGlite unit tests (`341/341` passing), **an end-to-end cloud restore drill against hosted Supabase infrastructure has NOT yet been conducted**.  
> Performing a successful test restore on Staging infrastructure is a **mandatory release prerequisite** prior to enabling production employee registration.

