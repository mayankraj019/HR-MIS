# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
## Phase 14.1 — Security Remediation & Data Integrity Hardening Report

**Document Reference:** `docs/phase-14-1-remediation-report.md`  
**Phase:** Phase 14.1 — Forward-Only Database Security Remediation  
**Module:** HR Compliance Monitoring and Multi-Channel Notifications  
**Architect / Security Engineer:** Senior PostgreSQL / Supabase Security Architect  
**Date:** November 2026  
**Baseline Commit:** `0235f96` (*docs(phase14): publish independent security and data integrity review*)  
**Target Migration:** `supabase/migrations/20261109000003_phase14_1_security_hardening.sql` (Migration 23)  
**Consolidated Schema:** `supabase/live_database_setup.sql`  
**Status:** **PASS WITH CONDITIONS — LOCAL HARDENING COMPLETE, HOSTED STAGING/PRODUCTION GATES REMAIN BLOCKED**  

---

### 1. Executive Summary & Remediation Scope

Phase 14.1 provides forward-only database security remediation, role-scoping enforcement, immutable state machines, and data-integrity hardening for the **HR Compliance Monitoring and Notifications** module.

This phase resolves all seven vulnerabilities and data integrity risks identified in the independent security review ([`docs/phase-14-independent-security-review.md`](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/phase-14-independent-security-review.md)). In adherence to the strict governance mandates of the project, all remediations were implemented forward-only via Migration 23 (`20261109000003_phase14_1_security_hardening.sql`) without rewriting historical migrations 1 through 22, resetting the database, weakening RLS, or exposing privileged keys.

#### Summary of Remediation Status

| Finding ID | Severity | Category | Description | Status |
| :---: | :---: | :--- | :--- | :---: |
| **SEC-14-01** | **HIGH** | Delivery Integrity & State Machine | Unbounded Delivery Retries, Unaudited Mutations & Incomplete State Lock on Attempts | **RESOLVED** |
| **SEC-14-02** | **HIGH** | Authorization Bypass / Data Integrity | Missing Geographic & Project Scoping on Compliance Evaluation INSERT and UPDATE | **RESOLVED** |
| **SEC-14-03** | **MEDIUM** | Data Integrity & Versioning | Multi-Version Rule Collision via Single-Column Global `UNIQUE (rule_code)` | **RESOLVED** |
| **SEC-14-04** | **MEDIUM** | Invariant Circumvention | Active Rule Immutability Bypass on Deadline, Grace Period & Lifecycle Transitions | **RESOLVED** |
| **SEC-14-05** | **MEDIUM** | Scope Escalation | Programme Manager Able to Create Universal Rules or Target Unassigned Projects | **RESOLVED** |
| **SEC-14-06** | **MEDIUM** | Query Fragility / Engine Crash | Single-Row Query Crash on Multiple Completed Tours During Reporting Period | **RESOLVED** |
| **SEC-14-07** | **HIGH** | Anti-Forgery & Decision Authority | Direct Client Evaluation Forgery Risk & Absence of Trusted Server Execution Path | **RESOLVED** |

---

### 2. Mandatory Preservation Invariants & Git Baseline

* **Starting HEAD Commit:** `0235f96`
* **Active Git Branch:** `main`
* **Historical Migration Preservation:** Historical migrations 1 through 22 (`20261023000001_initial_schema.sql` through `20261109000002_phase14_compliance_and_notifications.sql`) remain completely unmodified.
* **Forward-Only Migration:** Created `supabase/migrations/20261109000003_phase14_1_security_hardening.sql` (Migration 23) and consolidated into `supabase/live_database_setup.sql`.
* **Database State:** Verified locally in authentic PostgreSQL 16 engine (PGlite v0.2.17). Zero migrations were applied to hosted Supabase, and no cloud/device bypasses were simulated.
* **Seven-Role Authorization Hierarchy:** Preserved (`SUPER_ADMIN`, `PROGRAMME_MANAGER`, `STATE_MANAGER`, `DISTRICT_MANAGER`, `BLOCK_MANAGER`, `MIS_MANAGER`, `EMPLOYEE`).

