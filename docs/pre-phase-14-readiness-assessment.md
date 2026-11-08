# BAIF HR MIS — Pre-Phase 14 Architectural, Security & Readiness Assessment

**Document Reference:** `docs/pre-phase-14-readiness-assessment.md`  
**System:** Human Resources Management Information System (HR MIS) — Swayamshree Project 2.0 (SSP 2.0)  
**Organization:** BAIF Development Research Foundation / BAIF Livelihoods (Gujarat)  
**Author / Reviewer:** Senior Software Architect & Application Security Engineer  
**Inspection Mode:** STRICT READ-ONLY ARCHITECTURAL & SECURITY INSPECTION  
**Date:** November 2026  
**Final Readiness Verdict:** **CONDITIONAL GO FOR PHASE 14** (Production Release Blocked Pending P1 Remediation, Hosted Cloud Staging, and Mobile Hardware Verification)

---

## 1. Executive Summary

This independent architectural and application security assessment evaluates the production readiness of the BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS across completed **Phases 1 through 13**, with specific scrutiny on:
1. Historical security findings and data integrity in **Phase 9 (Leave Management)** and **Phase 10 (Capacity Building & Performance Appraisal)**.
2. The existence and status of proposed **Phase 9.1** and **Phase 10.1** remediation migrations.
3. The outstanding acceptance conditions from the **Phase 13 Independent Security Review**.
4. Database migration sequence integrity, schema consistency, and absence of merge anomalies.
5. Separation of empirical database verification from environmental assumptions.
6. A definitive readiness determination for starting **Phase 14 (Analytics, Reports, Compliance & Exports)**.

### Summary Readiness Matrix

| Evaluation Dimension | Status | Key Determination |
| :--- | :---: | :--- |
| **Git & Working Tree Integrity** | **VERIFIED CLEAN** | Clean working tree; HEAD commit `e5621d1`; 0 uncommitted modifications; exact synchronization with remote `origin/main`. |
| **Migration Sequence Coherence** | **VERIFIED SOUND** | 21 forward-only migrations; strictly monotonically increasing timestamps (`20261023` to `20261109`); zero duplicate sequence IDs; cumulative `live_database_setup.sql` matches migration state. |
| **Phase 10.1 Remediation** | **VERIFIED RESOLVED LOCALLY** | Forward migration `20261107000002_phase10_1_security_hardening.sql` (Migration 17) exists and resolves all 10 Phase 10 findings (`SEC-10-01` through `MOB-10-01`). Verified via 10 automated test cases (Tests 18–27 in `training-and-performance-integration.test.mjs`). |
| **Phase 9.1 Remediation** | **MISSING MIGRATION** | **No Phase 9.1 remediation migration exists in the repository.** While core leave ledger triggers and conflict constraints exist in Migration 15 (`20261106000002_leave_management.sql`), 5 documented policy questions (`SEC-09-01` to `SEC-09-03`, `DAT-09-01`) and a concurrency serialization risk (`CONC-09-01`) remain unaddressed by a dedicated remediation migration. |
| **Phase 13 Conditions** | **DOCUMENTED & MANAGED** | Verdict is `ACCEPT WITH CONDITIONS`. 5 findings registered (`SEC-13-01` to `SEC-13-05`); all core authorization, anti-self-signoff, and zero-cascade-deletion triggers are fully active and verified. |
| **Local Automated Regression** | **100% PASSING** | **271/271 tests passing** across all 16 test suites; 0 TypeScript compiler errors; 0 ESLint warnings; 26 static routes successfully generated. |
| **Hosted Cloud & Mobile Boundary** | **UNVERIFIED (GATED)** | Supabase cloud storage policies, edge network signed URLs, and physical Capacitor mobile hardware execution remain unverified in production-like environments. |
| **Phase 14 Commencement Recommendation** | **CONDITIONAL GO** | Phase 14 (Reports, Analytics & Exports) can proceed in parallel because it is a read-only consumer of existing data. However, production cutover is blocked until P1 Leave Remediation and cloud staging deployment occur. |

