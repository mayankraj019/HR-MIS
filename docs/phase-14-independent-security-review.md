# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Phase 14 — Independent Security, Data Integrity & Acceptance Review

**Review Mode:** STRICT READ-ONLY INDEPENDENT AUDIT  
**Reviewer:** Senior PostgreSQL / Supabase Security Architect & Principal Application Security Engineer  
**Date:** November 9, 2026  
**Target Module:** Phase 14 — HR Compliance Monitoring and Notifications  
**Migration Inspected:** `supabase/migrations/20261109000002_phase14_compliance_and_notifications.sql`  
**Cumulative Schema Inspected:** `supabase/live_database_setup.sql`  
**Repository Working Tree Status:** Clean baseline on branch `main` at commit `e5621d1` (plus Phase 14 uncommitted additions)  

---

## 1. Executive Summary

An independent, rigorous, read-only security and data integrity inspection of the Phase 14 implementation was conducted. The audit inspected the forward-only migration (Migration 22), Row Level Security (RLS) policies, database trigger functions, domain types, service implementations, Next.js UI routes, navigation configuration, and automated test suites.

### Final Verdict: **ACCEPT WITH CONDITIONS**

The implementation establishes a robust, auditable HR compliance monitoring framework and a secure in-app notification center. Crucially, the implementation preserves existing database invariants from Phases 1 through 13:
- **Anti-Self-Exemption Enforced at DB Level:** Trigger `fn_enforce_compliance_exemption_guard` strictly prevents any employee or manager from granting, approving, or revoking compliance exemptions for themselves (`SQLSTATE 42501`).
- **Anti-Evaluation-Forgery Enforced at DB Level:** Trigger `fn_compliance_evaluation_guard` blocks ordinary employees (`primary_role = 'EMPLOYEE'`) from directly inserting or altering compliance evaluation results.
- **Strict Recipient Isolation & Content Immutability:** Row Level Security on `public.notifications` enforces that non-super-admin users can view only notifications directed to their own employee ID (`recipient_id = get_auth_employee_id()`). Trigger `fn_notification_guard` guarantees that employees cannot alter message bodies, titles, severities, or recipient linkages.
- **Notification Deduplication & Idempotency:** The database unique constraint on `idempotency_key` deterministically rejects duplicate notification insertions during repeated or concurrent compliance runs.
- **External Channels Disabled by Default:** Email and SMS integrations are disabled at runtime and configuration levels, with strict recipient consent validation.
- **Zero Historical Migration Tampering:** Migrations 1 through 21 remain entirely untouched. All 271 pre-existing regression tests continue to pass. Total regression suite: **291 / 291 tests passing (100%)**.

However, the independent audit identified seven (7) security and data-integrity findings that require remediation prior to production deployment, notably missing geographic scoping on `compliance_evaluations` INSERT/UPDATE policies, unverified implementation claims regarding delivery attempt triggers, and rule versioning constraint limitations.

---

## 2. Repository HEAD & Working-Tree Baseline

- **Current Git Branch:** `main`
- **Current HEAD Commit:** `e5621d116efa5834377eb09bbcaeb01462232465` ("Phase 13 independent security review")
- **Working Tree Inspection:**
  - Forward-only migration: `supabase/migrations/20261109000002_phase14_compliance_and_notifications.sql` (Migration 22).
  - Cumulative script: `supabase/live_database_setup.sql` (appended cleanly).
  - Test suites: `tests/compliance-and-notifications-integration.test.mjs` (20 tests), `tests/staging-database-integration.test.mjs` (updated with Migration 22).
  - Application Code: `src/app/compliance/page.tsx`, `src/app/notifications/page.tsx`, `src/lib/services/complianceService.ts`, `src/lib/services/notificationService.ts`, `src/lib/services/externalNotificationClient.ts`, `src/types/compliance.ts`, `src/types/notification.ts`.
  - Configuration: `src/config/navigation.ts`, `src/components/layout/TopHeader.tsx`.
- **Pre-Phase 14 Readiness:** Documented in `docs/pre-phase-14-readiness-assessment.md` with verdict `CONDITIONAL GO`.

---

