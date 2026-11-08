# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Phase 14.1 — Independent Security Re-Audit & Technical Verification Report

**Document Reference:** `docs/phase-14-1-independent-re-audit.md`  
**Review Mode:** STRICT READ-ONLY INDEPENDENT AUDIT  
**Auditor / Reviewer:** Independent Principal Application Security Engineer & PostgreSQL/Supabase Security Auditor  
**Date:** November 9, 2026  
**Target Module:** Phase 14.1 — Security Remediation & Data Integrity Hardening (HR Compliance & Notifications)  
**Baseline Commit:** `0235f96` (*feat(phase14): implement HR compliance monitoring, rule engine, in-app notifications, and independent security review*)  
**Forward Migration Under Audit:** `supabase/migrations/20261109000003_phase14_1_security_hardening.sql` (Migration 23)  
**Consolidated Schema Under Audit:** `supabase/live_database_setup.sql`  
**Dedicated Test Suite:** `tests/phase14-1-security-hardening-integration.test.mjs`  
**Overall Verdict:** **ACCEPT WITH CONDITIONS — CONDITIONAL GO FOR PHASE 15 COMMENCEMENT**  

---

## 1. Executive Summary & Audit Verdict

An independent, rigorous re-audit of the Phase 14.1 security remediation was conducted. This audit independently examined the forward-only migration (Migration 23), database constraints, triggers, functions, Row Level Security (RLS) policies, application service layer logic, and automated test suites.

### Final Audit Verdict: **ACCEPT WITH CONDITIONS**
### Phase 15 Commencement Gate: **CONDITIONAL GO**
### Production Deployment Gate: **STRICTLY GATED (BLOCKED)**

The re-audit confirms that all seven (7) security and data-integrity findings identified in [`docs/phase-14-independent-security-review.md`](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/phase-14-independent-security-review.md) have been remediated at the database engine level and application layer. The remediation introduces zero breaking changes, strictly preserves historical migrations 1 through 22, avoids database resets or table drops, and reinforces the established seven-role authorization model.

```
================================================================================
PHASE 14.1 INDEPENDENT RE-AUDIT VERDICT MATRIX
================================================================================
Finding SEC-14-01 (Delivery Attempt State Machine & Retry Ceiling):    VERIFIED REMEDIATED
Finding SEC-14-02 (Compliance Evaluation INSERT & UPDATE Scoping):      VERIFIED REMEDIATED
Finding SEC-14-03 (Rule Version Uniqueness & Single Active Version):    VERIFIED REMEDIATED
Finding SEC-14-04 (Active Rule Parameter & Lifecycle Immutability):     VERIFIED REMEDIATED
Finding SEC-14-05 (Programme Manager Rule Project Scoping):             VERIFIED REMEDIATED
Finding SEC-14-06 (Multiple Tour Report Query Stability & Bounding):    VERIFIED REMEDIATED
Finding SEC-14-07 (Trusted Server Evaluation & Anti-Forgery Guards):    VERIFIED REMEDIATED
--------------------------------------------------------------------------------
Phase 15 Local Development Commencement:                               CONDITIONAL GO
Production Release & External Provider Enablement:                      STRICTLY GATED
================================================================================
```

---

## 2. Git Baseline, Working-Tree State & Mandatory Preservation Audit

### 2.1 Git Repository State
* **Current Git Branch:** `main`
* **Current HEAD Commit:** `0235f964032d880be0efdfdffad4f39c148c3ae0`
* **Working Tree Inspection:**
  - Modified files: `docs/phase-14-compliance-rule-catalog.md`, `docs/phase-14-notification-architecture.md`, `package.json`, `src/lib/services/complianceService.ts`, `src/lib/services/notificationService.ts`, `supabase/live_database_setup.sql`, `tests/staging-database-integration.test.mjs`.
  - Untracked files: `docs/phase-14-1-remediation-report.md`, `docs/phase-14-1-test-and-verification-report.md`, `supabase/migrations/20261109000003_phase14_1_security_hardening.sql`, `tests/phase14-1-security-hardening-integration.test.mjs`.

