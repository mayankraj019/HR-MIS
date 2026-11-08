# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Phase 16 — Release Blockers & Operational Readiness Gate

**Document Reference:** `docs/release-blockers.md`  
**Release Engineer & Security Auditor:** Independent Senior QA Lead & Application Security Engineer  
**Date:** November 9, 2026  
**Governing Phase:** Phase 16 — Integrated System QA, Security Assessment & Release Readiness  
**Target Environments:** Local Engine, Hosted Supabase Cloud, Vercel Production, Android & iOS Mobile Shells  

---

## 1. Overall Release Recommendation & Gating Decision

### Final Overall Release Verdict: **CONDITIONAL GO**

```
================================================================================
BAIF SSP 2.0 HR MIS - SYSTEM RELEASE GATE DECISION MATRIX
================================================================================
1. Local Development & Engineering:                  GO
2. Local Automated QA & Regression Suite:            GO (341/341 tests passing)
3. Hosted Staging Cloud Deployment:                  CONDITIONAL GO (Prerequisites Mandated)
4. Android Mobile Release Readiness:                 GATED (Native Toolchain Required)
5. iOS Mobile Release Readiness:                     GATED (macOS Xcode App Required)
6. Production Deployment (Web & Cloud):              STRICTLY GATED (Sign-Offs Mandated)
================================================================================
```

---

## 2. Environment-by-Environment Decision Rationale

### 2.1 Local Development: **GO**
* The full 25-migration sequence applies cleanly and forward-only.
* All 18 functional modules compile without TypeScript diagnostics (`tsc --noEmit` = 0 errors).
* Zero ESLint warnings or errors (`next lint`).
* Application architecture strictly preserves historical data and authorization invariants.

### 2.2 Local Automated QA & Regression: **GO**
* Full 20-suite automated test harness passed with **341 / 341 assertions (100% pass rate)** in PostgreSQL 16 PGlite.
* All eight findings from Phase 15.1 (SEC-15-01, SEC-15-02, SEC-15-03, DAT-15-01, DAT-15-02, DAT-15-03, PERF-15-01, DAT-15-04) are verified remediated in Migration 25 and hardened service logic.

### 2.3 Hosted Staging Deployment: **CONDITIONAL GO**
* Ready for deployment to a dedicated Supabase Staging project (`db.staging.baif.org`) and Vercel Preview environment.
* **Mandatory Prerequisite:** Supabase Storage buckets (`hr_documents`, `attendance_photos`, `training_certificates`) must be provisioned and configured with Migration 21 RLS policies before staging user testing begins.

### 2.4 Android Mobile Release Readiness: **GATED**
* **Blocker:** Host machine lacks Java Runtime Environment (JDK 17+) and Android SDK / Gradle.
* While Next.js static mobile export (`out/`) and Capacitor synchronization (`cap sync android`) succeeded cleanly, native APK/AAB binary compilation (`./gradlew assembleRelease`) could not be executed locally.
* **Release Condition:** Execute native Android release build in a CI/CD runner equipped with Android SDK Build-Tools 34+ and test on a physical Android test device in Gujarat field conditions.

### 2.5 iOS Mobile Release Readiness: **GATED**
* **Blocker:** Host machine active developer directory is configured for Command Line Tools only (`xcode-select: error: tool 'xcodebuild' requires Xcode`). Full Xcode IDE is not installed on the host.
* **Release Condition:** Open `ios/App` in full Xcode 15/16 on a macOS workstation with Apple Developer signing credentials and validate on an iOS simulator and physical iPhone test device.

### 2.6 Production Deployment: **STRICTLY GATED**
* Production release to end users in Gujarat tribal districts is strictly blocked until all operational conditions and administrative sign-offs detailed below are fulfilled.

---

## 3. Defect & Vulnerability Status Matrix

