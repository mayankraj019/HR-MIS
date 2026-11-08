# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Production Deployment Architecture & Release Procedures

**Document Reference:** `docs/production-deployment.md`  
**Author / Engineering Roles:** Production Release Engineer, DevOps Engineer, Application Security Engineer  
**Date:** November 9, 2026  
**Governing Phase:** Phase 17 — Production Deployment Preparation, Operations & Release Governance  
**Target Environments:** Local Engineering, Hosted Staging (`db.staging.baif.org`), Hosted Production (`db.hrmis.baif.org`)  
**Repository Baseline:** Branch `main`, Commit `b8c7577` (25 sequential forward-only migrations)

---

## 1. Executive Summary & Production Scope

This document specifies the operational architecture, environment topologies, configuration variables, migration workflows, and release gate procedures for deploying the **BAIF Swayamshree Project 2.0 (SSP 2.0) HR Management Information System (HR MIS)**.

The HR MIS serves BAIF Development Research Foundation's field coordinators, regional leadership, and executive managers operating across tribal districts in Gujarat (including Dahod, Panchmahal, Chhota Udepur, and surrounding clusters). The system manages highly sensitive personal, payroll, demographic, geographic, and performance data.

> [!CAUTION]
> **PRODUCTION DEPLOYMENT FREEZE IN EFFECT**  
> This specification documents production readiness and controlled execution runbooks. It does **not** grant authorization to apply migrations or deploy code to production infrastructure. Live production deployment and ingestion of real employee records remain **STRICTLY BLOCKED** until all Phase 17 gating conditions and executive sign-offs are completed.

---

## 2. Environment Separation Matrix

The application lifecycle mandates three strictly isolated environments. Data, credentials, storage buckets, and API keys must never be shared across tiers.

```
+--------------------------------------------------------------------------------------------------+
|                                  ENVIRONMENT TOPOLOGY ARCHITECTURE                                |
+-----------------------+----------------------------------+---------------------------------------+
|  LOCAL ENGINEERING    |        HOSTED STAGING            |          HOSTED PRODUCTION            |
|  - Developer Laptops  |  - Vercel Preview (branch staging)| - Vercel Production (branch main)     |
|  - Local PGlite / CLI |  - Supabase Project: ssp2-staging|  - Supabase Project: ssp2-production  |
|  - Mock Storage / RAM |  - Dedicated Private Buckets     |  - Dedicated Private Buckets          |
|  - Synthetic Test Data|  - Scrubbed / Synthetic Fixtures |  - Live Real Employee PII             |
|  - Notifications: OFF |  - Notifications: MOCK / SINK    |  - Notifications: TRAI DLT Compliant  |
+-----------------------+----------------------------------+---------------------------------------+
```

| Dimension | Local Development | Hosted Staging | Hosted Production |
|---|---|---|---|
| **Purpose** | Feature development, unit/integration testing, security regression. | Full integration verification, stakeholder user acceptance testing (UAT), field device dry-runs. | Live HR operations, real-time attendance, leave ledgering, payroll exports. |
| **Hosting Platform** | Local Node.js v20/v22 workstation (`localhost:3000`). | Vercel Preview Deployment (isolated staging domain: `https://staging-hrmis.baif.org`). | Vercel Enterprise Production (`https://hrmis.baif.org`). |
| **Database Instance** | In-engine PostgreSQL 16 via `@electric-sql/pglite` v0.5.11 or local Supabase Docker. | Dedicated Supabase Cloud Project (`aws-0-ap-south-1.pooler.supabase.com` - Mumbai). | Dedicated High-Availability Supabase Cloud Project (Multi-AZ, Mumbai `ap-south-1`). |
| **Database Tier** | Ephemeral in-memory or local disk. | Small/Medium Pro Instance with automated daily backups. | Production Enterprise Instance with Compute Auto-scaling, Read Replica, and Point-in-Time Recovery (PITR). |
| **Storage Buckets** | Local filesystem or mock storage client. | Private buckets: `staging-hr-documents`, `staging-attendance-photos`, `staging-training-certs`. | Private encrypted buckets: `hr_documents`, `attendance_photos`, `training_certificates`. |
| **Notification Engine** | Runtime disabled (`ENABLE_EMAIL_NOTIFICATIONS=false`). | Sandboxed provider sink (e.g. Mailtrap / mock SMS gateway); zero external dispatch. | Regulated SMS gateway (DLT-registered header `BAIFHR`) & enterprise SMTP. |
| **Auth Callback URLs** | `http://localhost:3000/auth/callback` | `https://staging-hrmis.baif.org/auth/callback` | `https://hrmis.baif.org/auth/callback` |
| **Access Restriction** | Engineering team only. | Restricted to BAIF QA, Regional HR pilots, and Security Auditors via IP/VPN whitelist. | Public internet access via Web / Mobile Apps; zero-trust Supabase RLS authentication. |
| **Data Ingestion** | Synthetic seed fixtures (`tests/*.mjs`). | Anonymized / synthetic test fixtures only. **No live PII.** | Real employee records, national identifiers, salary structures. |