### 2.2 Preservation Rules Verification
1. **Historical Migration Immutability:** Historical migrations 1 through 22 (`20261023000001_initial_schema.sql` through `20261109000002_phase14_compliance_and_notifications.sql`) were inspected via Git diff; **zero bytes have been modified, renamed, or deleted**.
2. **Forward-Only Migration:** All database changes are encapsulated in `supabase/migrations/20261109000003_phase14_1_security_hardening.sql` (Migration 23).
3. **No Database Reset / Dropped Tables:** No `DROP TABLE`, `TRUNCATE`, or database reset statements exist in Migration 23 or live setup scripts. Existing rows and historical evaluations remain preserved.
4. **No RLS Weakening:** RLS policies on `compliance_evaluations`, `compliance_rules`, and `notification_delivery_attempts` were strengthened with explicit geographic (`home_district_id`, `home_block_id`) and project (`get_auth_user_project_ids()`) boundaries.
5. **Secret Isolation:** Inspection of Migration 23, services, and client code confirmed that the Supabase `service_role` key and external provider API tokens are never exposed to client-side code.
6. **External Channels Disabled:** `ExternalNotificationClient` enforces `isChannelEnabled = false` for both Email and SMS by default. No external API endpoints are invoked.

---

## 3. Independent Re-Audit: Finding-by-Finding Analysis

### 3.1 SEC-14-01: Notification Delivery-Attempt State Machine & Retry Ceiling
* **Original Vulnerability:**
  1. `notification_delivery_attempts` table lacked a database check constraint capping retry attempts, permitting unbounded retry spamming beyond the documented 5-attempt ceiling.
  2. The table lacked an automated audit logging trigger (`trg_audit_notification_delivery_attempts`), leaving attempt modifications unrecorded.
  3. Once confirmed as `DELIVERED`, attempts could be degraded back to `FAILED` or `PENDING` by managerial accounts.
  4. Reaching attempt 5 did not deterministically transition the attempt to terminal `EXHAUSTED` with `next_retry_at = NULL`.
  5. `error_message` lacked redaction for sensitive credentials, creating a risk of leaking API tokens or passwords in database logs.
* **Remediation Inspection:**
  - **SQL File:** `supabase/migrations/20261109000003_phase14_1_security_hardening.sql` (lines 23–227).
  - **Database Objects:**
    - `CONSTRAINT chk_attempt_number CHECK (attempt_number >= 1 AND attempt_number <= 5)` on `public.notification_delivery_attempts`.
    - Function `public.fn_notification_delivery_attempt_guard()` attached as `BEFORE INSERT OR UPDATE OR DELETE ON public.notification_delivery_attempts`.
    - Trigger `trg_audit_notification_delivery_attempts AFTER INSERT OR UPDATE OR DELETE ON public.notification_delivery_attempts FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log()`.
    - Restructured RLS policies for `SELECT`, `INSERT`, `UPDATE`, and `DELETE`.
  - **Enforcement Mechanisms:**
    - Rejects `attempt_number < 1` or `> 5` at constraint level (`SQLSTATE 23514`).
    - Ordinary employees blocked from inserting/updating delivery attempts (`SQLSTATE 42501`).
    - District Managers restricted to recipients residing in their authorized district.
    - Status `DELIVERED` locked against degradation to `FAILED`, `PENDING`, or `RETRY_SCHEDULED`.
    - Attempt 5 failures auto-transition to `EXHAUSTED` and clear `next_retry_at` to `NULL`. Resuming retries from `EXHAUSTED` is rejected (`SQLSTATE 42501`).
    - Automated regex redaction in `NEW.error_message` replacing `Bearer <token>` with `[REDACTED_TOKEN]` and `password=<pwd>` with `password=[REDACTED]`.
    - Audit trigger records every insertion/update/deletion into `public.system_activity_logs`.
  - **Application Service:**
    - `src/lib/services/notificationService.ts` updated with `MAX_DELIVERY_ATTEMPTS = 5` and bounded retry schedule.
  - **Supporting Test Cases:**
    - `tests/phase14-1-security-hardening-integration.test.mjs` Tests 2.1, 2.2, 2.3, 2.4, 2.5, and 2.6.
  - **Remaining Risk:** Low. Super Admin retains administrative maintenance access. Concurrent race condition edge cases are mitigated by `idempotency_key` on parent `notifications`.
  - **Status:** **VERIFIED REMEDIATED**.

---