## 3. Scope and Limitations of this Audit

- **Read-Only Inspection:** No code, migrations, tests, or configurations were modified during this review.
- **Local Database Engine:** Verification was performed against in-memory PostgreSQL 16 PGlite running all 22 migrations sequentially.
- **Hosted Environment Scope:** No migrations were deployed to hosted Supabase, Vercel, or physical mobile devices. Staging and cloud-specific claims are reviewed based on source code analysis and local integration tests.
- **Out of Scope:** Implementation of remediation code or starting Phase 15 is strictly prohibited.

---

## 4. Verified Implementation Facts

| Reported Feature | Status | Independent Verification Evidence |
|---|---|---|
| Migration 22 Created | **VERIFIED** | `supabase/migrations/20261109000002_phase14_compliance_and_notifications.sql` exists and runs forward-only. |
| Five New Tables | **VERIFIED** | `compliance_rules`, `compliance_exemptions`, `compliance_evaluations`, `notifications`, `notification_delivery_attempts`. |
| Six Security Triggers | **PARTIALLY VERIFIED** | 4 custom integrity triggers + 4 audit triggers verified. Reported `trg_delivery_attempt_guard` is **MISSING** (see SEC-14-01). |
| Anti-Self-Exemption | **VERIFIED** | `fn_enforce_compliance_exemption_guard` rejects self-exemption with `42501`. Verified in Test 5. |
| Anti-Evaluation-Forgery | **VERIFIED** | `fn_compliance_evaluation_guard` rejects employee inserts/updates with `42501`. Verified in Test 11. |
| Recipient Isolation | **VERIFIED** | RLS policy rejects cross-employee notification queries. Verified in Test 14. |
| In-App Notification Center | **VERIFIED** | Page `src/app/notifications/page.tsx` and header bell badge in `TopHeader.tsx` implemented. |
| External Channels Disabled | **VERIFIED** | `ENABLE_EMAIL_NOTIFICATIONS` and `ENABLE_SMS_NOTIFICATIONS` false by default; returns mock responses. |
| Full Regression Suite | **VERIFIED** | `npm test` executes 17 test suites, 291 tests, 0 failures, 0 skips, duration ~16.0s. |
| Type Check & Lint | **VERIFIED** | `tsc --noEmit` produces 0 errors; `next lint` produces 0 warnings, 0 errors. |
| Web & Mobile Build | **VERIFIED** | `npm run build:web` and `npm run build:mobile` generate all 28 static pages cleanly. |
| Android Capacitor Sync | **VERIFIED** | `cap sync android` runs cleanly in 0.075s. |

---

## 5. Compliance Rule & Evaluation Security Review

### 5.1 Compliance Rules Lifecycle & Authorization
- **Privilege Separation:** Creation and update of compliance rules is restricted to `SUPER_ADMIN`, `PROGRAMME_MANAGER`, and `STATE_MANAGER` via both RLS (`Compliance rules insert policy`) and trigger (`fn_protect_compliance_rules`). Ordinary employees, Block Managers, District Managers, and MIS Managers are rejected (`SQLSTATE 42501`).
- **Active Rule Immutability:** Once a rule reaches `APPROVED` or `ACTIVE` status, the trigger `fn_protect_compliance_rules` prohibits modification of `rule_code`, `submission_type`, `frequency`, and `version` unless the user is `SUPER_ADMIN`.
- **Vulnerability Identified (SEC-14-04):** The immutability trigger fails to check non-structural evaluation parameters: `deadline_time`, `grace_period_hours`, and `deadline_days_after_period`. A manager could silently alter a grace period from 12 hours to 0 hours on an active rule without version increment.
- **Architectural Limitation (SEC-14-03):** Table `compliance_rules` defines `rule_code TEXT NOT NULL UNIQUE`. Consequently, inserting a new version with the same `rule_code` (e.g., `rule_code = 'RULE-ATT-DAILY', version = 2`) fails with `unique_violation`. The table constraint should be `UNIQUE (rule_code, version)`.