---

## 3. Dual-Target Deployment Architecture

The repository employs a single unified TypeScript / React 18 codebase compiled into two distinct runtime targets via Next.js 14 and Capacitor 6:

```mermaid
flowchart TD
    subgraph Codebase ["Unified Source Code (src/)"]
        Pages["App Router Pages (src/app/*)"]
        Services["Service Layer (src/lib/services/*)"]
        Components["UI Components (src/components/*)"]
    end

    subgraph Targets ["Build Targets"]
        WebTarget["Web Build (npm run build:web)"]
        MobileTarget["Mobile Export (npm run build:mobile)"]
    end

    subgraph Runtimes ["Runtime Deployments"]
        VercelEdge["Vercel Edge & Node.js SSR (hrmis.baif.org)"]
        AndroidCap["Android App (org.baif.hrmis - APK/AAB)"]
        IOSCap["iOS App (org.baif.hrmis - IPA)"]
    end

    subgraph Backend ["Supabase Managed Cloud (ap-south-1)"]
        PostgREST["PostgREST API (Port 443)"]
        Supavisor["Supavisor Connection Pooler (Port 6543)"]
        AuthService["GoTrue Auth Engine"]
        StorageEngine["Encrypted Object Storage (Private)"]
        PGSQL["PostgreSQL 16 Engine (25 Migrations + RLS)"]
    end

    Codebase --> WebTarget
    Codebase --> MobileTarget

    WebTarget -->|SSR & Dynamic Routes| VercelEdge
    MobileTarget -->|Static HTML/JS Assets (out/)| AndroidCap
    MobileTarget -->|Static HTML/JS Assets (out/)| IOSCap

    VercelEdge -->|Public Anon Key + JWT Cookie| PostgREST
    VercelEdge -->|Server-Side Service Role Key (API only)| PostgREST
    AndroidCap -->|Public Anon Key + Bearer JWT| PostgREST
    IOSCap -->|Public Anon Key + Bearer JWT| PostgREST

    PostgREST --> PGSQL
    Supavisor --> PGSQL
    AuthService --> PGSQL
    StorageEngine --> PGSQL
```

### 3.1 Web Runtime (Server-Side Rendering on Vercel)
* **Configuration:** `next.config.mjs` operates with default dynamic SSR mode (`output: undefined`).
* **Authentication:** Next.js Server Components and Server Actions utilize `@supabase/ssr` to read encrypted session JWTs from HTTP-only, `Secure`, `SameSite=Lax` cookies.
* **Security Boundaries:** Server-side API route handlers can execute privileged administrative operations (e.g., initial system bootstrapping or webhook processing) using the trusted `SUPABASE_SERVICE_ROLE_KEY` stored exclusively in Vercel project secrets.
* **CORS & Origin:** Restricted to `https://hrmis.baif.org`.