### 3.2 SEC-14-02: Compliance Evaluation Geographic & Project Scope
* **Original Vulnerability:**
  `compliance_evaluations` RLS policies for `INSERT` and `UPDATE` allowed any `DISTRICT_MANAGER` or `PROGRAMME_MANAGER` to insert or update evaluations for any employee, regardless of whether the employee was assigned to their district or project.
* **Remediation Inspection:**
  - **SQL File:** `supabase/migrations/20261109000003_phase14_1_security_hardening.sql` (lines 235–440).
  - **Database Objects:**
    - Policy `"Compliance evaluations insert policy"` on `public.compliance_evaluations` (`WITH CHECK`).
    - Policy `"Compliance evaluations update policy"` on `public.compliance_evaluations` (`USING` and `WITH CHECK`).
    - Function `public.fn_compliance_evaluation_guard()` attached as `BEFORE INSERT OR UPDATE OR DELETE ON public.compliance_evaluations`.
  - **Enforcement Mechanisms:**
    - `DISTRICT_MANAGER` scoped to subordinates reporting to them or employees residing in `ANY(get_auth_user_district_ids())`.
    - `PROGRAMME_MANAGER` scoped to employees mapped to `ANY(get_auth_user_project_ids())`.
    - `BLOCK_MANAGER` scoped to employees in `ANY(get_auth_user_block_ids())`.
    - Trigger `fn_compliance_evaluation_guard` performs secondary defensive checks on `NEW.employee_id`, raising `SQLSTATE 42501` on scope mismatch.
    - Evaluated rule and employee associations are frozen (`NEW.employee_id != OLD.employee_id OR NEW.rule_id != OLD.rule_id` rejected with `42501`).
    - Physical deletion restricted exclusively to `SUPER_ADMIN`.
  - **Supporting Test Cases:**
    - `tests/phase14-1-security-hardening-integration.test.mjs` Tests 3.1, 3.2, 3.3, and 3.4.
  - **Remaining Risk:** Negligible. Scoping is doubly enforced by both PostgreSQL RLS (`WITH CHECK`/`USING`) and PL/pgSQL procedural trigger guard.
  - **Status:** **VERIFIED REMEDIATED**.

---

### 3.3 SEC-14-03: Rule Version Uniqueness & Single Active Version Invariant
* **Original Vulnerability:**
  Table `compliance_rules` enforced a single-column global `UNIQUE (rule_code)` constraint, causing version 2 rule creation to fail with `SQLSTATE 23505`. Dropping the constraint without replacement would have permitted multiple versions of the same rule to become `ACTIVE` simultaneously.
* **Remediation Inspection:**
  - **SQL File:** `supabase/migrations/20261109000003_phase14_1_security_hardening.sql` (lines 445–463).
  - **Database Objects:**
    - Dropped `compliance_rules_rule_code_key`.
    - Added composite constraint `CONSTRAINT uq_compliance_rules_code_version UNIQUE (rule_code, version)`.
    - Added partial unique index `CREATE UNIQUE INDEX uq_compliance_rules_active_version ON public.compliance_rules(rule_code) WHERE status = 'ACTIVE'`.
    - Trigger `fn_protect_compliance_rules` auto-retires previous active version upon new version activation.
  - **Application Service:**
    - `src/lib/services/complianceService.ts`: Method `createRuleVersion(parentRuleId, updates)` increments `version` and creates a `DRAFT` rule with inherited parameters.
  - **Supporting Test Cases:**
    - `tests/phase14-1-security-hardening-integration.test.mjs` Tests 4.1 and 4.2.
  - **Remaining Risk:** None. The partial unique index guarantees that at most one version per rule code can be active at any given moment.
  - **Status:** **VERIFIED REMEDIATED**.

---

### 3.4 SEC-14-04: Active Rule Parameter Immutability & Lifecycle Transitions
* **Original Vulnerability:**
  Trigger `fn_protect_compliance_rules` checked only `rule_code`, `submission_type`, and `frequency`. Key evaluation parameters like `deadline_time`, `grace_period_hours`, `deadline_days_after_period`, and `target_role` could be mutated on an `ACTIVE` rule, retroactively shifting evaluation deadlines and invalidating historical compliance audits.