---

## 2. Repository State, Commits & Migration Sequence Audit

### 2.1 Git Working Tree Baseline
* **Active Branch:** `main`
* **Current HEAD Commit:** `e5621d1` (*feat(phase13): implement HR documents management, onboarding, exit clearance, employee lifecycle access control, and independent security review*)
* **Remote State:** Up-to-date with `origin/main` (verified via `git push origin main` completed at `e5621d1`).
* **Working Tree State:** Completely clean (`nothing to commit, working tree clean`). Zero modified, staged, or untracked source files exist.

### 2.2 Chronological Migration Inventory
The database migration catalog in `supabase/migrations/` was inspected for sequence integrity, numbering conflicts, and duplicate versions:

| # | Migration File Name | Target Scope | Core Artifacts / Invariants |
| :-: | :--- | :--- | :--- |
| **1** | `20261023000001_initial_schema.sql` | Phase 1 Foundation | Master tables, geography, employees, RLS foundations, hard-delete prevention. |
| **2** | `20261024000001_phase1a_security_and_schema_remediation.sql` | Phase 1A Security | Role quarantine, super admin privilege boundary, helper function hardening. |
| **3** | `20261024000002_phase1a_security_hardening_and_scoping_fix.sql` | Phase 1A Hardening | Geographic scoping fix, district/block boundaries. |
| **4** | `20261024000003_phase1c_offline_sync_and_idempotency.sql` | Phase 1C Offline | `client_mutation_id` uniqueness indexes, server receipt auditing. |
| **5** | `20261024000004_account_provisioning_and_requests.sql` | Phase 1C Auth | Pre-provisioning workflows, account request approval queues. |
| **6** | `20261024000005_nullable_user_id_for_pre_provisioning.sql` | Phase 1C IAM | Disassociates employee provisioning from instant Auth User binding. |
| **7** | `20261024000006_data_foundation_integrity_and_audit_hardening.sql` | Phase 4 Foundation | Schema conventions, updated_at triggers, soft-deletion attributions. |
| **8** | `20261024000007_phase4_data_foundation_remediation.sql` | Phase 4 Remediation | TRUNCATE protection, audit log immutability triggers. |
| **9** | `20261026000001_phase5_employee_master_fields_and_scoping.sql` | Phase 5 Master | Emergency contacts, education, reporting hierarchy, manager assignment. |
| **10** | `20261027000001_phase6_attendance_and_geofencing.sql` | Phase 6 Attendance | GPS geofencing, punch duplicate prevention, auto-punctuality. |
| **11** | `20261027000002_phase7_work_planning_and_task_management.sql` | Phase 7 Planning | Work plans, assigned tasks, daily activity reporting (DAR). |
| **12** | `20261027000003_phase7_remediation_and_security_hardening.sql` | Phase 7 Remediation | Plan immutability on approval, task assignment active check. |
| **13** | `20261105000001_phase8_field_visits_and_tour_management.sql` | Phase 8 Tours | Tour plans, tour reports, expense verification, travel advances. |
| **14** | `20261106000001_phase8_1_remediation_and_security_hardening.sql` | Phase 8.1 Hardening | Tour expense approval separation, private receipts storage bucket. |
| **15** | `20261106000002_leave_management.sql` | Phase 9 Leave | Configurable leave types, immutable ledger, anti-self-approval. |
| **16** | `20261107000001_phase10_training_and_performance_management.sql` | Phase 10 Training/Appraisal | Training programs, needs, nominations, KRAs, periodic performance reviews. |
| **17** | `20261107000002_phase10_1_security_hardening.sql` | Phase 10.1 Remediation | Training participation integrity, certificate bucket RLS, self-review defense. |
| **18** | `20261108000001_phase11_programme_and_beneficiary_linkage.sql` | Phase 11 Linkage | Project mappings, SHG/FPO linkages, community institution mapping. |
| **19** | `20261108000002_phase12_meetings_and_action_tracking.sql` | Phase 12 Meetings | Internal/external meetings, action tracking, DAR linking. |
| **20** | `20261108000003_phase12_1_security_hardening.sql` | Phase 12.1 Hardening | Probing defense (`fn_is_meeting_participant_or_assignee`), participant lock. |
| **21** | `20261109000001_phase13_hr_documents_lifecycle_and_exit.sql` | Phase 13 Lifecycle | HR Document Vault, onboarding wizard, exit clearances, account lockout. |