### 3.2 Mobile Runtime (Static Single-Page Application on Capacitor)
* **Configuration:** `next.config.mjs` dynamically sets `output: 'export'` when `NEXT_PUBLIC_APP_TARGET=mobile`. Images are unoptimized (`images: { unoptimized: true }`).
* **Packaging:** All 29 routes are pre-rendered into static HTML, JavaScript, and CSS within the `out/` directory.
* **Asset Synchronization:** Capacitor bridges the static assets into native project shells via `npx cap sync android` and `npx cap sync ios`.
* **Runtime Behavior:** The mobile application runs locally inside the native WebView (`androidScheme: "https"`, `iosScheme: "https"`). It communicates directly with the Supabase PostgREST backend over HTTPS using bearer tokens stored in encrypted native storage via `@capacitor/preferences`.
* **Strict Security Constraint:** **Under no circumstances is the `SUPABASE_SERVICE_ROLE_KEY` or direct database connection string bundled into mobile static assets.** Mobile builds only package the public anonymous key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`), relying exclusively on PostgreSQL Row Level Security (RLS) to enforce data boundaries.

---

## 4. Environment Variable Inventory & Classification

All configuration variables are categorized according to runtime visibility, hosting tier, and data classification.

### 4.1 Master Variable Inventory

| Variable Name | Scope | Lifecycle Phase | Required Environments | Purpose & Contract | Sensitivity |
|---|---|---|---|---|---|
| `NEXT_PUBLIC_APP_ENV` | Client & Server | Runtime & Build | Dev, Staging, Prod | Defines active environment tier: `'development' \| 'staging' \| 'production'`. Toggles mock sinks and UI badges. | Public / Config |
| `NEXT_PUBLIC_APP_TARGET` | Client & Server | Build-Time | Dev, Staging, Prod | Controls Next.js compilation mode: `'web'` (SSR) or `'mobile'` (static export to `out/`). | Public / Config |
| `NEXT_PUBLIC_APP_URL` | Client & Server | Runtime & Build | Dev, Staging, Prod | Canonical base URL for auth redirects, email links, and CORS verification (e.g. `https://hrmis.baif.org`). | Public / Config |
| `NEXT_PUBLIC_SUPABASE_URL` | Client & Server | Runtime & Build | Dev, Staging, Prod | Supabase API gateway endpoint (e.g. `https://<project-ref>.supabase.co`). | Public / Config |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client & Server | Runtime & Build | Dev, Staging, Prod | Standard Supabase JWT public key. Used by browser clients and mobile WebView. Enforced by database RLS. | Public / Low |
| `NEXT_PUBLIC_LOG_LEVEL` | Client & Server | Runtime | Dev, Staging, Prod | Client logging threshold: `'debug' \| 'info' \| 'warn' \| 'error'`. Set to `'error'` in production. | Public / Config |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-Only** | Runtime | Staging, Prod | Supabase privileged admin key. Bypasses RLS. **NEVER expose to client, browser, or mobile bundle.** | **RESTRICTED SECRET** |
| `DATABASE_URL` | **Server-Only** | Build / Migration | Staging, Prod | PostgreSQL connection string for Supavisor transaction pooler (port `6543`) or direct migration tool (port `5432`). | **RESTRICTED SECRET** |
| `DATABASE_DIRECT_URL` | **Server-Only** | Migration / DDL | Staging, Prod | Direct unpooled connection string (port `5432`) required for DDL migrations that acquire locks. | **RESTRICTED SECRET** |
| `STORAGE_S3_ENDPOINT` | **Server-Only** | Runtime | Staging, Prod | S3-compatible endpoint for cold backup replication. | Confidential |
| `STORAGE_S3_ACCESS_KEY` | **Server-Only** | Runtime | Staging, Prod | Access key for disaster recovery backup storage vault. | **RESTRICTED SECRET** |
| `STORAGE_S3_SECRET_KEY` | **Server-Only** | Runtime | Staging, Prod | Secret key for disaster recovery backup storage vault. | **RESTRICTED SECRET** |
| `ENABLE_EMAIL_NOTIFICATIONS` | Server-Only | Runtime | Staging, Prod | Feature flag: `'false'` (disabled) or `'true'` (active). Keep `'false'` until DLT registration. | Config |
| `ENABLE_SMS_NOTIFICATIONS` | Server-Only | Runtime | Staging, Prod | Feature flag: `'false'` (disabled) or `'true'` (active). Keep `'false'` until DLT registration. | Config |
| `SMS_GATEWAY_API_KEY` | **Server-Only** | Runtime | Prod | Authentication token for TRAI-registered Indian SMS gateway. | **RESTRICTED SECRET** |
| `SMS_SENDER_ID` | Server-Only | Runtime | Prod | Registered 6-character entity sender header (e.g. `BAIFHR`). | Config |

### 4.2 Sanitized Production Environment Template (`.env.production.template`)