---

### 3. Finding-by-Finding Remediation Analysis & Implementation

#### 3.1 SEC-14-01: Notification Delivery Attempts Hardening & Retry State Machine
* **Vulnerability Analysis:**
  1. `notification_delivery_attempts` lacked a database-level upper ceiling, permitting unbounded retries beyond the documented 5-attempt threshold.
  2. The table lacked an automated audit logging trigger (`trg_audit_notification_delivery_attempts`).
  3. Once confirmed as `DELIVERED`, attempts could be mutated back to `FAILED` or `PENDING` by managerial roles.
  4. Failed attempts reaching the 5-attempt ceiling did not deterministically enter a terminal `EXHAUSTED` state with `next_retry_at = NULL`.
  5. Error messages logged to `error_message` could inadvertently capture API tokens or credentials without redaction.
* **Technical Remediation:**
  1. Added check constraint `chk_attempt_number CHECK (attempt_number >= 1 AND attempt_number <= 5)`.
  2. Implemented trigger `fn_notification_delivery_attempt_guard` on `INSERT`, `UPDATE`, and `DELETE`:
     - Restricts ordinary employees from inserting or updating delivery attempts (`42501`).
     - Scopes District Managers so they can only manage attempts for employees within their geographic district.
     - Enforces state machine immutability: once `DELIVERED`, status cannot be degraded to `FAILED`, `PENDING`, or `RETRY_SCHEDULED`.
     - Automatically transitions attempt number 5 with `FAILED` or `RETRY_SCHEDULED` status to terminal `EXHAUSTED` and nullifies `next_retry_at`.
     - Prevents duplicate attempt recording if channel is already confirmed `DELIVERED`.
     - Sanitizes `error_message` against bearer tokens, passwords, and sensitive credentials via regex redaction.
     - Restricts `DELETE` operations exclusively to `SUPER_ADMIN`.
  3. Attached audit logging trigger `trg_audit_notification_delivery_attempts` invoking `fn_record_audit_log()` writing to `system_activity_logs`.
  4. Hardened RLS policies on `notification_delivery_attempts` for `SELECT`, `INSERT`, `UPDATE`, and `DELETE`.
  5. Updated client service `src/lib/services/notificationService.ts` to bound retries at `MAX_DELIVERY_ATTEMPTS = 5` and handle terminal `EXHAUSTED` states.

#### 3.2 SEC-14-02: Compliance Evaluations INSERT & UPDATE Scoping
* **Vulnerability Analysis:**
  The `compliance_evaluations` table RLS policies for `INSERT` and `UPDATE` permitted managers (e.g. `DISTRICT_MANAGER` or `PROGRAMME_MANAGER`) to insert or update evaluations without verifying geographic or project scoping against the evaluated employee.
* **Technical Remediation:**
  1. Replaced `Compliance evaluations insert policy` and `Compliance evaluations update policy`:
     - `STATE_MANAGER`: restricted to subordinates reporting to them or employees residing in their assigned states/districts.
     - `PROGRAMME_MANAGER`: restricted to employees mapped to their authorized projects via `ep.project_id = ANY(get_auth_user_project_ids())`.
     - `DISTRICT_MANAGER`: restricted to employees reporting to them or employees residing in their assigned districts (`e.home_district_id = ANY(get_auth_user_district_ids())`).
     - `BLOCK_MANAGER`: restricted to employees reporting to them or employees residing in their assigned blocks (`e.home_block_id = ANY(get_auth_user_block_ids())`).
  2. Hardened trigger `fn_compliance_evaluation_guard` to validate caller authorization and geographic/project scoping on `INSERT` and `UPDATE`, rejecting cross-district and cross-project mutations with SQLSTATE `42501`.