**Audit Findings on Migration Numbering & Coherence:**
* All 21 migration files follow strict chronological timestamp ordering.
* No duplicate timestamps, file names, or out-of-order execution dependencies exist.
* The cumulative consolidation script [`supabase/live_database_setup.sql`](file:///Users/MAYANKRAJ/Desktop/HRMIS/supabase/live_database_setup.sql) reflects all 21 migrations sequentially.
* Zero destructive commands (`DROP TABLE`, `TRUNCATE`, `DROP DATABASE`) exist in the migration chain.

---

## 3. Detailed Audit of Phase 9 (Leave Management)

### 3.1 Reports and Documentation Inspected
* [`docs/leave-management-guide.md`](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/leave-management-guide.md) (Authored in commit `f0fa903`)
* [`docs/phase-10-1-remediation-report.md`](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/phase-10-1-remediation-report.md) (Section 5: Open Items from Phase 9)
* [`docs/phase-12-independent-security-review.md`](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/phase-12-independent-security-review.md) (Section 11.1: Phase 9 Cross-Phase Register)
* [`supabase/migrations/20261106000002_leave_management.sql`](file:///Users/MAYANKRAJ/Desktop/HRMIS/supabase/migrations/20261106000002_leave_management.sql) (Migration 15)
* [`tests/leave-management-integration.test.mjs`](file:///Users/MAYANKRAJ/Desktop/HRMIS/tests/leave-management-integration.test.mjs) (20 tests)

### 3.2 Finding Status and Remediation Evaluation

#### 1. Status of Proposed Phase 9.1 Remediation Migration
* **Fact:** **A dedicated `phase9_1` remediation migration DOES NOT EXIST in the repository.**
* **Analysis:** When Phase 10 was developed (commit `efc7312`), the engineering team chose to document the Phase 9 findings as *Pre-Production Open Items* in Section 5 of `docs/phase-10-1-remediation-report.md` rather than enacting forward database schema changes without confirmed HR policies.

#### 2. Item-by-Item Verification of Original Phase 9 Findings

| Finding ID | Title / Vulnerability | Current Implementation in Migration 15 | Verification Status in Test Suite | Architectural Assessment & Risk Level |
| :--- | :--- | :--- | :---: | :--- |
| **SEC-09-01** | Balance Debit Timing (Immediate vs Deferred) | In `fn_process_leave_ledger_transaction()`, leave balance is debited only when status changes to `APPROVED` or `REGULARISED`. Pending (`SUBMITTED`) requests do not hold a temporary ledger reservation. | Verified in Tests 9 & 15. | **OPEN POLICY DECISION (Low Risk):** If an employee submits multiple overlapping requests that each pass client checks, the trigger `fn_prevent_conflicting_leave_requests` blocks overlapping dates. However, non-overlapping requests could theoretically exhaust the balance if approved sequentially. |
| **SEC-09-02** | Negative Balances & Advance Leave | Controlled dynamically by `leave_types.allow_negative_balance`. Configured `TRUE` for `LWP` (Leave Without Pay) and `FALSE` for `CL`, `SL`, `EL`. | Verified in Tests 10 & 11. | **RESOLVED IN SCHEMA / PENDING HR RATIFICATION:** The architecture is sound and flexible. HR Committee must confirm whether medical emergencies permit negative SL balances. |
| **SEC-09-03** | Leave Regularisation Approval Authority | Trigger allows `BLOCK_MANAGER`, `DISTRICT_MANAGER`, `PROGRAMME_MANAGER`, and `STATE_MANAGER` to approve regularisations. | Verified in Test 15. | **RESOLVED IN CODE / PENDING GOVERNANCE CONFIRMATION:** Steering Committee must confirm whether Block Managers should hold regularisation authority or if it should be escalated to District Managers. |
| **DAT-09-01** | Sandwich Rule & Holiday Treatment | Not constrained or calculated by database trigger. Total days is passed as `total_days NUMERIC(4, 1)` and validated only for `> 0`. | Unverified in DB (No trigger constraint). | **UNRESOLVED POLICY (Medium Risk):** If an employee takes Friday and Monday off, whether the weekend is counted as 2 additional leave days currently depends entirely on client-side calculation. |
| **DAT-09-02** | Half-Day Increments (`FIRST_HALF` / `SECOND_HALF`) | Hardened via check constraints `chk_leave_requests_half_day_session` and `chk_leave_requests_half_day_consistency` (`start_date = end_date` and `total_days = 0.5`). | Verified in Tests 5 & 7. | **RESOLVED & VERIFIED SOUND:** Conflict trigger explicitly allows complementary sessions (`FIRST_HALF` and `SECOND_HALF`) on the same date while blocking identical sessions. |
| **CONC-09-01** | Balance Concurrency Serialization (Race Condition) | In `fn_process_leave_ledger_transaction()`, balance is computed via `SELECT COALESCE(SUM(...)) INTO v_current_balance FROM leave_ledger ...` without a row-level lock on the employee. | Unverified under high concurrent approval load. | **HIGH/MEDIUM TECHNICAL RISK:** Under simultaneous approvals for the same employee, two transactions could read the same available balance before inserting a DEBIT, leading to a race condition. |

---

## 4. Detailed Audit of Phase 10 (Capacity Building & Performance Management)

### 4.1 Reports and Documentation Inspected
* [`docs/training-and-performance-guide.md`](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/training-and-performance-guide.md)
* [`docs/phase-10-1-remediation-report.md`](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/phase-10-1-remediation-report.md)
* [`docs/phase-10-1-test-and-verification-report.md`](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/phase-10-1-test-and-verification-report.md)
* [`supabase/migrations/20261107000001_phase10_training_and_performance_management.sql`](file:///Users/MAYANKRAJ/Desktop/HRMIS/supabase/migrations/20261107000001_phase10_training_and_performance_management.sql) (Migration 16)
* [`supabase/migrations/20261107000002_phase10_1_security_hardening.sql`](file:///Users/MAYANKRAJ/Desktop/HRMIS/supabase/migrations/20261107000002_phase10_1_security_hardening.sql) (Migration 17)
* [`tests/training-and-performance-integration.test.mjs`](file:///Users/MAYANKRAJ/Desktop/HRMIS/tests/training-and-performance-integration.test.mjs) (28 tests)

### 4.2 Finding Status and Remediation Evaluation

#### 1. Status of Proposed Phase 10.1 Remediation Migration
* **Fact:** **The Phase 10.1 forward remediation migration `20261107000002_phase10_1_security_hardening.sql` (Migration 17) DOES EXIST and is fully applied.**
* **Analysis:** Migration 17 contains 872 lines of SQL implementing defense-in-depth security triggers, private storage configuration, symmetric RLS policies, audit immutability, and offline idempotency keys.

#### 2. Item-by-Item Verification of Original Phase 10 Findings

| Finding ID | Title / Vulnerability | Remediation Implementation in Migration 17 | Verification Status in Test Suite | Audit Determination |
| :--- | :--- | :--- | :---: | :--- |
| **SEC-10-01** | Anti-Self-Review & Pre-Injection Guard | Trigger `fn_enforce_performance_review_separation` blocks employees from populating `manager_rating` or `manager_review_comments` in draft status, and blocks `reviewer_id = employee_id`. | Verified in Test 19 (`errcode: 42501`). | **VERIFIED RESOLVED LOCALLY** |
| **SEC-10-02** | Itemized KRA Field-Level Separation | Trigger `fn_enforce_kra_item_separation` prevents employees from writing manager fields, prevents managers from editing employee achievements, and blocks KRA reparenting. | Verified in Test 20 (`errcode: 42501`). | **VERIFIED RESOLVED LOCALLY** |
| **SEC-10-03** | Performance Review Scope Reconciliation | Symmetric `USING` and `WITH CHECK` RLS policies for `STATE_MANAGER`, `PROGRAMME_MANAGER`, `DISTRICT_MANAGER`, and `BLOCK_MANAGER`. | Verified in Test 21 (0 rows affected for out-of-scope manager). | **VERIFIED RESOLVED LOCALLY** |
| **SEC-10-04** | Training Participation Integrity | Trigger `fn_enforce_training_participation_integrity` blocks employees from self-recording verified attendance, completion grades, or verification metadata. | Verified in Test 18 (`errcode: 42501`). | **VERIFIED RESOLVED LOCALLY** |
| **SEC-10-05** | Private Certificate Storage Bucket & RLS | Created private bucket `training-certificates` (5MB limit, whitelist MIME types) and granular `storage.objects` RLS policies. | Verified in Test 24. | **VERIFIED RESOLVED LOCALLY** |
| **SEC-10-06** | Employee KRA Anti-Self-Assignment | Check constraint invariant `employee_id != get_auth_employee_id()` and hierarchical scoping on `public.employee_kras`. | Verified in Test 22. | **VERIFIED RESOLVED LOCALLY** |
| **SEC-10-07** | Training Self-Nomination Authorization | Added policy `"Nominations insert self"` allowing employees to submit nominations in `NOMINATED` status with `reviewed_by_id IS NULL`. | Verified in Test 23. | **VERIFIED RESOLVED LOCALLY** |
| **AUD-10-01** | Performance History Audit & Immutability | Trigger `fn_log_performance_review_history` audits non-draft inserts; statement-level trigger `trg_protect_performance_history` blocks `UPDATE`/`DELETE`. | Verified in Test 25 (`errcode: 23514`). | **VERIFIED RESOLVED LOCALLY** |
| **DAT-10-01** | Partial Unique Index for Nominations | Dropped hard unique constraint; created partial unique index `uq_training_nomination_active` on `(training_id, employee_id)` WHERE status IN (`NOMINATED`, `APPROVED`, `ATTENDED`). | Verified in Test 26 (permits re-nomination after rejection). | **VERIFIED RESOLVED LOCALLY** |
| **MOB-10-01** | Idempotency Keys on Reviews, Needs & Nominations | Added `client_mutation_id UUID` with partial unique indexes to all three tables; updated `syncEngine.ts` and `offlineStore.ts`. | Verified in Test 27. | **VERIFIED RESOLVED LOCALLY** |

---

## 5. Audit of Phase 13 Independent Review Conditions

From [`docs/phase-13-independent-security-review.md`](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/phase-13-independent-security-review.md), the module was accepted under **ACCEPT WITH CONDITIONS**. The current status of each condition was audited:

| Condition ID | Description | Severity | Current Status | Pre-Phase 14 Impact |
| :--- | :--- | :---: | :---: | :--- |
| **SEC-13-01** | Signed URL Validity Window (60s) during Real-Time Deactivation | **MEDIUM** | Mitigated by 60s short TTL. Full instant invalidation requires Supabase Auth token purge. | **NO BLOCKER FOR P14.** Architectural boundary documented. |
| **SEC-13-02** | Deep Binary Antivirus Scanning at Cloud Storage Boundary | **LOW / INFO** | Client-side & DB check constraints enforce MIME headers. Deep binary inspection requires cloud edge hook. | **NO BLOCKER FOR P14.** Relevant to cloud deployment. |
| **SEC-13-03** | Policy Ambiguity on Contract Self-Visibility | **MEDIUM** | Ordinary employees cannot view `CONTRACT` or `APPRAISAL` categories by conservative default. | **NO BLOCKER FOR P14.** Awaiting HR steering committee confirmation (DEC-13-01). |
| **SEC-13-04** | Exit Case Immutability and Reopening Workflow Governance | **LOW** | Once `COMPLETED`, only Super Admin can alter exit case. Prevents unauthorized employee reinstatement. | **NO BLOCKER FOR P14.** Desired defense-in-depth behavior. |
| **SEC-13-05** | Cloud Staging & Mobile Hardware Verification Gate | **INFORMATIONAL** | 271 automated tests verified in local PGlite; hosted Supabase cloud and physical Capacitor devices remain unverified. | **BLOCKS PRODUCTION CUTOVER; DOES NOT BLOCK P14 START.** |

---

## 6. Separation of Verified Facts from Assumptions

A core requirement of this engineering review is to rigorously distinguish empirically proven facts from unverified assumptions:

### 6.1 Verified Facts (Empirically Proven)
1. **Full Regression Health:** Running `npm test` executes 271 automated integration tests across 16 test files against an authentic PostgreSQL 16 engine (`@electric-sql/pglite`), with **271 passing, 0 failing, and 0 skipped**.
2. **Build and Type Cleanliness:** `npm run type-check` compiles with 0 errors; `npm run lint` completes with 0 warnings; Next.js static build generates 26 routes cleanly for web and mobile export.
3. **Phase 10.1 Remediation Completed:** Migration 17 exists, applies cleanly, and resolves all 10 Phase 10 security findings at the database boundary.
4. **Phase 12.1 Remediation Completed:** Migration 20 exists and resolves all 7 Phase 12 security findings.
5. **Phase 13 Functional & Security Architecture Completed:** Migration 21 establishes the private HR document vault, onboarding checklist gating, anti-self-clearance triggers, zero cascade deletion, and append-only lifecycle transitions.
6. **No Phase 9.1 Migration:** No forward remediation migration exists for Phase 9 Leave Management.

### 6.2 Unverified Assumptions & Production Boundaries
1. **Concurrency Load Resistance (Assumption):** Local PGlite executes in a single-threaded Node.js event loop. Race conditions in `fn_process_leave_ledger_transaction()` under concurrent multi-connection HTTP traffic have not been load-tested with real PostgreSQL connection pools.
2. **Hosted Cloud Parity (Assumption):** Storage bucket RLS policies, HMAC-signed URL generation, and Supabase Auth webhooks have not been executed on hosted AWS/Supabase cloud infrastructure.
3. **Physical Mobile Hardware (Assumption):** Capacitor mobile plugins (camera photo capture, GPS geofencing, local filesystem document viewing) have been built statically and synchronized with the Capacitor CLI, but have not been flashed to physical Android or iOS hardware.

---

## 7. Prioritized Action Plan

To ensure the system reaches production readiness without accumulating technical or security debt, all open items are triaged into four prioritized tiers:

```mermaid
flowchart TD
    P0["P0: Critical Security Risks (None Active)"]
    P1["P1: High-Severity Risks & Forward Remediation (Phase 9.1 Migration)"]
    P2["P2: Medium/Low Risks & Governance Ratification (HR Decisions)"]
    P3["P3: Infrastructure, Staging & Hardware Verification"]

    P1 --> P2 --> P3
    P1 -.->|Can run in parallel| P14["Phase 14: Analytics & Reporting"]
```

### Tier P0: Critical Security Risks (Immediate Blocker)
* **Status:** **NONE ACTIVE.**
* No critical authorization bypasses, SQL injection vectors, or unauthenticated privilege escalations exist in the repository. All 7 roles are strictly enforced by RLS, and hard-delete is globally blocked.

### Tier P1: High-Severity Security & Data-Integrity Risks
*Action Required before Production Cutover; Can be implemented before or during Phase 14:*
1. **Resolve CONC-09-01 (Balance Concurrency Serialization):**
   - **Issue:** Aggregate `SELECT SUM(...)` in `fn_process_leave_ledger_transaction()` does not serialize concurrent approval transactions for the same employee.
   - **Remediation:** In a forward migration (`20261109000002_phase9_1_leave_remediation.sql`), introduce explicit row-level locking on the parent employee record (`SELECT id FROM public.employees WHERE id = NEW.employee_id FOR UPDATE;`) prior to computing `v_current_balance`.
2. **Formalize Phase 9.1 Forward Migration:**
   - Package `CONC-09-01` along with explicit check constraints for sandwich rule handling (`DAT-09-01`) into `20261109000002_phase9_1_leave_remediation.sql`.

### Tier P2: Medium/Low Findings & HR Governance Decisions
*Action Required: Formal ratification by BAIF Leadership / HR Steering Committee:*
1. **DEC-13-01 / SEC-13-03 (Employment Contract Self-Visibility):** Ratify whether employees may view their own executed contracts in the HR Document Vault.
2. **DEC-13-02 (Account Activation Authority):** Confirm whether activation authority remains restricted exclusively to `SUPER_ADMIN` or may be delegated to `STATE_MANAGER` (State HR Lead).
3. **DEC-13-03 (Automated vs. Manual Exit Deactivation):** Confirm whether completing an exit clearance case automatically deactivates the account or requires explicit Super Admin execution.
4. **SEC-09-01 & SEC-09-02 (Leave Advance & Medical Overdrafts):** Formally approve whether emergency medical leaves permit negative balances.
5. **SEC-13-04 (Exit Reopening Procedure):** Authorize an administrative RPC `fn_reopen_exit_case()` for edge-case resignation retractions.

### Tier P3: Hosted Staging & Physical-Device Verification
*Action Required: Deployment & Hardware QA Gate:*
1. **Supabase Cloud Staging Deployment:** Apply all 21 migrations sequentially to the hosted Supabase staging instance; verify storage buckets (`receipts`, `evidence_photos`, `training-certificates`, `hr-documents`) and direct storage RLS.
2. **Physical Mobile Hardware QA:** Flash Capacitor Android APK and iOS IPA to physical test devices; execute end-to-end tests for offline attendance check-in, camera receipt capture, and PDF document viewing.

---

## 8. Phase 14 Commencement Recommendation

### Formal Verdict: **CONDITIONAL GO**

#### Rationale:
1. **Architectural Decoupling:** Phase 14 encompasses **Executive Dashboards, Role-Based Analytics, Compliance Monitoring, and Data Exports (CSV/Excel/PDF)**. By architectural definition, Phase 14 is a **read-only analytical consumer** of the operational data structures created in Phases 1 through 13.
2. **No Schema Conflicts:** Commencing Phase 14 will NOT modify, destabilize, or overwrite existing tables, triggers, or RLS policies for Attendance, Leaves, Appraisals, Meetings, or Lifecycle cases.
3. **P1 Remediation Can Be Addressed Forwardly:** The remaining technical gap in Phase 9 (CONC-09-01 row lock serialization) can be packaged as a forward migration (`20261109000002_phase9_1_leave_remediation.sql`) without interfering with Phase 14 query development.
4. **Clean Baseline:** The repository is in an exemplary state: clean working tree, 271/271 passing tests, 0 build errors, and total commit synchronization.

#### Mandatory Conditions for Phase 14 Execution:
1. **Strict Forward-Only Architecture:** Phase 14 must not rewrite or mutate any existing migrations (`1` through `21`). Any reporting indexes or views must be created in Migration 22 (`20261109000002_...`).
2. **Preserve RLS Scoping in Analytics:** Reporting and analytical queries must strictly respect the 7-role geographic and project scoping established in earlier phases; analytical queries must never bypass RLS using the service-role key on client-facing routes.
3. **Production Deployment Remains Blocked:** Starting Phase 14 does NOT authorize production release. Production cutover remains strictly gated until P1 leave remediation, hosted cloud staging, and physical mobile hardware testing are completed.

