# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Prioritized Application Completion Backlog

**Document Reference:** `docs/application-prioritized-backlog.md`  
**Governing Audit:** Comprehensive Application Completion Audit  
**Date:** November 9, 2026  
**Auditor Roles:** Principal Software Architect, Release Director, Senior QA Lead  

---

## 1. Classification & Severity Tiers
- **P0 — Critical Release Blocker:** Must be resolved before any deployment or live data processing.
- **P1 — Essential Business Functionality:** Core user experience, missing routes, or major security controls.
- **P2 — Usability, Reliability & Operations:** Important operational improvements, logging UI, preferences.
- **P3 — Polish & Enhancements:** Nice-to-have optimizations and extended features.

---

## 2. Exhaustive Prioritized Backlog Items

### Item 1: `TASK-P0-01` — Gate 0 Administrative Staging Authorization
- **Module / Subsystem:** Governance & Cloud Infrastructure
- **Classification:** **P0 (Critical Release Blocker)**
- **Description:** Formal written certification confirming project reference `ubkrrwqfidedlvdgmwxj` as the dedicated SSP 2.0 staging environment is missing.
- **Evidence:** `docs/phase-19e-staging-authorization-checklist.md`, Gate 0 checklist unsigned.
- **Impact & Severity:** Blocks all remote database migrations, hosted security testing, and staging environment verification.
- **Roles Affected:** All roles (`SUPER_ADMIN` to `EMPLOYEE`).
- **Dependencies / Blockers:** BAIF Project Director or IT Lead sign-off.
- **Work Mode:** **Requires External BAIF Authorization** (cannot be solved in local code).
- **Corrective Action:** Obtain formal signed authorization matrix from BAIF leadership.
- **Acceptance Criteria:** Documented authorization filed in repository archives; Gate 0 marked CLEAR.
- **Suggested Phase:** Phase 19F (Staging Migration Execution).

---

### Item 2: `TASK-P0-02` — Secure CI/CD Credentials Injection
- **Module / Subsystem:** DevOps & CI/CD Toolchain
- **Classification:** **P0 (Critical Release Blocker)**
- **Description:** Local developer workstations hold zero DDL credentials. Direct session port 5432 credentials must be injected into GitHub Actions `staging` environment secret store.
- **Evidence:** `docs/phase-19e-secure-deployment-design.md`, `.env.local` contains only `anon_key`.
- **Impact & Severity:** Prevents automated GitHub Actions runner from executing approved migrations 10–25.
- **Roles Affected:** Release Engineers, DevOps.
- **Dependencies / Blockers:** Repository Administrator access to GitHub Secrets.
- **Work Mode:** **Requires External GitHub Repository Administration**.
- **Corrective Action:** Inject `DATABASE_DIRECT_URL` (port 5432) and `SUPABASE_ACCESS_TOKEN` into GitHub Secrets.
- **Acceptance Criteria:** GitHub Actions migration workflow runs and successfully connects to Supabase via port 5432.
- **Suggested Phase:** Phase 19F.

---

### Item 3: `TASK-P0-03` — Staging Database Migration Alignment (Migrations 10–25)
- **Module / Subsystem:** Database Reliability & Schema Alignment
- **Classification:** **P0 (Critical Release Blocker)**
- **Description:** Remote staging database has 24 missing schema objects (only migrations 01–09 applied). Migrations 10–25 must be safely executed forward-only.
- **Evidence:** `tests/staging-database-integration.test.mjs`, forensic schema audit in Phase 19C/19D.
- **Impact & Severity:** Remote database does not match application codebase (Phase 6–16 tables missing).
- **Roles Affected:** All roles.
- **Dependencies / Blockers:** `TASK-P0-01` and `TASK-P0-02`.
- **Work Mode:** **Requires Authorized CI/CD Execution Against Staging**.
- **Corrective Action:** Run GitHub Actions workflow `.github/workflows/staging-database-migration.yml` executing migrations 10–25.
- **Acceptance Criteria:** All 41 tables, views, and functions present on hosted staging with 100% schema parity.
- **Suggested Phase:** Phase 19F.

