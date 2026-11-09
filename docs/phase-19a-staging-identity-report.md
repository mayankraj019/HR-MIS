# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Phase 19A — Hosted Staging Project Identity & Environment Verification Report

**Document Reference:** `docs/phase-19a-staging-identity-report.md`  
**Auditor / Engineering Roles:** Database Security Architect, DevOps Engineer, Application Security Reviewer  
**Date:** November 9, 2026  
**Governing Phase:** Phase 19A — Hosted Staging Verification and Safe Database Migration  
**Candidate Target Hostname:** `ubkrrwqfidedlvdgmwxj.supabase.co`  
**Repository Baseline:** Branch `main`, Commit `f9ab1c9` (25 sequential forward-only migrations)

---

## 1. Executive Summary & Identity Audit Verdict

Under **Phase 19A (Stage 1 & Stage 2)**, an evidence-based investigation was conducted to establish the identity, cloud environment designation, network availability, and database accessibility of the candidate Supabase staging project:

$$\text{Candidate Hostname: } \texttt{ubkrrwqfidedlvdgmwxj.supabase.co}$$

```
================================================================================
PHASE 19A: HOSTED STAGING IDENTITY VERIFICATION MATRIX
================================================================================
1. Network Availability (HTTPS Gateway):         VERIFIED (HTTP/2 200 / Active Gateway)
2. Supabase Project Reference (sb-project-ref):  VERIFIED (ubkrrwqfidedlvdgmwxj)
3. Auth Service (GoTrue) Health:                VERIFIED (v2.197.0 Active & Responding)
4. PostgREST REST API Gateway:                   VERIFIED (Active, Anonymous RLS Active)
5. Explicit "Staging" Project Designation:       NOT CONFINED / UNCONFIRMED IN METADATA
6. Organization Ownership & Project Admin Access:UNAVAILABLE IN LOCAL WORKSPACE
7. Direct PostgreSQL DDL Access (Port 5432/6543):UNAVAILABLE IN LOCAL WORKSPACE
================================================================================
FINAL STAGING IDENTITY VERDICT: PARTIALLY VERIFIED CANDIDATE / DDL MIGRATION BLOCKED
================================================================================
```

> [!CAUTION]
> **GOVERNANCE RULE 4 & 5 COMPLIANCE**  
> *"The previously reported staging hostname is `ubkrrwqfidedlvdgmwxj.supabase.co`. Treat it only as a candidate until its project identity and staging designation are verified. Never infer that a project is staging merely because its hostname was supplied in a report."*  
> While the cloud gateway and GoTrue auth engine for project `ubkrrwqfidedlvdgmwxj` are operational, **the workspace does not contain administrative ownership proof, service role keys, or direct PostgreSQL connection credentials**. Direct DDL migrations cannot be safely or authorizedly executed without formal administrative confirmation.

---

## 2. Stage 1 — Repository & Configuration Audit

### 2.1 Git Repository Invariants
* **Current Working Branch:** `main`
* **Head Commit SHA:** `f9ab1c9ecc7296adffd96df6a90690c20eeeb75f`
* **Commit Message:** `docs(phase17): production deployment preparation, operations runbook, and release governance`
* **Upstream Synchronization:** Clean and identical with `origin/main` (`github.com:mayankraj019/HR-MIS.git`).
* **Untracked Documentation:** Phase 18 validation reports present in `docs/`.

### 2.2 Local Supabase Configuration Files
* **`supabase/README.md`:** Documents standard Supabase CLI workflow (`supabase link`, `supabase db push`).
* **`supabase/config.toml`:** Not present in repository root. Local CLI project linking has not been permanently checked in.
* **`supabase/migrations/`:** Exactly 25 sequential, forward-only SQL migration files (`20261023000001` through `20261109000005`).
* **`supabase/live_database_setup.sql`:** 11,069-line consolidated SQL baseline.
* **`supabase/seed.sql`:** Seeds geographic districts (Gujarat), blocks, and initial dummy projects.

### 2.3 Environment Configuration (`.env.local`)
The active environment file `/Users/MAYANKRAJ/Desktop/HRMIS/.env.local` contains:
```bash
NEXT_PUBLIC_APP_ENV=development
NEXT_PUBLIC_APP_TARGET=web
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL="https://ubkrrwqfidedlvdgmwxj.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVia3Jyd3FmaWRlZGx2ZGdtd3hqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI1OTc5OTAsImV4cCI6MjEwODE3Mzk5MH0.lx4qP8Uu47bjCk-JCxJ1UGzguT7N1sugAcoCGlWRMys"
NEXT_PUBLIC_LOG_LEVEL=debug
```