### 5.2 Compliance Evaluation Integrity
- **Unique Invariant & Idempotency:** The unique constraint `uq_compliance_eval_period UNIQUE (rule_id, employee_id, reporting_period_start, reporting_period_end)` successfully prevents duplicate records per period.
- **Late-Submission Reconciliation:** In `ComplianceService.upsertEvaluation`, late submissions execute `ON CONFLICT (rule_id, employee_id, reporting_period_start, reporting_period_end) DO UPDATE`, cleanly updating an `OVERDUE` evaluation to `COMPLIANT` with an updated timestamp and explanation.
- **Vulnerability Identified (SEC-14-02):** In Migration 22, while the `select` policy on `compliance_evaluations` restricts District Managers to their assigned district, the `insert` and `update` policies check only `public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')` without validating that the employee belongs to the manager's district. A District Manager can forge compliance evaluations for employees in foreign districts via raw API calls.
- **Service Query Logic Edge Case (SEC-14-06):** In `complianceService.ts`, the tour report evaluation logic queries `tour_plans` with `.lte("end_date", periodEnd)` and `.maybeSingle()`. If an employee has multiple approved tours in history, PostgREST returns a multiple-row error, crashing the evaluation.

---

## 6. Exemption Security Review

### 6.1 Anti-Self-Exemption Verification
The trigger `fn_enforce_compliance_exemption_guard` was subjected to negative testing. When an employee or manager attempts to insert a row where `employee_id = public.get_auth_employee_id()`, the trigger throws:
```sql
Security Invariant Violation: Employees cannot grant compliance exemptions to themselves (SQLSTATE 42501)
```
This check cannot be bypassed via client-side manipulation or direct SQL statements executed under `authenticated` role.

### 6.2 Managerial Scoping on Exemptions
- `SUPER_ADMIN`, `PROGRAMME_MANAGER`, and `STATE_MANAGER` can grant exemptions across all projects and geographies.
- `DISTRICT_MANAGER` can grant exemptions *only* if the target employee has `e.reporting_manager_id = get_auth_employee_id() OR e.home_district_id = ANY(get_auth_user_district_ids())`.
- `BLOCK_MANAGER` and `EMPLOYEE` are strictly denied `INSERT` and `UPDATE` on `compliance_exemptions`.
- Exemption associations (`employee_id`, `rule_id`) are immutable once inserted.

---

## 7. Notification Idempotency, Delivery & Retry Review

### 7.1 Deduplication & Idempotency
- Notifications enforce deterministic deduplication via `idempotency_key TEXT NOT NULL UNIQUE`.
- In `NotificationService.createNotification`, pre-checks and database unique constraint handlers ensure that repeated evaluation runs return the existing notification rather than generating duplicate alerts or throwing unhandled errors.

### 7.2 Recipient Isolation & Content Guard
- **RLS Isolation:** `Notifications select policy` allows reads only when `recipient_id = public.get_auth_employee_id() OR public.is_super_admin()`. A District Manager cannot inspect the personal notifications of another user.
- **Content Immutability:** When an employee marks a notification as read (`is_read = true`), trigger `fn_notification_guard` verifies that `recipient_id`, `notification_type`, `title`, `message`, and `idempotency_key` remain identical to `OLD` values. Any unauthorized alteration raises `SQLSTATE 42501`.

### 7.3 Multi-Channel Delivery & Discrepancy (SEC-14-01)
- The implementation report claimed that trigger `trg_delivery_attempt_guard` bounds attempts to a maximum of 5 and marks them `EXHAUSTED`.
- **Independent Inspection Result:** Neither `trg_delivery_attempt_guard` nor any audit trigger exists on `notification_delivery_attempts` in Migration 22. The database table only checks `attempt_number >= 1` without an upper bound. While TypeScript code in `NotificationService.ts` limits retries to 3, the database does not enforce this boundary.

---

## 8. Role, Project, and Geographic Scope Review

All seven account types were inspected:

| Role | Compliance Rules | Exemptions | Evaluations | Notifications |
|---|---|---|---|---|
| **SUPER_ADMIN** | Full (CRUD, bypass immutability) | Full (CRUD) | Full (CRUD) | Full (can read all) |
| **PROGRAMME_MANAGER** | Create, Update, Activate | Grant, Revoke, View all | Insert, Update, View all | Read own only; can dispatch |
| **STATE_MANAGER** | Create, Update, Activate | Grant, Revoke, View all | Insert, Update, View all | Read own only; can dispatch |
| **DISTRICT_MANAGER** | Read only | Grant/Revoke in district | View in district; Insert/Update unconstrained (SEC-14-02) | Read own only; can dispatch |
| **BLOCK_MANAGER** | Read only | View in block only | View in block only | Read own only |
| **MIS_MANAGER** | Read only | Read only | Scoped to assigned district/project | Read own only |
| **EMPLOYEE** | Read only | View own only | View own only | Read own only; mark read only |

---

## 9. Test Quality Assessment

The 20 tests in `tests/compliance-and-notifications-integration.test.mjs` were independently analyzed:

- **Test Quality Classification:**
  - Real database transaction & JWT context testing (`asUser()`): **19 tests**.
  - Service unit / mock tests: **1 test** (Test 18).
  - Static string regex assertions: **0 tests** (all tests execute real database operations).
- **Test Strengths:**
  - Real PostgreSQL 16 engine (PGlite) executing all 22 migrations sequentially.
  - Verification of RLS isolation between Dahod and Surat District Managers.
  - Verification of anti-self-exemption and anti-forgery database triggers.
  - Verification of unique constraint deduplication and upsert idempotency.
- **Test Coverage Gaps:**
  - Missing negative test for District Manager attempting to insert evaluation for foreign district.
  - Missing concurrency test simulating simultaneous workers evaluating the same employee.
  - Missing test for `target_project_id` scoping in compliance rules.

---

## 10. Findings Register

```
+----------------------------------------------------------------------------------------------------+
| ID         | Severity | Component               | Summary                                          |
+----------------------------------------------------------------------------------------------------+
| SEC-14-01  | MEDIUM   | DB: delivery_attempts   | Missing delivery attempt guard trigger & audit   |
| SEC-14-02  | HIGH     | DB: evaluations RLS     | Missing district scoping on evaluation INSERT/UP |
| SEC-14-03  | MEDIUM   | DB: compliance_rules    | Global UNIQUE rule_code blocks multi-versioning  |
| SEC-14-04  | MEDIUM   | DB: rules guard trigger | Deadline & grace mutable on active rules         |
| SEC-14-05  | LOW      | DB: rules scoping       | Programme Manager can target unassigned project  |
| SEC-14-06  | LOW      | Service: compliance     | Tour report query crash with multiple tours      |
| SEC-14-07  | INFO     | Architecture            | Evaluation classification computed client-side   |
+----------------------------------------------------------------------------------------------------+
```

### Detailed Findings

#### Finding SEC-14-01: Missing `trg_delivery_attempt_guard` and Audit Trigger on `notification_delivery_attempts`
- **Severity:** MEDIUM
- **Affected File:** `supabase/migrations/20261109000002_phase14_compliance_and_notifications.sql`
- **Failure Mode:** Implementation documentation stated that `trg_delivery_attempt_guard` was deployed to enforce an upper bound of 5 delivery attempts and transition to `EXHAUSTED`. However, the migration contains neither this trigger nor an audit trigger on `notification_delivery_attempts`. Table constraint only verifies `attempt_number >= 1`.
- **Impact:** Rogue or runaway background retry loops can write unbounded attempt numbers into the database without restriction.
- **Remediation:** Add `CHECK (attempt_number <= 5)` and attach trigger `fn_notification_delivery_attempt_guard` to enforce `EXHAUSTED` state and audit logging.
- **Blocks Production?** Yes.

---