---

### Item 4: `TASK-P0-04` — Hosted Staging Security & RLS Test Verification
- **Module / Subsystem:** Application Security & QA
- **Classification:** **P0 (Critical Release Blocker)**
- **Description:** RLS policies and multi-role data isolation must be verified against actual hosted Supabase cloud, not just local PGlite.
- **Evidence:** `tests/staging-database-integration.test.mjs`, hosted security suite currently unperformed.
- **Impact & Severity:** Unverified hosted security could expose cross-employee records if cloud Postgres configuration differs from local.
- **Roles Affected:** All roles.
- **Dependencies / Blockers:** `TASK-P0-03`.
- **Work Mode:** **Requires Authorized Staging Database Access**.
- **Corrective Action:** Execute remote integration test harness against authorized staging endpoints using synthetic test users.
- **Acceptance Criteria:** All hosted security checks pass; cross-district and cross-employee isolation confirmed live.
- **Suggested Phase:** Phase 19F.

---

### Item 5: `TASK-P1-01` — Implement Unified Team Approvals Page (`/approvals`)
- **Module / Subsystem:** Frontend UI / Approvals Workflow
- **Classification:** **P1 (Essential Business Functionality)**
- **Description:** Primary navigation contains `href: "/approvals"` for managers, but the route does not exist (`/_not-found`).
- **Evidence:** `src/config/navigation.ts` (line 122), `src/components/layout/MobileNavigation.tsx` (line 57).
- **Impact & Severity:** Broken button / 404 dead end for all managerial accounts clicking "Team Approvals".
- **Roles Affected:** `BLOCK_MANAGER`, `DISTRICT_MANAGER`, `PROGRAMME_MANAGER`, `STATE_MANAGER`, `SUPER_ADMIN`.
- **Dependencies / Blockers:** None (can be developed immediately in local code).
- **Work Mode:** **Can Proceed Immediately Locally**.
- **Corrective Action:** Create `src/app/approvals/page.tsx` that aggregates pending approvals across Leave, Attendance Regularisations, Work Plans, Tours, and Exit Clearances into a unified tabbed dashboard.
- **Acceptance Criteria:** Navigating to `/approvals` renders an enterprise dashboard displaying counts and review actions for pending items; zero 404 errors.
- **Suggested Phase:** Phase 20 (or immediate UI hardening).

---

### Item 6: `TASK-P1-02` — Implement System Activity Audit Log View (`/audit`)
- **Module / Subsystem:** Frontend UI / Compliance & Governance
- **Classification:** **P1 (Essential Business Functionality)**
- **Description:** Navigation contains `href: "/audit"` for `SUPER_ADMIN` and `MIS_MANAGER`, but the route does not exist (`/_not-found`).
- **Evidence:** `src/config/navigation.ts` (line 318), `system_activity_logs` table present in DB.
- **Impact & Severity:** Broken button / 404 dead end when administrators click "System Activity Audit Log".
- **Roles Affected:** `SUPER_ADMIN`, `MIS_MANAGER`.
- **Dependencies / Blockers:** None (can be developed immediately in local code).
- **Work Mode:** **Can Proceed Immediately Locally**.
- **Corrective Action:** Create `src/app/audit/page.tsx` featuring searchable, filterable, and paginated audit records with JSON metadata inspection.
- **Acceptance Criteria:** Super Admin and MIS Manager can browse and filter system audit events; zero 404 errors.
- **Suggested Phase:** Phase 20 (or immediate UI hardening).

---