```bash
# ==============================================================================
# BAIF SWAYAMSHREE PROJECT 2.0 (SSP 2.0) HR MIS
# PRODUCTION ENVIRONMENT CONFIGURATION TEMPLATE
# ==============================================================================
# SECURITY NOTICE:
# Store these values securely in Vercel Enterprise Environment Secrets.
# NEVER commit the actual .env.production file to version control.
# Ensure all server-side secrets omit the 'NEXT_PUBLIC_' prefix.
# ==============================================================================

# ------------------------------------------------------------------------------
# 1. APPLICATION ENVIRONMENT & RUNTIME TARGET
# ------------------------------------------------------------------------------
NEXT_PUBLIC_APP_ENV=production
NEXT_PUBLIC_APP_TARGET=web
NEXT_PUBLIC_APP_URL=https://hrmis.baif.org

# ------------------------------------------------------------------------------
# 2. CLIENT-ACCESSIBLE SUPABASE CONFIGURATION (PROTECTED BY RLS)
# ------------------------------------------------------------------------------
NEXT_PUBLIC_SUPABASE_URL=https://ssp2-production.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.prod_anon_jwt_token_placeholder

# ------------------------------------------------------------------------------
# 3. CLIENT RUNTIME TELEMETRY & LOGGING
# ------------------------------------------------------------------------------
NEXT_PUBLIC_LOG_LEVEL=error

# ------------------------------------------------------------------------------
# 4. SERVER-ONLY SECRETS (STRICTLY CONFINED TO VERCEL BACKEND RUNTIME)
# ------------------------------------------------------------------------------
# Supabase Service Role Key (Used for trusted admin operations and seed integrity)
SUPABASE_SERVICE_ROLE_KEY=prod_service_role_secret_key_placeholder

# Database Transaction Pooler URL (Supavisor Port 6543 - for high-throughput app queries)
DATABASE_URL=postgresql://postgres.ssp2-production:StrongSecureDBPassword_2026@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=require

# Database Direct Session URL (Direct Port 5432 - for migration lock acquisition)
DATABASE_DIRECT_URL=postgresql://postgres.ssp2-production:StrongSecureDBPassword_2026@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=require

# ------------------------------------------------------------------------------
# 5. EXTERNAL NOTIFICATIONS & REGULATORY COMPLIANCE (TRAI DLT)
# ------------------------------------------------------------------------------
ENABLE_EMAIL_NOTIFICATIONS=false
ENABLE_SMS_NOTIFICATIONS=false
SMS_GATEWAY_API_KEY=trai_dlt_registered_sms_key_placeholder
SMS_SENDER_ID=BAIFHR
```

---

## 5. Web Deployment Readiness & Security Headers

### 5.1 Vercel Production Build Specifications
* **Node.js Runtime Version:** Node.js 20.x LTS.
* **Build Command:** `npm run build:web` (`next build`).
* **Output Directory:** `.next`.
* **Server Framework:** Next.js App Router (14.2.15).
* **Package Manager:** npm (utilizing lockfile freeze via `npm ci`).

### 5.2 HTTP Security Headers Configuration
The production reverse proxy / edge edge routing must inject strict security headers on all responses serving HR MIS routes:

```javascript
// Security Headers Contract (next.config.mjs / vercel.json)
const securityHeaders = [
  {
    key: 'X-DNS-Prefetch-Control',
    value: 'on'
  },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload' // 2-year HSTS
  },
  {
    key: 'X-Frame-Options',
    value: 'DENY' // Anti-Clickjacking
  },
  {
    key: 'X-Content-Type-Options',
    value: 'nosniff' // MIME-sniffing defense
  },
  {
    key: 'Referrer-Policy',
    value: 'strict-origin-when-cross-origin'
  },
  {
    key: 'Permissions-Policy',
    value: 'camera=(self), geolocation=(self), microphone=()'
  },
  {
    key: 'Content-Security-Policy',
    value: `
      default-src 'self';
      script-src 'self' 'unsafe-inline' 'unsafe-eval';
      style-src 'self' 'unsafe-inline';
      img-src 'self' data: blob: https://*.supabase.co;
      font-src 'self' data:;
      connect-src 'self' https://*.supabase.co wss://*.supabase.co;
      frame-ancestors 'none';
      base-uri 'self';
      form-action 'self';
    `.replace(/\s{2,}/g, ' ').trim()
  },
  {
    key: 'Cache-Control',
    value: 'no-store, no-cache, must-revalidate, proxy-revalidate' // Prevents browser/proxy caching of employee PII
  }
];
```

---

## 6. Database Migration Release Procedure