#### Finding SEC-14-02: Missing Geographic Scoping on `compliance_evaluations` INSERT and UPDATE Policies
- **Severity:** HIGH
- **Affected File:** `supabase/migrations/20261109000002_phase14_compliance_and_notifications.sql` (lines 664–683)
- **Failure Mode:** RLS policy `Compliance evaluations insert policy` and `Compliance evaluations update policy` check only `public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')` without verifying whether the target employee is within the District Manager's geographic assignment.
- **Abuse Scenario:** A District Manager assigned to Dahod can issue direct Supabase REST API requests to create or alter evaluation records for employees in Surat or Ahmedabad.
- **Impact:** Cross-district managerial data tampering.
- **Remediation:** Update `WITH CHECK` clauses for `DISTRICT_MANAGER` to require:
  ```sql
  OR (
      public.get_auth_user_role() = 'DISTRICT_MANAGER'
      AND EXISTS (
          SELECT 1 FROM public.employees e
          WHERE e.id = compliance_evaluations.employee_id
            AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
      )
  )
  ```
- **Blocks Production?** Yes.

---

#### Finding SEC-14-03: Global `UNIQUE (rule_code)` Constraint Precludes Semantic Multi-Versioning
- **Severity:** MEDIUM
- **Affected File:** `supabase/migrations/20261109000002_phase14_compliance_and_notifications.sql` (line 23)
- **Failure Mode:** Column `rule_code` has a table-level `UNIQUE` constraint. Creating a new version of an existing rule with `rule_code = 'RULE-ATT-DAILY', version = 2` is rejected by PostgreSQL.
- **Impact:** System administrators are forced to create disjoint rule codes (e.g., `RULE-ATT-DAILY-V2`), breaking historical continuous metrics across rule versions.
- **Remediation:** In a forward migration, drop the single-column unique constraint and add `UNIQUE (rule_code, version)`.
- **Blocks Production?** No (workaround: distinct rule codes), but blocks clean version lifecycle.

---

#### Finding SEC-14-04: Non-Structural Deadline and Grace Parameters on Active Rules are Not Protected by Immutability Trigger
- **Severity:** MEDIUM
- **Affected File:** `supabase/migrations/20261109000002_phase14_compliance_and_notifications.sql` (lines 287–296)
- **Failure Mode:** Function `fn_protect_compliance_rules` checks only `rule_code`, `submission_type`, `frequency`, and `version` on active rules. It omits `deadline_time`, `grace_period_hours`, and `deadline_days_after_period`.
- **Abuse Scenario:** A manager can silently shrink a grace period from 12 hours to 0 hours on an active rule, causing subordinate employees to become abruptly overdue without a version change or audit review.
- **Remediation:** Include `deadline_time`, `grace_period_hours`, and `deadline_days_after_period` in the immutability trigger guard.
- **Blocks Production?** Yes.

---

#### Finding SEC-14-05: Missing Project Scoping in Rule Creation for Programme Managers
- **Severity:** LOW
- **Affected File:** `supabase/migrations/20261109000002_phase14_compliance_and_notifications.sql` (lines 262–266)
- **Failure Mode:** Trigger `fn_protect_compliance_rules` allows `PROGRAMME_MANAGER` to create rules without checking whether `target_project_id` belongs to `get_auth_user_project_ids()`.
- **Impact:** Cross-project rule injection by project managers.
- **Remediation:** Validate `target_project_id = ANY(get_auth_user_project_ids())` when role is `PROGRAMME_MANAGER`.
- **Blocks Production?** No.

---

#### Finding SEC-14-06: Potential Service Crash and Incorrect Historical Matching in Tour Report Evaluation
- **Severity:** LOW
- **Affected File:** `src/lib/services/complianceService.ts` (lines 529–536)
- **Failure Mode:** The tour report evaluation query uses `.lte("end_date", periodEnd)` and `.maybeSingle()`. If an employee has multiple completed tours, PostgREST throws an error on `.maybeSingle()`. Additionally, omitting `.gte("end_date", periodStart)` links old tours from prior months.
- **Impact:** Evaluation crash on employees with multiple tours.
- **Remediation:** Restrict query with `.gte("end_date", periodStart)` and evaluate itemized tour proposals.
- **Blocks Production?** No.

---

#### Finding SEC-14-07: Evaluation Classification Computed Exclusively in Client-Side Code
- **Severity:** INFORMATIONAL
- **Affected File:** `src/lib/services/complianceService.ts`
- **Failure Mode:** Compliance evaluations are calculated in Next.js TypeScript code rather than in a PostgreSQL stored procedure. While employees cannot write to evaluations, any authenticated manager with INSERT privileges can submit arbitrary evaluation classifications directly to the database.
- **Recommendation:** Implement a database function or scheduled Supabase Edge Function to compute compliance classifications server-side directly from source tables.
- **Blocks Production?** No.