### Item 7: `TASK-P1-03` — Remove Synthetic Fallback Demo Data in Admin Accounts
- **Module / Subsystem:** Frontend Authentication & Security
- **Classification:** **P1 (Security & Data Quality)**
- **Description:** `src/app/admin/accounts/page.tsx` falls back to 4 synthetic demo accounts (`emp-demo-1` through `emp-demo-4`) when database queries fail.
- **Evidence:** `src/app/admin/accounts/page.tsx` (lines 78–160).
- **Impact & Severity:** In production, a transient network error could display fake employee data to administrators instead of a proper error state.
- **Roles Affected:** `SUPER_ADMIN`.
- **Dependencies / Blockers:** None.
- **Work Mode:** **Can Proceed Immediately Locally**.
- **Corrective Action:** Gate fallback demo data strictly behind `process.env.NODE_ENV === "development"` or remove entirely, displaying standard `FeedbackStates` error UI.
- **Acceptance Criteria:** Network failure displays an explicit retry alert; zero hardcoded synthetic records in production builds.
- **Suggested Phase:** Immediate local refactoring.

---

### Item 8: `TASK-P1-04` — Automated Native Mobile CI/CD Compilation Pipeline
- **Module / Subsystem:** Mobile Engineering & Release Automation
- **Classification:** **P1 (Release Capability)**
- **Description:** Host workstation lacks JDK, Android SDK/Gradle, CocoaPods, and Xcode. Native `.aab` (Android) and `.ipa` (iOS) binaries must be built in cloud CI/CD runners.
- **Evidence:** Terminal probe confirmed `Unable to locate a Java Runtime` and `tool 'xcodebuild' requires Xcode`.
- **Impact & Severity:** Field staff cannot install native Android app until binary is built and signed.
- **Roles Affected:** Mobile field users (`EMPLOYEE`, `BLOCK_MANAGER`, `DISTRICT_MANAGER`).
- **Dependencies / Blockers:** BAIF Google Play & Apple Developer accounts and keystores.
- **Work Mode:** **Can Define Workflow YAML Locally; Requires Cloud Runners to Execute**.
- **Corrective Action:** Create `.github/workflows/mobile-build.yml` running on `ubuntu-latest` (Android) and `macos-latest` (iOS) to compile release artifacts.
- **Acceptance Criteria:** CI/CD pipeline produces signed, installable `.aab` and `.ipa` binaries.
- **Suggested Phase:** Phase 20.

---

### Item 9: `TASK-P1-05` — Supabase Storage Antivirus Scanning Integration
- **Module / Subsystem:** Cloud Security & Document Safety
- **Classification:** **P1 (Security Blocker)**
- **Description:** Attachments uploaded to `hr_documents` and `attendance_photos` storage buckets are not automatically scanned for malware.
- **Evidence:** `src/lib/services/hrDocumentService.ts`, direct Supabase Storage API upload.
- **Impact & Severity:** Risk of malware or malicious PDFs entering organizational document vault.
- **Roles Affected:** All roles downloading shared documents.
- **Dependencies / Blockers:** Deployment of ClamAV / VirusTotal serverless webhook.
- **Work Mode:** **Requires Cloud Infrastructure Configuration**.
- **Corrective Action:** Configure a Supabase Storage Edge Function or webhook to scan files upon `OBJECT_CREATED`.
- **Acceptance Criteria:** Uploaded files flagged as infected are quarantined; clean files marked verified.
- **Suggested Phase:** Staging infrastructure setup.

---

### Item 10: `TASK-P1-06` — TRAI DLT Commercial SMS Registration & Outbound Gateway
- **Module / Subsystem:** Compliance & Outbound Communications
- **Classification:** **P1 (Regulatory Compliance)**
- **Description:** Outbound SMS is disabled by default. Enabling SMS in India requires registration under TRAI DLT regulations.
- **Evidence:** `src/lib/services/externalNotificationClient.ts` (lines 37–47).
- **Impact & Severity:** Unregistered SMS dispatch is illegal under Indian telecom regulations and heavily fined.
- **Roles Affected:** Field staff receiving SMS alerts.
- **Dependencies / Blockers:** BAIF commercial entity registration with Indian telecom operators (Jio / Airtel / Vi).
- **Work Mode:** **Requires External BAIF Administrative Registration**.
- **Corrective Action:** Register `BAIFHR` sender header and message templates on DLT portal; configure provider API keys in CI/CD secrets.
- **Acceptance Criteria:** DLT Principal Entity ID verified; SMS dispatches successfully via approved provider.
- **Suggested Phase:** Operations / Pre-Production.