#### 3.3 SEC-14-03: Rule Version Uniqueness & Single Active Version Invariant
* **Vulnerability Analysis:**
  The table `compliance_rules` enforced a single-column global `UNIQUE (rule_code)` constraint. When managers created an updated version of a rule (e.g., version 2 of `RULE-ATT-DAILY`), the insert was rejected with unique violation `23505`, preventing rule versioning. Furthermore, multiple versions could theoretically be marked `ACTIVE` simultaneously if the unique constraint was dropped without guards.
* **Technical Remediation:**
  1. Dropped single-column constraint `compliance_rules_rule_code_key`.
  2. Added composite unique constraint: `ALTER TABLE public.compliance_rules ADD CONSTRAINT uq_compliance_rules_code_version UNIQUE (rule_code, version)`.
  3. Created partial unique index ensuring that at most **one** version of any `rule_code` can be active at any time:
     ```sql
     CREATE UNIQUE INDEX uq_compliance_rules_active_version 
         ON public.compliance_rules(rule_code) 
         WHERE status = 'ACTIVE';
     ```
  4. Updated trigger `fn_protect_compliance_rules` to automatically retire previous active versions (`status = 'RETIRED'`) when a new version of the rule is activated.
  5. Added `createRuleVersion(parentRuleId, updates)` method to `src/lib/services/complianceService.ts`.

#### 3.4 SEC-14-04: Active Rule Immutability Hardening
* **Vulnerability Analysis:**
  Trigger `fn_protect_compliance_rules` previously checked only `rule_code`, `submission_type`, and `frequency`. Key evaluation parameters like `deadline_time`, `grace_period_hours`, `deadline_days_after_period`, and `target_role` could be mutated on an `ACTIVE` rule, altering evaluation deadlines retroactively and compromising audit validity. Active rules could also be demoted back to `DRAFT`.
* **Technical Remediation:**
  1. Extended `fn_protect_compliance_rules` on `UPDATE` of `APPROVED` or `ACTIVE` rules to freeze:
     - `rule_code`, `submission_type`, `frequency`, `version`
     - `deadline_time`, `grace_period_hours`, `deadline_days_after_period`
     - `target_role`, `target_project_id`, `target_district_id`, `target_block_id`
     - `effective_from`
  2. Prevented invalid lifecycle transitions:
     - Reverting `APPROVED` or `ACTIVE` rules to `DRAFT` is rejected (`42501`).
     - Directly reactivating a `RETIRED` rule is rejected (`42501`); callers must create a new version.

#### 3.5 SEC-14-05: Programme Manager Rule Project Scoping
* **Vulnerability Analysis:**
  Programme Managers could create universal compliance rules (`target_project_id IS NULL`) or rules targeting projects they were not assigned to, bypassing administrative separation of duties.
* **Technical Remediation:**
  1. Enforced project scoping in `fn_protect_compliance_rules` for `PROGRAMME_MANAGER` on `INSERT` and `UPDATE`:
     - Reject rules where `target_project_id IS NULL` (only `SUPER_ADMIN` or `STATE_MANAGER` can author universal rules).
     - Require `target_project_id = ANY(public.get_auth_user_project_ids())`.
  2. Updated RLS policies `Compliance rules insert policy` and `Compliance rules update policy` with matching project checks.

#### 3.6 SEC-14-06: Robust Multiple Tour Report Evaluation Queries
* **Vulnerability Analysis:**
  When evaluating compliance for `TOUR_REPORT`, `complianceService.ts` queried `tour_plans` with `.maybeSingle()`. When an employee had multiple completed tours in a reporting period (e.g., 2 field tours in the same week), `.maybeSingle()` threw an error (`JSON object requested, multiple (or no) rows returned`), crashing the compliance evaluation engine.