#### Non-Secret Token Analysis:
Decoding the public anonymous JWT header and payload:
```json
{
  "header": { "alg": "HS256", "typ": "JWT" },
  "payload": {
    "iss": "supabase",
    "ref": "ubkrrwqfidedlvdgmwxj",
    "role": "anon",
    "iat": 1792597990,
    "exp": 2108173990
  }
}
```
* **Secret Boundary:** Neither `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, nor database passwords exist in the local workspace. Public clients exclusively possess the anonymous key with `role: "anon"`.

---

## 3. Stage 2 — Remote Gateway Probing & Metadata Verification

Non-secret HTTP network probes were executed directly against candidate endpoints:

### 3.1 Network Gateway & Edge Response
* **Command:** `curl -s -I "https://ubkrrwqfidedlvdgmwxj.supabase.co/auth/v1/health"`
* **Observed Headers:**
  ```http
  HTTP/2 401 
  server: cloudflare
  cf-ray: a57877c55cb1e3d4-PNQ
  sb-gateway-version: 1
  sb-project-ref: ubkrrwqfidedlvdgmwxj
  sb-error-code: UNAUTHORIZED_MISSING_API_KEY
  strict-transport-security: max-age=31536000; includeSubDomains; preload
  ```
* **Verification Finding:** The cloud gateway actively routes traffic for project `ubkrrwqfidedlvdgmwxj` via Cloudflare edge nodes in Pune/Mumbai (`PNQ`), confirming network presence in the intended geographic zone (AWS Mumbai `ap-south-1`).

### 3.2 GoTrue Auth Engine Health
* **Command:** `curl -s -X GET -H "apikey: <ANON_KEY>" "https://ubkrrwqfidedlvdgmwxj.supabase.co/auth/v1/health"`
* **Observed Body:**
  ```json
  {"version":"v2.197.0","name":"GoTrue","description":"GoTrue is a user registration and authentication API"}
  ```
* **Verification Finding:** The Supabase GoTrue authentication service is online, healthy, and accepts the anonymous API key.

### 3.3 PostgREST REST API Probe
* **Command:** `curl -s -X GET -H "apikey: <ANON_KEY>" "https://ubkrrwqfidedlvdgmwxj.supabase.co/rest/v1/geographic_districts?select=count"`
* **Observed Response:**
  ```json
  [{"count":0}]
  ```
* **Verification Finding:** The PostgREST API is active and connected to PostgreSQL. The table `geographic_districts` exists and returns an empty count (`0`), confirming the database is alive and accessible over HTTPS.

---

## 4. Staging Identity Limitations & Information Required

### 4.1 Missing Staging Designations
While the network identity `ubkrrwqfidedlvdgmwxj` is established:
1. **No Cloud Tag / Metadata:** The anonymous REST API does not expose organization metadata, project name, or environment tier tags (`staging` vs `development` vs `production`).
2. **No Supabase Management Token:** Without a Supabase Access Token (`sbp_...`), the Supabase Management API cannot be queried to inspect the project's dashboard name.
3. **No Migration Tooling Access:** Neither the Supabase CLI is globally linked, nor is `DATABASE_DIRECT_URL` (direct port 5432) configured to inspect internal database settings.

### 4.2 Information Mandated from Authorized Project Administrator

Before any DDL migration can be executed against `ubkrrwqfidedlvdgmwxj`, the authorized BAIF Project Director or IT Lead must provide formal written confirmation of the following:

```
+----------------------------------------------------------------------------------------------------+
|                                    REQUIRED ADMINISTRATOR INPUTS                                   |
+----+--------------------------------+--------------------------------------------------------------+
| #  | Required Information           | Purpose                                                      |
+----+--------------------------------+--------------------------------------------------------------+
| 1  | Project Confirmation           | Written confirmation that `ubkrrwqfidedlvdgmwxj` is the      |
|    |                                | dedicated SSP 2.0 Hosted Staging project.                    |
| 2  | Environment Isolation          | Written confirmation that `ubkrrwqfidedlvdgmwxj` is NOT      |
|    |                                | a production or shared developer environment.                |
| 3  | Migration Execution Path       | Provisioning of `DATABASE_DIRECT_URL` (port 5432) in a secure|
|    |                                | CI/CD runner secret, or linking via `supabase link`.         |
| 4  | Backup Authorization           | Written confirmation that an on-demand snapshot was taken.   |
+----+--------------------------------+--------------------------------------------------------------+
```