* **Remediation Inspection:**
  - **SQL File:** `supabase/migrations/20261109000003_phase14_1_security_hardening.sql` (lines 542–575).
  - **Database Objects:**
    - Trigger function `public.fn_protect_compliance_rules()`.
  - **Enforcement Mechanisms:**
    - Freezes all evaluation-affecting parameters on `APPROVED` or `ACTIVE` rules: `deadline_time`, `grace_period_hours`, `deadline_days_after_period`, `target_role`, `target_project_id`, `target_district_id`, `target_block_id`, `effective_from`.
    - Mutating any of these parameters raises `SQLSTATE 42501` (*"Security Invariant Violation: Approved and active compliance rules cannot have structural or evaluation parameters altered. Create a new version instead"*).
    - Prevents demoting `APPROVED` or `ACTIVE` rules to `DRAFT` (`SQLSTATE 42501`).
    - Prevents directly reactivating `RETIRED` rules (`SQLSTATE 42501`).
  - **Supporting Test Cases:**
    - `tests/phase14-1-security-hardening-integration.test.mjs` Tests 5.1, 5.2, and 5.3.
  - **Remaining Risk:** None. Structural or evaluation parameters must be altered via new version creation.
  - **Status:** **VERIFIED REMEDIATED**.

---

### 3.5 SEC-14-05: Programme Manager Rule Project Scoping
* **Original Vulnerability:**
  Programme Managers could author universal rules (`target_project_id IS NULL`) or rules targeting arbitrary projects outside their assignment.
* **Remediation Inspection:**
  - **SQL File:** `supabase/migrations/20261109000003_phase14_1_security_hardening.sql` (lines 493–540, 600–630).
  - **Database Objects:**
    - Trigger `fn_protect_compliance_rules` on `INSERT` and `UPDATE`.
    - RLS policies `"Compliance rules insert policy"` and `"Compliance rules update policy"`.
  - **Enforcement Mechanisms:**
    - Rejects `target_project_id IS NULL` for `PROGRAMME_MANAGER` with `SQLSTATE 42501` (*"Programme Manager must specify a target_project_id within their assigned project scope"*).
    - Requires `target_project_id = ANY(public.get_auth_user_project_ids())` on both `INSERT` and `UPDATE`.
    - Universal rules are restricted exclusively to `SUPER_ADMIN` and `STATE_MANAGER`.
  - **Supporting Test Cases:**
    - `tests/phase14-1-security-hardening-integration.test.mjs` Tests 6.1, 6.2, and 6.3.
  - **Remaining Risk:** None. Project authorization helpers `get_auth_user_project_ids()` resolve directly from `employee_project_mappings`.
  - **Status:** **VERIFIED REMEDIATED**.

---

### 3.6 SEC-14-06: Multiple Tour Report Query Stability & Reporting Period Bounding
* **Original Vulnerability:**
  When evaluating compliance for `TOUR_REPORT`, `complianceService.ts` queried `tour_plans` with `.maybeSingle()`. When an employee completed multiple field tours in a reporting period, `.maybeSingle()` threw a runtime exception, crashing evaluation execution. Furthermore, omitting `.gte("end_date", periodStart)` erroneously matched prior periods.
* **Remediation Inspection:**
  - **Files:**
    - `src/lib/services/complianceService.ts` (lines 616–668).
    - `supabase/migrations/20261109000003_phase14_1_security_hardening.sql` (lines 835–885).
  - **Enforcement Mechanisms:**
    - Bounded query: `end_date >= periodStart AND end_date <= periodEnd`.
    - Accurately counts approved completed tours (`totalTours`) and submitted reports (`reportedTours`).
    - If 0 completed tours: classified as `NOT_APPLICABLE`.
    - If all tours have filed reports: classified as `COMPLIANT`.
    - If any tour is missing report: classified as `OVERDUE` (or `PENDING_EVALUATION` if within grace period) with itemized explanation of the unfiled tour.
    - Database function `fn_evaluate_compliance` resolves authoritative source record via `ORDER BY tr.created_at DESC LIMIT 1`, eliminating PostgreSQL `max(uuid)` type errors.
  - **Supporting Test Cases:**
    - `tests/phase14-1-security-hardening-integration.test.mjs` Tests 7.1, 7.2, and 7.3.
  - **Remaining Risk:** None. Multi-tour reporting handles 0, 1, and N tours deterministically.
  - **Status:** **VERIFIED REMEDIATED**.

---