* **Technical Remediation:**
  1. In `src/lib/services/complianceService.ts`:
     - Replaced `.maybeSingle()` with `.select("id, end_date, approval_status, tour_reports(id, created_at)")` filtering by `end_date >= periodStart AND end_date <= periodEnd`.
     - Counted total approved tours (`totalTours`) and submitted reports (`reportedTours`).
     - If `totalTours === 0`: classified as `NOT_APPLICABLE`.
     - If `reportedTours === totalTours`: classified as `COMPLIANT`.
     - If `reportedTours < totalTours`: classified as `OVERDUE` (or `PENDING_EVALUATION` if within grace period) with clear explanation of missing tour end date.
  2. In database engine function `public.fn_evaluate_compliance`:
     - Added aggregate tour count and report count handling multiple tours without subquery crashes, using `ORDER BY tr.created_at DESC LIMIT 1` for authoritative source record linkage.

#### 3.7 SEC-14-07: Authoritative Evaluation Path & Anti-Forgery Guards
* **Vulnerability Analysis:**
  Compliance evaluations could be directly inserted or modified from client-side code with arbitrary classifications (such as spoofing `COMPLIANT` without any corresponding attendance or daily activity record), creating an evaluation forgery loophole.
* **Technical Remediation:**
  1. Implemented trusted server-side evaluation RPC `public.fn_evaluate_compliance(p_rule_id UUID, p_employee_id UUID, p_period_start DATE, p_period_end DATE) RETURNS public.compliance_evaluations` marked `SECURITY DEFINER` with fixed `search_path = public`:
     - Authorizes caller scope (Super Admin, direct employee self-evaluation, State Manager, project-scoped PM, district-scoped DM, block-scoped BM).
     - Inspects authoritative database source tables (`attendance_records`, `daily_activities`, `work_plans`, `tour_plans`/`tour_reports`).
     - Evaluates active exemptions in `compliance_exemptions`.
     - Upserts into `compliance_evaluations` atomically with authoritative source record ID and table linkage.
  2. Implemented anti-forgery guard in trigger `fn_compliance_evaluation_guard`:
     ```sql
     IF NEW.classification = 'COMPLIANT' AND NEW.source_record_id IS NULL AND NEW.exemption_id IS NULL THEN
         RAISE EXCEPTION 'Security Invariant Violation: Compliance evaluation cannot be marked COMPLIANT without authoritative source record or exemption'
             USING ERRCODE = '42501';
     END IF;
     ```
  3. Updated `src/lib/services/complianceService.ts` to execute server-side evaluation via `supabase.rpc("fn_evaluate_compliance", ...)` and enforce anti-forgery guards.

---

### 4. Verification and Quality Gates

| Verification Gate | Command | Result | Details |
| :--- | :--- | :---: | :--- |
| **Phase 14.1 Test Suite** | `npm run test:compliance:hardening` | **PASSED** | 27 / 27 tests passing |
| **Full Regression Test Suite** | `npm test` | **PASSED** | 318 / 318 tests passing across 18 suites |
| **TypeScript Type Checking** | `npm run type-check` | **PASSED** | 0 type errors |
| **ESLint Validation** | `npm run lint` | **PASSED** | 0 warnings, 0 errors |
| **Web Production Build** | `npm run build:web` | **PASSED** | 28 / 28 static pages generated |
| **Mobile Production Build** | `npm run build:mobile` | **PASSED** | 28 / 28 static pages exported to `out/` |
| **Capacitor Mobile Sync** | `npm run cap:sync:android` | **PASSED** | 5 plugins synced to Android assets |

---

### 5. Production Readiness & Release Gate Status

**Verdict:** **ACCEPT WITH CONDITIONS — LOCAL HARDENING COMPLETE, HOSTED STAGING/PRODUCTION GATES REMAIN BLOCKED**

#### Mandatory Release Gate Conditions
1. **Migration 23 Application:** Migration `20261109000003_phase14_1_security_hardening.sql` must be applied to hosted Supabase staging via authorized CI/CD pipeline before Phase 15.
2. **External Notification Credentials:** External channels (SendGrid/SMTP and Twilio/SMS) remain explicitly disabled (`NEXT_PUBLIC_ENABLE_EXTERNAL_NOTIFICATIONS=false`) until vendor contracts and DLT registration are finalized.
3. **No Reset Policy:** Hosted database must never be truncated, recreated, or reset.