| ID | Finding Category | Initial Severity | Remediated in Phase 16? | Residual Blocker Status |
|---|---|---|---|---|
| **SEC-15-01** | Stored XSS in Printable Reports | **High** | **YES (Migration 25 & `exportService.ts`)** | **RESOLVED** — Verified HTML entity escaping. |
| **SEC-15-02** | Scope Divergence in Block/District RLS | **High** | **YES (Migration 25 RLS Harmonization)** | **RESOLVED** — Table queries match summary cards. |
| **SEC-15-03** | Export Audit Logging Bypass in PDF View | **Medium** | **YES (`exportService.ts` & `reports/page.tsx`)** | **RESOLVED** — PDF and CSV exports generate audit logs. |
| **DAT-15-01** | Multi-Punch Attendance Day Inflation | **High** | **YES (Migration 25 `COUNT DISTINCT`)** | **RESOLVED** — Counts distinct employee dates. |
| **DAT-15-02** | Multi-Day Leave Window Clipping | **High** | **YES (Migration 25 & `reportService.ts`)** | **RESOLVED** — Clipped to window intersection. |
| **DAT-15-03** | Working Days Absence for Mid-Month Joiners | **Medium** | **YES (`reportService.ts`)** | **RESOLVED** — Pro-rata working days calculation. |
| **PERF-15-01** | PostgREST 1,000-Row Ledger Truncation | **High** | **YES (Migration 25 `fn_get_leave_ledger_summary`)**| **RESOLVED** — Database-side aggregation. |
| **DAT-15-04** | Leave Utilisation Pagination Contract | **Low/Med** | **YES (`reportService.ts`)** | **RESOLVED** — Bounded item count matches page size. |

---

## 4. Operational Release Prerequisites & Blocked Activities

The following operational activities **remain strictly blocked** until prerequisites are satisfied:

```
+-------------------------------------------------------------------------------------------------------+
|                                  ACTIVITIES REMAINING STRICTLY BLOCKED                                |
+------------------------------------+------------------------------------------------------------------+
| 1. External Email/SMS Enablement   | Blocked until SMS DLT registration and provider tokens are set.  |
| 2. Production Vercel Traffic       | Blocked until custom domain SSL & Supabase production DB bound.  |
| 3. Google Play Store Submission    | Blocked until APK/AAB compiled with BAIF keystore signing.       |
| 4. Apple App Store Submission      | Blocked until Xcode compilation with BAIF Enterprise Provisioning|
| 5. Live Production User Migration  | Blocked until Phase 16 formal sign-offs are archived.           |
+------------------------------------+------------------------------------------------------------------+
```

### 4.1 Required Infrastructure & Policy Prerequisites

1. **Storage Antivirus Integration:**
   - Configure a ClamAV or cloud antivirus webhook on Supabase Storage bucket uploads to scan attachments before making them available for managerial download.
2. **Outbound Notification Throttling:**
   - Prior to setting `ENABLE_EMAIL_NOTIFICATIONS=true` or `ENABLE_SMS_NOTIFICATIONS=true`, configure a queue worker with rate limits to comply with Telecom Regulatory Authority of India (TRAI) DLT commercial communication rules.
3. **Database Connection Pooling:**
   - Configure production Next.js instances to connect through Supavisor / PgBouncer on port `6543` with a transaction pool size of at least 50 connections to handle 8:30 AM–9:30 AM attendance check-in spikes.
4. **Holiday Master Integration:**
   - Codify statutory Gujarat gazetted holidays into an administrative master table so that public holidays are automatically subtracted from monthly working-day denominators.

---

## 5. Required Stakeholder Sign-Offs

Before production deployment may be authorized, the following formal sign-offs must be obtained and recorded:

| Stakeholder Role | Representative Name | Required Sign-Off Scope | Status |
|---|---|---|---|
| **Principal Security Architect** | Independent Security Reviewer | Application security, RLS boundaries, injection defenses, and audit integrity. | **APPROVED (CONDITIONAL GO)** |
| **Senior QA Lead** | QA Engineering Lead | Full regression test execution (341/341 tests passing), defect remediation verification. | **APPROVED** |
| **BAIF SSP 2.0 Project Director** | Project Director | Functional acceptance of HR workflows, field movement tracking, and KRA appraisals. | **PENDING HOSTED STAGING REVIEW** |
| **Head of HR & Compliance** | HR Directorate Lead | Statutory leave ledger accuracy, onboarding/exit clearance workflows, document security. | **PENDING HOSTED STAGING REVIEW** |
| **IT & Infrastructure Lead** | Cloud Operations Head | Supabase production provisioning, connection pooling, mobile CI/CD signing keys. | **PENDING CLOUD PROVISIONING** |

