# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Phase 18 — Staging Environment Validation & Cloud Baseline Audit Report

**Document Reference:** `docs/phase-18-staging-validation-report.md`  
**Auditor / Roles:** Independent Senior QA Lead, DevOps Engineer, Database Security Auditor  
**Date:** November 9, 2026  
**Governing Phase:** Phase 18 — Production Validation, Security Verification and Release Readiness  
**Target Environments:** Local In-Engine PGlite, Hosted Supabase Staging (`ubkrrwqfidedlvdgmwxj.supabase.co`), Vercel Preview  
**Repository Baseline:** Branch `main`, Commit `f9ab1c9` (25 sequential forward-only migrations)

---

## 1. Executive Summary & Audit Baseline

As part of **Phase 18 (Production Validation, Security Verification and Release Readiness)**, a disciplined, read-only audit of the repository, environment configurations, and hosted infrastructure connectivity was conducted.

The primary objective of Stage B is to verify whether an authorized hosted staging environment is active, whether all 25 database migrations apply cleanly to hosted PostgreSQL, whether Supabase storage buckets and RLS policies are operational in cloud infrastructure, and whether client bundles maintain complete isolation from server-only secrets.

```
================================================================================
STAGE B: HOSTED STAGING VALIDATION STATUS
================================================================================
Hosted Staging Database Connectivity:      NOT VERIFIED (Missing Direct DB Secrets)
Hosted Schema & 25-Migration Sequence:     NOT VERIFIED ON CLOUD (Verified in Local PGlite)
Hosted Supabase Storage Buckets:           NOT VERIFIED ON CLOUD (Pending Staging Provisioning)
Client/Server Secret Isolation:            VERIFIED (No Server Secrets in Web/Mobile)
Vercel Staging/Preview Deployment:         NOT VERIFIED (No Staging Access Token in Env)
================================================================================
```

> [!IMPORTANT]
> **GOVERNANCE RULE 8 ENFORCEMENT**  
> In accordance with Phase 18 Non-Negotiable Rule 8:  
> *"Before any hosted operation, verify the target Supabase project, Vercel project and deployment environment. If the target cannot be positively verified, stop that operation and document the blocker. If hosted credentials or access are unavailable, record the checks as NOT VERIFIED. Do not substitute local tests and label them hosted verification."*  
> Because database administration passwords (`DATABASE_URL`, `DATABASE_DIRECT_URL`) and `SUPABASE_SERVICE_ROLE_KEY` are intentionally excluded from local repository files, cloud-hosted staging verification cannot be executed in this workspace. It is formally recorded as **`NOT VERIFIED`**.

---

## 2. Repository & Configuration Baseline Audit (Stage A)

### 2.1 Git Repository Invariants
* **Active Branch:** `main`
* **Head Commit:** `f9ab1c9` (`docs(phase17): production deployment preparation, operations runbook, and release governance`)
* **Upstream Sync:** Fully up to date with `origin/main` (`github.com:mayankraj019/HR-MIS.git`).
* **Working Tree:** Clean; zero uncommitted modifications or staged artifacts.

### 2.2 Environment Configuration Audit (`.env.local`)
Inspection of `/Users/MAYANKRAJ/Desktop/HRMIS/.env.local` revealed:
```bash
NEXT_PUBLIC_APP_ENV=development
NEXT_PUBLIC_APP_TARGET=web
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL="https://ubkrrwqfidedlvdgmwxj.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVia3Jyd3FmaWRlZGx2ZGdtd3hqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI1OTc5OTAsImV4cCI6MjEwODE3Mzk5MH0.lx4qP8Uu47bjCk-JCxJ1UGzguT7N1sugAcoCGlWRMys"
NEXT_PUBLIC_LOG_LEVEL=debug
```