### 3.7 SEC-14-07: Trusted Server Evaluation & Anti-Forgery
* **Original Vulnerability:**
  Compliance evaluations were computed exclusively on the client (Next.js service layer). Any user with `INSERT` privileges on `compliance_evaluations` could forge evaluations, marking themselves or subordinates `COMPLIANT` without any corresponding source records or approved exemptions.
* **Remediation Inspection:**
  - **SQL File:** `supabase/migrations/20261109000003_phase14_1_security_hardening.sql` (lines 416–421, 642–955).
  - **Database Objects:**
    - Function `public.fn_evaluate_compliance(p_rule_id UUID, p_employee_id UUID, p_period_start DATE, p_period_end DATE) RETURNS public.compliance_evaluations`.
    - Anti-forgery check in trigger `fn_compliance_evaluation_guard`.
  - **Enforcement Mechanisms:**
    - `fn_evaluate_compliance` defined as `LANGUAGE plpgsql SECURITY DEFINER SET search_path = public`.
    - `REVOKE EXECUTE ON FUNCTION public.fn_evaluate_compliance FROM PUBLIC, anon; GRANT EXECUTE TO authenticated;`.
    - Rigorous caller authorization check: caller must be Super Admin, the employee themselves, State Manager, project-mapped PM, district-mapped DM, or block-mapped BM.
    - Authoritative server-side inspection of source tables (`attendance_records`, `daily_activities`, `work_plans`, `tour_plans`/`tour_reports`) and active `compliance_exemptions`.
    - Anti-forgery guard in trigger `fn_compliance_evaluation_guard`:
      ```sql
      IF NEW.classification = 'COMPLIANT' AND NEW.source_record_id IS NULL AND NEW.exemption_id IS NULL THEN
          RAISE EXCEPTION 'Security Invariant Violation: Compliance evaluation cannot be marked COMPLIANT without authoritative source record or exemption'
              USING ERRCODE = '42501';
      END IF;
      ```
    - Client service `complianceService.ts` invokes RPC `fn_evaluate_compliance` and enforces companion client-side validation guard in `upsertEvaluation`.
  - **Supporting Test Cases:**
    - `tests/phase14-1-security-hardening-integration.test.mjs` Tests 8.1, 8.2, and 8.3.
  - **Remaining Risk:** Low. Direct client inserts of forged `COMPLIANT` statuses are rejected at the trigger boundary.
  - **Status:** **VERIFIED REMEDIATED**.

---

## 4. Test Authenticity, Environment & Coverage Analysis

### 4.1 Test Execution Environment
The automated test suites execute under the Node.js native test runner (`node:test`) utilizing `@electric-sql/pglite` (v0.2.17).

| Evaluation Aspect | Environment Reality | Security / Audit Implications |
| :--- | :--- | :--- |
| **Engine Architecture** | In-process WebAssembly compilation of authentic PostgreSQL 16. | Real SQL parser, planner, executor, constraints, RLS policies, PL/pgSQL triggers, and transaction management are executed. |
| **Authentication Emulation** | Transaction-local settings (`SET LOCAL ROLE authenticated; SET LOCAL "request.jwt.claim.sub" = '...';`). | Accurately tests PostgreSQL RLS and trigger functions relying on `auth.uid()`, `get_auth_user_role()`, and geographic mappings. |
| **Hosted Cloud Difference** | Local in-process execution does NOT hit hosted Supabase PostgREST, hosted Storage API, or cloud edge proxies. | **Empirical test results reflect local database behavior.** Cloud network latency, edge authorization, and cloud service quotas remain unverified in local tests. |
| **External Channel Suppression** | `ExternalNotificationClient` suppresses external dispatches when flags are false. | Validates that development and test executions never leak data or contact external gateways. |

### 4.2 Test Suite Execution Results
The complete regression test suite was executed:
- **Command:** `npm test`
- **Result:** **318 / 318 tests passing (100% pass rate) across 18 test suites in 15.35 seconds**.
- **Dedicated Phase 14.1 Suite:** `npm run test:compliance:hardening` executes 27 comprehensive tests verifying all 7 findings in 1.02 seconds.