The database schema is defined across **25 sequential, forward-only migrations** in `supabase/migrations/`. 

### 6.1 Sequential Migration Inventory

```
Migration Order | Migration Filename                                                  | Core Functional Focus
----------------+---------------------------------------------------------------------+------------------------------------------------------
Migration 01    | 20261023000001_initial_schema.sql                                   | Core tables, auth extensions, RLS foundations
Migration 02    | 20261024000001_phase1a_security_and_schema_remediation.sql          | RLS remediation, security definer audit fixes
Migration 03    | 20261024000002_phase1a_security_hardening_and_scoping_fix.sql       | Geographic scoping, helper functions
Migration 04    | 20261024000003_phase1c_offline_sync_and_idempotency.sql             | Idempotency keys, offline mutations queue
Migration 05    | 20261024000004_account_provisioning_and_requests.sql                | Login requests, account approval workflow
Migration 06    | 20261024000005_nullable_user_id_for_pre_provisioning.sql            | Pre-provisioning unlinked employee profiles
Migration 07    | 20261024000006_data_foundation_integrity_and_audit_hardening.sql   | Check constraints, immutable audit triggers
Migration 08    | 20261024000007_phase4_data_foundation_remediation.sql               | Reference integrity, phone/email validators
Migration 09    | 20261026000001_phase5_employee_master_fields_and_scoping.sql       | Master HR attributes, Aadhaar/PAN hashing
Migration 10    | 20261027000001_phase6_attendance_and_geofencing.sql                 | Attendance logging, GPS distance formulas
Migration 11    | 20261027000002_phase7_work_planning_and_task_management.sql         | Monthly task assignments, milestones
Migration 12    | 20261027000003_phase7_remediation_and_security_hardening.sql       | Task scoping invariants, status triggers
Migration 13    | 20261105000001_phase8_field_visits_and_tour_management.sql         | Village tours, advance claims, expense logs
Migration 14    | 20261106000001_phase8_1_remediation_and_security_hardening.sql     | Tour expense validation, state machine locks
Migration 15    | 20261106000002_leave_management.sql                                 | Leave ledger, accruals, application workflow
Migration 16    | 20261107000001_phase10_training_and_performance_management.sql     | Training nominations, KRA appraisals
Migration 17    | 20261107000002_phase10_1_security_hardening.sql                     | Appraisal score boundaries, reviewer scoping
Migration 18    | 20261108000001_phase11_programme_and_beneficiary_linkage.sql        | SHG linkage, Wadi/livestock beneficiary mapping
Migration 19    | 20261108000002_phase12_meetings_and_action_tracking.sql             | Minute tracking, action item assignments
Migration 20    | 20261108000003_phase12_1_security_hardening.sql                     | Meeting quorum validation, scoping enforcement
Migration 21    | 20261109000001_phase13_hr_documents_lifecycle_and_exit.sql          | Storage buckets, exit interviews, clearances
Migration 22    | 20261109000002_phase14_compliance_and_notifications.sql             | Statutory compliance catalog, event rules
Migration 23    | 20261109000003_phase14_1_security_hardening.sql                     | Notification batch queues, scope remediation
Migration 24    | 20261109000004_phase15_reports_and_analytics.sql                    | Materialized reporting views, analytic grants
Migration 25    | 20261109000005_phase16_integrated_qa_and_security_hardening.sql     | Leave aggregation RPC, punch deduplication
```

### 6.2 Pre-Migration Verification & Drift Detection
Before executing migrations against Hosted Staging or Production:
1. **Schema Checksum Verification:** Compute SHA-256 hashes of all 25 local migration files and confirm they match repository HEAD commit `b8c7577`.
2. **Drift Detection Query:** Inspect Supabase internal migration history table:
   ```sql
   SELECT version, inserted_at FROM supabase_migrations.schema_migrations ORDER BY version ASC;
   ```
   Confirm that no out-of-band manual schema alterations have occurred on the target database.
3. **Pre-Migration Snapshot:** Execute an on-demand database snapshot and full logical dump (`pg_dump -Fc`) prior to touching the schema.