---

### Item 11: `TASK-P2-01` — Ephemeral Cloud Disaster Recovery Restore Drill
- **Module / Subsystem:** Database Reliability & Disaster Recovery
- **Classification:** **P2 (Operational Reliability)**
- **Description:** Live cloud backup restoration has not been drilled against a remote staging target.
- **Evidence:** `docs/phase-19e-staging-recovery-readiness.md`.
- **Impact & Severity:** Recovery time objective (RTO < 4 hours) remains unverified under actual disaster conditions.
- **Roles Affected:** Database Reliability Engineers.
- **Dependencies / Blockers:** Staging database backup access.
- **Work Mode:** **Requires Authorized Staging Database Access**.
- **Corrective Action:** Execute ephemeral restore drill restoring a staging logical backup into a temporary database instance without touching live staging.
- **Acceptance Criteria:** Data integrity verified 100%; restore completed within 4-hour SLA.
- **Suggested Phase:** Pre-Production Operations.

---

### Item 12: `TASK-P2-02` — User Settings & Preferences Screen (`/settings`)
- **Module / Subsystem:** Frontend UI & User Experience
- **Classification:** **P2 (Usability Improvement)**
- **Description:** No dedicated preferences page exists for managing offline sync intervals, language selection, or push notifications.
- **Evidence:** Missing `/settings` route.
- **Impact & Severity:** Minor usability limitation; users must rely on system defaults.
- **Roles Affected:** All users.
- **Dependencies / Blockers:** None.
- **Work Mode:** **Can Proceed Immediately Locally**.
- **Corrective Action:** Build `src/app/settings/page.tsx` for client preferences.
- **Acceptance Criteria:** Settings saved to local preferences and synchronized with user profile.
- **Suggested Phase:** Phase 20.

---

## 3. Recommended Implementation Sequence

```
================================================================================
RECOMMENDED APPLICATION COMPLETION SEQUENCE
================================================================================
Sprint 1 (Local Code Fixes - Can Proceed Immediately):
  1. TASK-P1-01: Implement Unified Team Approvals Page (/approvals)
  2. TASK-P1-02: Implement System Activity Audit Log View (/audit)
  3. TASK-P1-03: Remove Synthetic Fallback Demo Data in Admin Accounts
  4. TASK-P2-02: Implement User Settings & Preferences Screen (/settings)
  5. TASK-P1-04: Author GitHub Actions Mobile Build Workflows

Sprint 2 (Hosted Staging Alignment - Requires BAIF Authorization & CI/CD Secrets):
  6. TASK-P0-01: Obtain Gate 0 Written Staging Confirmation
  7. TASK-P0-02: Inject DATABASE_DIRECT_URL (port 5432) into GitHub Secrets
  8. TASK-P0-03: Execute Migrations 10-25 via Automated GitHub Actions Runner
  9. TASK-P0-04: Execute Hosted Security & RLS Test Suite Against Staging
  10. TASK-P2-01: Conduct Ephemeral Cloud Disaster Recovery Restore Drill

Sprint 3 (External Compliance & Pre-Production Hardening):
  11. TASK-P1-05: Configure Supabase Storage Antivirus Webhook (ClamAV)
  12. TASK-P1-06: Complete TRAI DLT Registration for Commercial SMS
  13. Production Cutover Sign-Off Gate
================================================================================
```