### 4.3 Uncovered Critical Paths & Edge Scenarios
1. **High-Concurrency Delivery Attempt Insertion:** Under high-concurrency race conditions, two worker processes attempting to insert a retry for the same notification channel could theoretically collide. While `idempotency_key` protects parent notifications, a composite unique constraint `UNIQUE (notification_id, channel, attempt_number)` could further reinforce concurrency isolation in Phase 15.
2. **Scheduled Cron Orchestration:** Scheduled execution of `fn_evaluate_compliance` currently relies on service-layer triggering or test scripts. Automated background scheduling via `pg_cron` or Supabase Edge Functions requires hosted cloud configuration.

---

## 5. Migration & Schema Integrity Audit

1. **Forward-Only Lineage:** Migration 23 (`20261109000003_phase14_1_security_hardening.sql`) is forward-only. It modifies constraints and replaces functions using idempotent PostgreSQL DDL (`DROP CONSTRAINT IF EXISTS`, `CREATE OR REPLACE FUNCTION`, `DROP POLICY IF EXISTS`).
2. **Cumulative Schema Synchronization:** `supabase/live_database_setup.sql` incorporates Migration 23 in its entirety (lines 9326 to 10298) immediately following Migration 22.
3. **Sequential Staging Bootstrap:** `tests/staging-database-integration.test.mjs` applies all 23 migrations sequentially from disk against a clean database engine, passing all 15 staging integration tests in 1.01s.
4. **Zero Secret Exposure:** Source code and migration inspection confirmed zero hardcoded API keys, Supabase service-role keys, or provider secrets.

---

## 6. Hosted Staging Verification Requirements (Pre-Production Release)

Before promoting Phase 14 / 14.1 to a production deployment, the following verification steps must be executed against a real hosted Supabase staging instance:
1. **Migration 23 Application:** Execute `supabase/migrations/20261109000003_phase14_1_security_hardening.sql` via Supabase CLI or GitHub Actions CI/CD.
2. **PostgREST JWT Scope Verification:** Verify that PostgREST queries with actual Supabase Auth JWT tokens enforce the hardened RLS policies on `compliance_evaluations` and `notification_delivery_attempts`.
3. **External Gateway Isolation:** Confirm that hosted Supabase environment variables `ENABLE_EMAIL_NOTIFICATIONS` and `ENABLE_SMS_NOTIFICATIONS` remain `false`.
4. **Database Reset Prohibition:** Enforce that production and staging databases are never reset, truncated, or dropped.

---

## 7. Outstanding BAIF Policy Decisions (Non-Blocking for Phase 15 Development)

Five operational policy decisions documented in [`docs/phase-14-policy-decisions.md`](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/phase-14-policy-decisions.md) remain pending client stakeholder confirmation:
1. **Exemption Delegation Authority:** Confirmation whether Block Managers may approve short-duration exemptions.
2. **Escalation Notification Thresholds:** Approval of the tiered escalation model ($T_0, T_0+24\text{h}, T_0+72\text{h}$).
3. **External Provider Selection & DLT Registration:** Vendor selection (AWS SES, Indian telecom DLT gateway) prior to enabling external notifications.
4. **Gazetted Holiday Calendar Integration:** Integration of official holiday schedules into daily compliance evaluation logic.
5. **Evaluation Scheduler Architecture:** Selection of hosted scheduler mechanism (`pg_cron` vs Supabase Scheduled Edge Function).

These decisions do NOT block Phase 15 development because Phase 15 focuses on reporting, analytics, exports, and executive dashboards. However, they remain mandatory prerequisites for production release.

---

## 8. Final Decision & Phase 15 Readiness Gate

### Overall Verdict: **ACCEPT WITH CONDITIONS**
### Phase 15 Development Gate: **CONDITIONAL GO**
### Production Release Gate: **STRICTLY GATED (BLOCKED)**

#### Conditions for Phase 15 Development:
1. **Commit & Push:** Commit Phase 14.1 remediation changes and audit documentation to Git on branch `main` and push to remote.
2. **Preserve External Notification Suppression:** External email and SMS providers must remain disabled during Phase 15.
3. **Read-Only Consumption:** Phase 15 reporting and analytics modules must consume compliance evaluation and notification data using established role-scoping helpers (`get_auth_user_district_ids`, `get_auth_user_project_ids`).
4. **Hosted Staging Gate:** Migration 23 must be deployed to hosted Supabase staging prior to any production cutover.

Phase 15 development may proceed immediately upon satisfying Condition 1.