### 6.3 Execution Toolchain & Lock Analysis
* **Connection Routing:** Migrations must connect via `DATABASE_DIRECT_URL` (direct port `5432`), bypassing PgBouncer/Supavisor connection pooling. PgBouncer transaction pooling prevents session-level lock acquisition required for DDL statements.
* **Transactional Enclosure:** Each migration file must execute within an explicit `BEGIN; ... COMMIT;` transaction block.
* **Lock Duration Analysis:**
  - Migrations 1–24 contain table creation, function definitions, and RLS policy attachments which acquire lightweight metadata locks.
  - Migration 25 alters functions (`fn_get_leave_ledger_summary`) and updates view definitions (`v_monthly_attendance_summary`). These operations execute in under 150ms and do not lock transactional rows.
* **Supabase CLI Execution Command:**
  ```bash
  # Execute dry-run comparison
  supabase db diff --use-migra --db-url "$DATABASE_DIRECT_URL"

  # Push migrations sequentially
  supabase db push --db-url "$DATABASE_DIRECT_URL"
  ```

### 6.4 Rollback Policy: Forward-Only Remediation
> [!IMPORTANT]
> **STRICT FORWARD-ONLY RECOVERY POLICY**  
> In accordance with production database integrity standards:
> 1. Automated "down" migrations are strictly prohibited. Down-migrations risk irrecoverable data loss and cascade deletion of related audit records.
> 2. If a migration fails midway during release:
>    - The explicit `BEGIN...COMMIT` block rolls back the immediate migration atomically.
>    - If a post-migration defect is discovered in staging or production, the issue must be resolved by authoring a **forward-only fix migration** (e.g., Migration 26).
>    - If total schema corruption occurs during initial production provisioning (prior to live data ingestion), the database is restored from the pre-migration snapshot taken in Step 6.2.

---

## 7. Controlled 12-Step Production Deployment Procedure

This runbook defines the exact sequence required to execute a production release.

```mermaid
sequenceDiagram
    autonumber
    actor Lead as Release Director
    participant Eng as DevOps Engineer
    participant Git as GitHub CI/CD
    participant Supa as Supabase Cloud
    participant Vercel as Vercel Edge
    participant Sentry as Monitoring Tier

    Note over Lead, Sentry: PHASE 1: PRE-DEPLOYMENT PREPARATION
    Lead->>Eng: Issue Deployment Authorization (Maintenance Window)
    Eng->>Git: Tag Release Commit (e.g. v1.0.0-prod)
    Eng->>Supa: Perform Pre-Migration Full Snapshot (pg_dump -Fc)
    Eng->>Vercel: Enable Maintenance Mode Banner (Read-Only Mode)

    Note over Lead, Sentry: PHASE 2: DATABASE MIGRATION EXECUTION
    Eng->>Supa: Connect Direct Port 5432 & Execute Migrations 1-25
    Supa-->>Eng: Confirm Schema Migrations Applied (0 Errors)
    Eng->>Supa: Verify Storage Buckets & RLS Policy Enforcement

    Note over Lead, Sentry: PHASE 3: APPLICATION PROMOTION & DEPLOYMENT
    Eng->>Vercel: Promote Staged Build to Production Domain (hrmis.baif.org)
    Vercel-->>Eng: Edge Propagation Confirmed (200 OK)
    Eng->>Vercel: Configure Production Environment Variables & Secrets

    Note over Lead, Sentry: PHASE 4: POST-DEPLOYMENT VERIFICATION & GO-LIVE
    Eng->>Vercel: Execute Production Smoke Test Suite (Admin, Manager, Field)
    Eng->>Sentry: Activate Production Error & Anomaly Monitoring
    Eng->>Vercel: Deactivate Maintenance Mode Banner (Full User Traffic)
    Lead->>Eng: Formally Record Deployment Complete in Operations Log
```

### Step 1: Formal Release Authorization & Scheduling
* **Action:** Obtain written approval from the BAIF Project Director and IT Operations Lead.
* **Window:** Schedule during off-peak field hours (e.g., Saturday 22:00 IST – Sunday 02:00 IST) to minimize impact on field coordinators.

### Step 2: Codebase Freeze & Git Release Tagging
* **Action:** Freeze branch `main`. Verify working tree is clean. Create an annotated, signed Git release tag:
  ```bash
  git tag -a v1.0.0-production -m "BAIF SSP 2.0 HR MIS Production Release v1.0.0"
  git push origin v1.0.0-production
  ```

### Step 3: Complete Pre-Deployment Staging Sign-Off
* **Action:** Validate that all 341 local automated tests pass and staging user acceptance testing sign-off is logged in `docs/production-readiness-checklist.md`.