---

## 11. Required Remediation Order (Phase 14.1)

To clear the production gate, the following forward-only remediation migration (`20261109000003_phase14_1_compliance_and_notifications_hardening.sql`) must be applied:

1. **Step 1 (Remediate SEC-14-02):**
   Update `Compliance evaluations insert policy` and `Compliance evaluations update policy` to enforce geographic scoping for `DISTRICT_MANAGER`.
2. **Step 2 (Remediate SEC-14-01):**
   Add `CHECK (attempt_number <= 5)` to `notification_delivery_attempts`, implement trigger `fn_notification_delivery_attempt_guard`, and attach audit trigger `trg_audit_notification_delivery_attempts`.
3. **Step 3 (Remediate SEC-14-04 & SEC-14-05):**
   Update `fn_protect_compliance_rules` to prevent direct mutation of `deadline_time`, `grace_period_hours`, and `deadline_days_after_period` on active rules, and enforce project assignment on `target_project_id` for Programme Managers.
4. **Step 4 (Remediate SEC-14-03):**
   Alter `compliance_rules` constraint from `UNIQUE (rule_code)` to `UNIQUE (rule_code, version)`.
5. **Step 5 (Remediate SEC-14-06):**
   Fix `tour_plans` query in `complianceService.ts` to include `.gte("end_date", periodStart)`.
6. **Step 6 (Add Regression Tests):**
   Add negative integration tests verifying foreign-district evaluation rejection and active rule parameter immutability.

---

## 12. Hosted Staging Verification Requirements

Prior to production deployment, the following manual and integration checks must be executed against a real hosted Supabase staging instance:
1. **Real PostgREST JWT Authentication:** Verify that Supabase Auth JWT claims (`sub`, `role`) trigger the correct RLS policies for all 7 account types.
2. **Storage Bucket Isolation:** Verify that notifications cannot access HR document files or private attachments.
3. **External Notification Disabling:** Verify that hosted environment variables `ENABLE_EMAIL_NOTIFICATIONS` and `ENABLE_SMS_NOTIFICATIONS` remain `false`.
4. **pg_cron / Edge Function Automation:** Test scheduled execution of compliance evaluations without browser session dependencies.

---

## 13. Outstanding BAIF Policy Decisions Requiring Sign-Off

As documented in `docs/phase-14-policy-decisions.md`, five operational decisions remain pending client stakeholder confirmation:
1. **Exemption Delegation Authority:** Confirmation whether Block Managers may approve short-duration exemptions or if District Manager remains the strict minimum.
2. **Escalation Thresholds:** Approval of the tiered escalation model ($T_0$ employee, $T_0+24\text{h}$ Block Manager, $T_0+72\text{h}$ District Manager).
3. **External Provider Selection & DLT Registration:** Formal vendor selection (AWS SES vs SMTP, Indian telecom DLT gateway) before enabling email or SMS.
4. **Gazetted Holiday Calendar:** Integration of organizational non-working days into the daily compliance evaluation query.
5. **Evaluation Scheduler:** Selection of hosted cron execution mechanism (Supabase Scheduled Edge Function vs `pg_cron`).

---

## 14. Final Verdict & Gate Status

```
================================================================================
INDEPENDENT SECURITY AUDIT VERDICT: ACCEPT WITH CONDITIONS
================================================================================
Phase 14 Core Implementation:      ACCEPTED (Architecturally Sound)
Production Deployment Status:      STRICTLY GATED (BLOCKED)
Phase 15 Commencement Status:      STRICTLY GATED (BLOCKED)
================================================================================
```

### Directives:
1. **Phase 15 MAY NOT BEGIN** until Phase 14.1 security remediation is implemented, verified, and re-audited.
2. **Production deployment is STRICTLY PROHIBITED** until Findings SEC-14-01, SEC-14-02, and SEC-14-04 are resolved and client policy decisions 1–5 are formally signed off.