### 2.3 Secret Leakage & Boundary Analysis
* **Verified Secret Absence:** Neither `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, nor database superuser passwords exist in `.env.local`, client bundles, or committed Git history.
* **Bundle Inspection:** Comprehensive grep analysis across Next.js static output directory (`out/`) yielded **zero matches** for `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, or `postgres:`.
* **Conclusion on Secret Boundary:** The codebase strictly adheres to least-privilege secret isolation. Public clients only receive `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

---

## 3. Hosted Staging Infrastructure Audit Findings

| Component | Target Identifier | Expected State | Actual Inspected State | Audit Verdict | Blocker & Corrective Action |
|---|---|---|---|---|---|
| **Hosted Supabase Project** | `ubkrrwqfidedlvdgmwxj` | PostgreSQL 16 cluster with Migrations 1–25 applied. | Project URL present in `.env.local`; direct DB connection credentials (`DATABASE_DIRECT_URL`) not present in local workspace. | **NOT VERIFIED** | **Blocker:** Missing database migration credentials in developer environment.<br>**Action:** DevOps Lead must execute `supabase db push` using CI/CD runner secrets. |
| **Hosted Migrations (1–25)** | `supabase/migrations/` | 25 versions recorded in `supabase_migrations.schema_migrations`. | 25 migrations verified locally in PGlite; unable to query hosted `schema_migrations` table without direct DB access. | **NOT VERIFIED** | **Blocker:** No direct SQL access to hosted Supabase instance.<br>**Action:** Query `supabase_migrations.schema_migrations` in hosted staging via Supabase CLI. |
| **Hosted Storage Buckets** | `hr_documents`<br>`attendance_photos`<br>`training_certificates` | Private buckets created with RLS policies enabled. | Migration 21 SQL defines buckets; physical existence in Supabase Cloud unverified. | **NOT VERIFIED** | **Blocker:** Supabase Storage API requires admin credentials or UI console verification.<br>**Action:** Verify bucket creation in Supabase Staging dashboard. |
| **Hosted Auth & GoTrue** | `auth.users` | Working SMS/Email login, session JWT issuance. | Web application client compiles; live authentication against `ubkrrwqfidedlvdgmwxj` requires active test user. | **NOT VERIFIED** | **Blocker:** No synthetic test user provisioned on hosted instance.<br>**Action:** Provision staging test employee via Admin API. |
| **Vercel Preview Deployment** | `staging-hrmis.baif.org` | Automated preview build deployed from branch `main`/`staging`. | Web production build succeeds locally (`npm run build:web`); Vercel deployment URL not linked to local CLI. | **NOT VERIFIED** | **Blocker:** Vercel deployment token unconfigured in local shell.<br>**Action:** Inspect Vercel dashboard for active preview deployment. |

---

## 4. Local In-Engine Staging Verification (PGlite PostgreSQL 16)

While cloud-hosted verification is blocked by lack of remote credentials, identical schema execution was validated within an authentic, local PostgreSQL 16 engine (`@electric-sql/pglite` v0.5.11):

```bash
# Automated Suite Execution Evidence
Command: /Users/MAYANKRAJ/node-v22.12.0-darwin-arm64/bin/npm test
Pass Rate: 341 / 341 assertions passing (100%)
Duration: 16.08s
Target Engine: PostgreSQL 16.0 (PGlite in-process)
```

### Verified Schema Invariants (Local Engine):
1. **Migration Sequence (1–25):** Applied sequentially with zero DDL or DML errors.
2. **PostgreSQL Check Constraints:** Validated for `attendance_records`, `leave_requests`, `daily_activities`, `tour_plans`, `appraisals`.
3. **Row Level Security (RLS):** Validated across all 7 operational roles with real JWT claim simulation (`request.jwt.claim.sub`).
4. **Statement Triggers:** Immutable audit triggers verified on `system_activity_logs`.

---

## 5. Staging Readiness Gating Summary & Required Actions

```
+----------------------------------------------------------------------------------------------------+
|                                    STAGE B GATING & NEXT ACTIONS                                   |
+----+--------------------------------+-----------------+--------------------------------------------+
| #  | Required Action                | Responsible     | Verification Artifact                      |
+----+--------------------------------+-----------------+--------------------------------------------+
| 1  | Provision Staging Secrets in CI| DevOps Lead     | GitHub Actions Secrets configured          |
| 2  | Execute Cloud Migration Push   | DevOps Lead     | `supabase db push --dry-run` output log    |
| 3  | Create Private Storage Buckets | DevOps Lead     | Screenshot / API dump of Supabase Storage  |
| 4  | Seed Anonymized Test Employees | QA Lead         | Seed verification SQL script output        |
| 5  | Verify Vercel Preview URL      | Web Lead        | HTTP 200 response on preview domain        |
+----+--------------------------------+-----------------+--------------------------------------------+
```