### Step 4: Execute Pre-Migration Database Snapshot
* **Action:** Capture an on-demand physical snapshot in the Supabase management console. Concurrently extract a standalone logical schema and data backup:
  ```bash
  pg_dump -Fc --no-owner --no-privileges -d "$DATABASE_DIRECT_URL" -f "baif_hrmis_pre_prod_backup_$(date +%Y%m%d_%H%M%S).dump"
  ```

### Step 5: Activate Maintenance Mode
* **Action:** Toggle `NEXT_PUBLIC_MAINTENANCE_MODE=true` in Vercel. Visitors to `hrmis.baif.org` are routed to an informative maintenance screen indicating scheduled maintenance.

### Step 6: Apply Database Migrations (Direct Port 5432)
* **Action:** Execute the 25 forward-only migrations against the production database:
  ```bash
  supabase db push --db-url "$DATABASE_DIRECT_URL"
  ```
  Validate that all 25 versions appear in `supabase_migrations.schema_migrations`.

### Step 7: Verify Storage Buckets & Security Policies
* **Action:** Confirm that private storage buckets exist:
  - `hr_documents` (Private, 10MB limit, PDF/DOCX/PNG/JPEG)
  - `attendance_photos` (Private, 5MB limit, JPEG/PNG)
  - `training_certificates` (Private, 10MB limit, PDF/PNG/JPEG)
  Verify that storage RLS policies prevent public read access and mandate signed URLs.

### Step 8: Promote Web Application Build on Vercel
* **Action:** Deploy the tagged commit to Vercel Production using immutable deployment tokens:
  ```bash
  vercel --prod --token="$VERCEL_DEPLOY_TOKEN"
  ```
  Confirm custom domain DNS SSL resolution for `hrmis.baif.org`.

### Step 9: Post-Deployment Smoke Test Execution
* **Action:** Execute the synthetic production smoke test suite against live endpoints:
  1. Login with a dedicated staging-whitelisted test account.
  2. Verify navigation across Dashboard, Employees, Attendance, Tasks, Leave, Reports.
  3. Verify RLS isolation: Confirm District Manager account cannot query records outside assigned district.
  4. Test private document signed URL generation.
  5. Validate CSV/PDF export generation and confirm corresponding entry in `system_activity_logs`.

### Step 10: Activate Real-Time Telemetry & Error Alerting
* **Action:** Verify that error tracking (Sentry / Vercel Runtime Logs) and Supabase database metrics are actively streaming alerts to the designated on-call engineer.

### Step 11: Deactivate Maintenance Mode
* **Action:** Set `NEXT_PUBLIC_MAINTENANCE_MODE=false` in Vercel. Allow field coordinator traffic onto the platform.

### Step 12: Archive Deployment Log & Close Window
* **Action:** Record deployment completion timestamp, final commit SHA, migration checksums, and sign-offs in the operational logbook.

---

## 8. Abort Conditions & Emergency Rollback Procedures

### 8.1 Abort Triggers
The deployment must be aborted immediately if any of the following occur:
1. Migration execution failure or uncaught SQL exception during Step 6.
2. Failure of Supabase storage buckets to enforce private RLS policies.
3. Post-deployment smoke test failures indicating cross-district data leakage or authentication failure.
4. Total latency degradation where database query execution exceeds 2,000ms.

### 8.2 Tiered Rollback Execution Runbook

#### Web Tier Rollback (Instant)
If the web deployment is defective but the database schema remains intact:
1. Open the Vercel Dashboard -> Deployments.
2. Select the previous stable deployment and click **Instant Rollback**.
3. Traffic routes to the prior build within 5 seconds without DNS propagation delay.

#### Database Tier Rollback (Severe Failure)
If a migration fails or introduces severe data corruption prior to live user onboarding:
1. Immediately enable Maintenance Mode.
2. Terminate all active database connections:
   ```sql
   SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'postgres' AND pid <> pg_backend_pid();
   ```
3. Restore the pre-migration logical backup captured in Step 4:
   ```bash
   pg_restore --clean --if-exists --no-owner --no-privileges -d "$DATABASE_DIRECT_URL" "baif_hrmis_pre_prod_backup_<timestamp>.dump"
   ```
4. Re-verify database integrity and reopen maintenance window investigation.

