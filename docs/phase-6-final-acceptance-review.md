# BAIF HR MIS — Phase 6 Final Acceptance & Security Review: Attendance & Geofencing Module

**Document Reference:** `docs/phase-6-final-acceptance-review.md`  
**Execution Phase:** Phase 6 Final Acceptance Review (Prompt 6 Completion Review)  
**System:** Human Resources Management Information System (HR MIS) — Swayamshree Project 2.0 (SSP 2.0)  
**Organization:** BAIF Livelihoods (Gujarat) / BAIF Development Research Foundation  
**Auditor:** Senior Enterprise Application & Security Architect / Independent Acceptance Reviewer  
**Date:** October 2026  
**Status:** **ACCEPTED WITH EXPLICIT LIMITATIONS**  

---

## Executive Summary

This formal acceptance review evaluates the completed **Attendance & Offline Geolocation Module (Prompt 6)** of the BAIF Swayamshree Project 2.0 HR MIS against Prompt 6 specifications and canonical architectural documentation:
* [phase-6-attendance-offline-report.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/phase-6-attendance-offline-report.md)
* [phase-5-final-acceptance-review.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/phase-5-final-acceptance-review.md)
* [phase-4-business-decisions.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/phase-4-business-decisions.md)
* [requirements-traceability-matrix.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/requirements-traceability-matrix.md) (`FR-006`, `AC-03`, `FR-004`, `FR-026`, `FR-028`, `BR-07`, `BR-08`, `BR-14`)
* [functional-specification.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/functional-specification.md) (Module 3: GPS Attendance & Regularisation)
* [role-permission-matrix.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/role-permission-matrix.md) (Module 3 Action Codes & Scope Conditions)
* [organisation-and-data-scope.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/organisation-and-data-scope.md) (Geographic & Project Scoping Hierarchy)
* [database-design.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/database-design.md) (Attendance Entities, Triggers, Constraints & Indexes)
* [audit-policy.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/audit-policy.md) (Append-Only Audit Trail Architecture & Trigger Coverage)

The evaluation verified all functional requirements, database DDL migrations, PostgreSQL triggers, Row Level Security (RLS) policies across all seven roles, application service layers, presentation components, offline IndexedDB queues, synchronization engine handlers, and executed the entire verification suite.

### Core Audit Verdict: ACCEPTED WITH EXPLICIT LIMITATIONS
While all automated quality gates pass flawlessly (110/110 regression tests, 17/17 dedicated PostgreSQL 16 attendance tests, 0 TypeScript errors, 0 ESLint warnings, successful Next.js web build, static mobile export, and Capacitor asset sync), **automated test passing in an isolated WebAssembly PostgreSQL engine does not constitute production readiness**. Explicit operational dependencies, unsurveyed office coordinates, unratified business policies, overnight shift RLS restrictions, and pending physical device testing require formal qualification.

---

## 1. Requirements Traceability Matrix & Checklist

| Req ID | Requirement Area | Canonical Reference | Implementation & Security Mechanism | Test Evidence | Acceptance Status |
| :---: | :--- | :--- | :--- | :--- | :---: |
| **`FR-006`** | **Daily Morning Check-In & Evening Check-Out** | SRS v1.0, Matrix Sr 2, Prompt 6 §1 | Implemented in [attendanceService.ts](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/lib/services/attendanceService.ts) and [AttendancePunchCard.tsx](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/components/attendance/AttendancePunchCard.tsx). Morning punch records `check_in_time`, evening punch updates `check_out_time`. | `tests/attendance-module-integration.test.mjs` (Tests 2, 3) | **ACCEPTED** |
| **`AC-03`** | **Single Daily Check-In & Duplicate Prevention** | RTM §2, DB Design §4 | Hard database constraint `uq_attendance_emp_date UNIQUE (employee_id, attendance_date, attendance_type)` prevents multiple morning punches for the same calendar date. Service returns 409 Conflict. | `tests/attendance-module-integration.test.mjs` (Test 5) | **ACCEPTED** |
| **`AC-03`** | **Check-Out Duration Calculation** | RTM §2, DB Design §4 | PostgreSQL trigger `fn_calc_attendance_hours` automatically computes `total_hours = ROUND((check_out - check_in) / 3600, 2)`. Validated by check constraint `chk_attendance_checkout_after_checkin`. | `tests/attendance-module-integration.test.mjs` (Tests 3, 6) | **ACCEPTED** |
| **`BR-08`** | **Office vs. Field Attendance Selection** | Func Spec §3, Prompt 6 §1 | Implemented via `work_location_type` enum (`'OFFICE'`, `'FIELD'`). Office punches enforce registered geofence validation; Field punches record genuine advisory GNSS telemetry. | `tests/attendance-module-integration.test.mjs` (Tests 2, 4) | **ACCEPTED** |
| **`BR-08`** | **GNSS Hardware Bridge & Telemetry Capture** | SRS v1.0, Prompt 6 §2 | Integrated via `PlatformBridge.getCurrentPosition()` across Web and Capacitor native bridges. Extracts `latitude`, `longitude`, `accuracyMeters`, and `isMockLocation`. | `tests/attendance-module-integration.test.mjs` (Test 13), `tests/offline-sync.test.mjs` | **ACCEPTED** |
| **`SEC-01`** | **Zero Fabrication Guarantee** | Prompt 6 §2, NFR-04 | No synthetic coordinates fabricated when GPS is unavailable or permissions denied. System marks exceptions explicitly (`verification_notes`) and prompts user for regularisation. | Code Inspection: [AttendancePunchCard.tsx](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/components/attendance/AttendancePunchCard.tsx#L85-L100) | **ACCEPTED** |
| **`DEC-03`** | **Office Geofencing Verification (100m Radius)** | Func Spec §7, Config §1 | Haversine Great-Circle equation implemented in [attendance.ts](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/config/attendance.ts). Computes `distance_from_office_meters` and sets `is_within_geofence`. | `tests/attendance-module-integration.test.mjs` (Tests 2, 13) | **ACCEPTED (Provisional)** |
| **`DEC-01`** | **Punctuality & Grace Period Logic** | Func Spec §7, Config §2 | Evaluates shift start (09:30 AM), grace window ($\le$ 09:45 AM $\to$ `PRESENT`), late window (09:46 AM - 01:30 PM $\to$ `LATE`), and half-day cutoff ($>$ 01:30 PM $\to$ `HALF_DAY`). | `tests/attendance-module-integration.test.mjs` (Test 14) | **ACCEPTED (Provisional)** |
| **`FR-028`** | **Durable Offline Persistence** | SRS v1.0, RTM §2, NFR-07 | Stored in IndexedDB via [offlineStore.ts](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/lib/storage/offlineStore.ts) with mutation types `ATTENDANCE_PUNCH`, `ATTENDANCE_CHECKOUT`, and `ATTENDANCE_REGULARISATION`. Survives app restart. | `tests/offline-sync.test.mjs` (Tests 1, 8) | **ACCEPTED** |
| **`FR-028`** | **Deterministic Sync Engine & Idempotency** | SRS v1.0, NFR-07 | [syncEngine.ts](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/lib/sync/syncEngine.ts) syncs mutations upon reconnection with UUID `client_mutation_id`. PostgreSQL unique index `idx_attendance_client_mutation_id` de-duplicates resends. | `tests/attendance-module-integration.test.mjs` (Test 7), `tests/offline-sync.test.mjs` | **ACCEPTED** |
| **`NFR-04`** | **Clock Skew Protection** | Prompt 6 §3, NFR-04 | Device timestamps skewed $> 10\text{ minutes}$ into the future relative to server time are rejected by `syncEngine` with `VALIDATION_ERROR`. | Code Inspection: [syncEngine.ts](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/lib/sync/syncEngine.ts#L270-L298) | **ACCEPTED** |
| **`SEC-02`** | **Self-Punch Only RLS Boundary** | Role Matrix §3, Prompt 6 §1 | RLS policy `"Attendance insert policy"` strictly enforces `employee_id = get_auth_employee_id()`. Inserting punches for peers is denied with SQLSTATE `42501`. | `tests/attendance-module-integration.test.mjs` (Test 8) | **ACCEPTED** |
| **`SEC-02`** | **Cross-Employee Read Isolation** | Role Matrix §3, Org Scope §2 | Policy `"Attendance select policy"` restricts peers from seeing each other's attendance. Block Managers view direct reports; District Managers view assigned district staff. | `tests/attendance-module-integration.test.mjs` (Test 9) | **ACCEPTED** |
| **`DAT-02`** | **Regularisation Submission & Resubmission** | Phase 4 Dec 2, DB Design §4 | Partial unique index `uq_regularisation_active_punch` enforces one active request (`DRAFT`, `SUBMITTED`, `APPROVED`) per date, allowing clean resubmission upon `REJECTED` or `CANCELLED`. | `tests/attendance-module-integration.test.mjs` (Test 10) | **ACCEPTED** |
| **`SEC-03`** | **Separation of Duties (Anti-Self-Approval)** | Role Matrix §3, Approval Rules §2 | RLS policy `"Regularisations update approver or admin"` enforces `employee_id != get_auth_employee_id()`. Managers cannot approve or reject their own regularisations. | `tests/attendance-module-integration.test.mjs` (Test 12) | **ACCEPTED** |
| **`FR-006`** | **Atomic Regularisation Approval Trigger** | Prompt 6 §1, DB Design §3 | PostgreSQL trigger `fn_apply_approved_attendance_regularisation` executes as `SECURITY DEFINER` upon manager approval, atomically creating or updating `attendance_records` to `is_regularised = TRUE`. | `tests/attendance-module-integration.test.mjs` (Test 11) | **ACCEPTED** |
| **`FR-026`** | **Immutable Audit Trail Coverage** | Audit Policy §3, BR-14, AC-10 | PostgreSQL trigger `trg_audit_attendance_records` records all inserts, updates, and deletes to `system_activity_logs` via `fn_record_audit_log()`. Regularisations audited via `trg_audit_regularisations`. | `tests/attendance-module-integration.test.mjs` (Test 15) | **ACCEPTED** |
| **`FR-025`** | **Attendance History & Scoped CSV Export** | Func Spec §3, Role Matrix §3 | Tabular history with date, mode, and status filters. [attendanceService.ts](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/lib/services/attendanceService.ts#L679) exports CSV adhering strictly to the user's RLS scope. | `npm run type-check`, `npm run build:web` | **ACCEPTED** |

---

## 2. Business Decisions Reconciliation & Authoritative Register Analysis

### 2.1 Disambiguation of Decision Identifiers (DEC Collision Analysis)

A documentation conflict exists between the provisional functional specification and the authoritative Phase 4 operational decision register:

1. **Authoritative Operational Register ([docs/phase-4-business-decisions.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/phase-4-business-decisions.md)):**
   - **`DEC-01` (`DAT-03`):** Overnight Attendance Shift & Checkout Architecture.
   - **`DEC-02` (`DAT-02`):** Attendance Regularisation Resubmission Limits & Workflow.
   - **`DEC-03` (`SEC-02`):** Cross-Project and Horizontal Task Assignment Boundaries.
2. **Provisional Specification ([docs/functional-specification.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/functional-specification.md) §7):**
   - **`FS-DEC-01`:** Permitted grace period before marking late check-in (15-min grace, 09:45 AM).
   - **`FS-DEC-02`:** Action when check-out is missing at midnight (marked `INCOMPLETE`, regularisation needed).
   - **`FS-DEC-03`:** Geofence radius for office check-ins (100 meters).

> [!IMPORTANT]
> To prevent architectural ambiguity, the canonical register in [docs/phase-4-business-decisions.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/phase-4-business-decisions.md) is the **authoritative governance document**. Functional specification parameters are designated as `FS-DEC-XX` provisional parameters.

### 2.2 Punctuality Thresholds (09:45 AM Grace, 13:30 PM Half-Day Cutoff)
* **Current State:** Implemented in [src/config/attendance.ts](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/config/attendance.ts) (`STANDARD_START_TIME = "09:30"`, `GRACE_PERIOD_MINUTES = 15`, `HALF_DAY_CHECKIN_CUTOFF = "13:30"`).
* **Approval Status:** **PROVISIONAL / UNRATIFIED**.
* **Audit Finding:** These thresholds represent standard industry defaults but **must not be assumed to be approved policy**. The BAIF HR & Operations Committee has not ratified whether field staff in tribal blocks (e.g. Limkheda, Jhalod) have different grace allowances during monsoon transit disruptions.
* **Governance Action Required:** Formal ratification by the BAIF Human Resources Committee.

### 2.3 Office Geofence Radius Threshold (100 Meters)
* **Current State:** Implemented in [src/config/attendance.ts](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/config/attendance.ts) (`DEFAULT_GEOFENCE_RADIUS_METERS = 100`, `MAX_ACCEPTABLE_ACCURACY_METERS = 100`).
* **Approval Status:** **PROVISIONAL / UNRATIFIED**.
* **Audit Finding:** In rural district offices, multi-acre agricultural complexes, and reinforced concrete structures, GNSS multipath reflection can cause 80–120m accuracy dilution. Hardcoding 100m without empirical field testing risks false rejections.
* **Governance Action Required:** Calibration by BAIF Gujarat Operations across all 5 regional offices.

### 2.4 Provenance & Approval Status of Registered Office Coordinates
* **Current State:** Five office locations defined in [src/config/attendance.ts](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/config/attendance.ts#L85-L131):
  1. `Ahmedabad State Office`: `23.022505, 72.571365`
  2. `Dahod District Project Office`: `22.839840, 74.254390`
  3. `Jhalod Block Field Office`: `22.955510, 74.153420`
  4. `Surat Regional Field Office`: `21.170240, 72.831060`
  5. `Godhra District Field Office`: `22.776990, 73.614940`
* **Source:** **Developer prototype centroids** extracted from public map references.
* **Approval Status:** **UNVERIFIED & UNAPPROVED**.
* **Audit Finding:** None of these coordinates represent survey-grade measurements taken at the physical office gates or biometric punch points. Field personnel operating from these offices may be rejected as "OUT OF BOUNDS" until survey-grade coordinates are captured on-site.
* **Governance Action Required:** BAIF District Coordinators must record exact GPS coordinates at physical office entrances and submit signed location certificates.

### 2.5 Overnight Shift & Midnight Crossing Architecture (DEC-01 / DAT-03)
* **Problem Analysis:** Field officers responding to night livestock deliveries or emergency veterinary cases check in at 21:00 on Day 1 and check out at 05:00 on Day 2.
* **Database Check Constraint Status:** The check constraint `chk_attendance_checkout_after_checkin` (`check_out_time >= check_in_time`) evaluates full UTC `TIMESTAMPTZ` values and correctly accepts overnight intervals.
* **Critical RLS Policy Limitation Discovered:**
  Under the active RLS policy `"Attendance update policy"` ([20261024000002_phase1a_security_hardening_and_scoping_fix.sql:L172](file:///Users/MAYANKRAJ/Desktop/HRMIS/supabase/migrations/20261024000002_phase1a_security_hardening_and_scoping_fix.sql#L172)):
  ```sql
  CREATE POLICY "Attendance update policy" ON attendance_records
      FOR UPDATE TO authenticated
      USING (
          (employee_id = get_auth_employee_id() AND attendance_date = CURRENT_DATE)
          OR is_super_admin()
          OR (get_auth_user_role() IN ('BLOCK_MANAGER', 'DISTRICT_MANAGER', 'PROGRAMME_MANAGER') 
              AND employee_id IN (SELECT id FROM employees WHERE reporting_manager_id = get_auth_employee_id()))
      );
  ```
  An employee can only update their own record if `attendance_date = CURRENT_DATE`. When the clock crosses midnight into Day 2, `attendance_date` (Day 1) no longer equals `CURRENT_DATE` (Day 2).
* **Operational Consequence:** An ordinary employee working an overnight shift **cannot perform a self check-out on Day 2**. The update matches 0 rows under RLS. Under current behavior, overnight shifts that cross midnight must be resolved via **Attendance Regularisation** submitted to the employee's manager.
* **Governance Dependency:** BAIF State Operations Manager must decide whether to:
  - *Option A:* Retain current security posture (overnight shifts require manager regularisation).
  - *Option B:* Amend the RLS update policy to permit self check-out within a 24-hour sliding window (`attendance_date >= CURRENT_DATE - INTERVAL '1 day'`).

### 2.6 Attendance Regularisation Resubmission Limits (DEC-02 / DAT-02)
* **Status:** **PENDING REVIEW** by BAIF HR Committee.
* **Implementation Status:** Partial unique index `uq_regularisation_active_punch` enforces uniqueness only on `('DRAFT', 'SUBMITTED', 'APPROVED')`. Once a request enters `'REJECTED'` or `'CANCELLED'`, the index releases the date, technically enabling **Option A (Uncapped Resubmission with Full Audit Lineage)**.
* **Audit Finding:** While Option A is technologically operational, Option B (3-attempt cap with HR escalation) has not been ruled out by the HR Committee. Option A must not be documented as finalized policy.

---

## 3. Database Integrity and Security Verification

### 3.1 Migration Safety & Schema Compatibility
* **Migration Inspected:** [20261027000001_phase6_attendance_and_geofencing.sql](file:///Users/MAYANKRAJ/Desktop/HRMIS/supabase/migrations/20261027000001_phase6_attendance_and_geofencing.sql)
* **Live Setup Synchronization:** [supabase/live_database_setup.sql](file:///Users/MAYANKRAJ/Desktop/HRMIS/supabase/live_database_setup.sql) (Lines 2023–2176).
* **Safety Invariant:** 100% additive DDL. Uses `ADD COLUMN IF NOT EXISTS`, `DROP CONSTRAINT IF EXISTS`, and `CREATE INDEX IF NOT EXISTS`. Zero destructive commands (`DROP TABLE`, `TRUNCATE`, or column removals).
* **Synchronized Indexes:**
  - `idx_attendance_work_location` on `attendance_records(work_location_type)`
  - `idx_attendance_is_regularised` on `attendance_records(is_regularised) WHERE is_regularised = TRUE`
  - `idx_attendance_geofence_status` on `attendance_records(is_within_geofence) WHERE is_within_geofence = FALSE`
  - `idx_regularisations_pending_approval` on `attendance_regularisations(approval_status) WHERE approval_status = 'SUBMITTED'`

### 3.2 Constraint & Trigger Verification

```mermaid
graph TD
    A["Employee Check-In / Check-Out"] --> B["CHECK chk_attendance_checkout_after_checkin"]
    B --> C["TRIGGER trg_calc_attendance_hours"]
    C --> D["Compute total_hours (fn_calc_attendance_hours)"]
    D --> E["TRIGGER trg_audit_attendance_records"]
    E --> F["Append to system_activity_logs (fn_record_audit_log)"]
    
    G["Manager Approves Regularisation"] --> H["TRIGGER trg_apply_attendance_regularisation"]
    H --> I["fn_apply_approved_attendance_regularisation (SECURITY DEFINER)"]
    I --> J["Atomic UPSERT on attendance_records (status='PRESENT', is_regularised=TRUE)"]
    J --> E
```

1. **Working Hours Calculation (`fn_calc_attendance_hours`):**
   Executes `BEFORE INSERT OR UPDATE OF check_in_time, check_out_time`. Computes net duration in decimal hours rounded to 2 decimal places.
2. **Atomic Regularisation Approval (`fn_apply_approved_attendance_regularisation`):**
   Executes `BEFORE UPDATE ON attendance_regularisations`. Operates as `SECURITY DEFINER` with fixed `search_path = public, auth`. When `approval_status` transitions to `'APPROVED'`, it atomically updates existing attendance or inserts a new regularised record, setting `is_regularised = TRUE` and `regularised_by_id = NEW.approved_by_id`.
3. **Audit Logging (`trg_audit_attendance_records`):**
   Executes `AFTER INSERT OR UPDATE OR DELETE ON attendance_records`, recording actor, timestamp, differential `old_data`/`new_data` snapshots to `system_activity_logs`.

### 3.3 Seven-Role Authorization & Separation of Duties

| Role | Attendance Punch | View Scope | Regularisation Request | Regularisation Approval | CSV Export |
| :--- | :---: | :--- | :---: | :---: | :---: |
| **`SUPER_ADMIN`** | Denied | Org-Wide (Active & Inactive) | Denied | Allowed (Escalated) | Full Org-Wide |
| **`PROGRAMME_MANAGER`** | Denied | Scoped to Assigned Projects | Denied | Allowed (Direct Reports) | Project Scoped |
| **`STATE_MANAGER`** | Denied | Scoped to Gujarat State Staff | Denied | Allowed (Direct Reports) | State Scoped |
| **`DISTRICT_MANAGER`** | Denied | Scoped to District Staff | Denied | Allowed (District Reports) | District Scoped |
| **`BLOCK_MANAGER`** | Own Punch | Scoped to Block Staff | Own Regularisation | Allowed (Field Reports; Anti-Self) | Block Scoped |
| **`MIS_MANAGER`** | Denied | Org-Wide Read (Active) | Denied | Denied | Org-Wide (Masked) |
| **`EMPLOYEE`** | Own Punch | Own Punches Only | Own Regularisation | Denied | Own Punches |

* **Separation of Duties Verification:**
  - Manager cannot self-approve regularisation requests: Guaranteed by PostgreSQL RLS (`employee_id != get_auth_employee_id()`) and verified by Integration Test 12.
  - Subordinate cannot approve manager requests: Scoped to direct reporting chain or assigned geography.
  - Peer isolation: Ordinary employees attempting to query peer attendance return zero rows.

---

## 4. Geofencing & Offline Behavior Review

### 4.1 Telemetry, Geofencing, and Exception Handling
1. **Office Mode vs Field Mode:**
   - Office mode requires proximity to one of the registered BAIF offices. The Haversine distance is calculated against all registered offices to find the nearest facility.
   - Field mode allows field workers to record punches with advisory GPS capture, recording the cluster coordinates and accuracy radius.
2. **Hardware Exception Handling:**
   - **Permission Denied / GPS Unavailable:** The UI transitions into diagnostic guidance mode. It does not fabricate coordinates. It provides the user with clear instructions to enable location or submit an attendance regularisation ticket.
   - **Mock Location Detection:** Android and iOS mock location flags (`isMockLocation = true`) are captured by `PlatformBridge`. If mock location is detected, office geofence verification is invalidated.

### 4.2 Offline Queue & Synchronization Robustness
1. **Durable Persistence:** Offline punches are written to IndexedDB via `offlineStore`. The queue survives browser reloads, device reboots, and network loss.
2. **Idempotency De-duplication:** Every offline punch assigns a UUID `client_mutation_id`. When synchronized, if the server returns HTTP 409 or PostgreSQL error `23505` matching `client_mutation_id`, `syncEngine` treats it as a duplicate delivery and safely marks the mutation as `SYNCHRONIZED`.
3. **Clock Skew Rejection:** If client device time is tampered $> 10\text{ minutes}$ into the future, `syncEngine` rejects the mutation with `VALIDATION_ERROR` to prevent pre-dated time fraud.
4. **Out-of-Order Execution Safeguards:** When multiple mutations exist for the same day (e.g. check-in followed by check-out while offline), mutations are queued with monotonic timestamps and synchronized sequentially.

### 4.3 Scenarios Requiring Physical Device Testing

The following native hardware scenarios **cannot be verified in desktop browsers or node-based PGlite runners** and require physical device validation:

| Test Scenario | Native Target | Physical Conditions / Hardware Dependency | Status |
| :--- | :--- | :--- | :---: |
| **GNSS Satellite Lock Under Deep Canopy** | Android / iOS | Field testing in dense forest areas of Dahod/Panchmahal with degraded satellite signal ($> 100\text{m}$ accuracy dilution). | **PENDING FIELD TRIAL** |
| **OS Background Process Termination** | Android 12+ | Testing aggressive OEM battery optimization (Xiaomi MIUI, Samsung OneUI) killing sync tasks during background network restoration. | **PENDING FIELD TRIAL** |
| **Native Mock Location Spoofing** | Android | Developer Options mock location app running (e.g. Fake GPS) to confirm native Capacitor geolocation flag rejection. | **PENDING FIELD TRIAL** |
| **Airplane Mode Sudden Cutover** | Android / iOS | Toggling Airplane Mode during an active HTTP check-in flight to verify IndexedDB fallback without duplicate record creation. | **PENDING FIELD TRIAL** |
| **Low-End Hardware Memory Pressure** | Budget Android (< 3GB RAM) | Verifying DOM responsiveness and camera/location bridge memory overhead on entry-level field devices. | **PENDING FIELD TRIAL** |

---

## 5. Verification Suite Execution Results

All verification commands were executed on macOS (Darwin 24.6.0) with Node.js v20.12.0 and npm 10.5.0:

### 5.1 Verification Commands Summary

```
================================================================================
QUALITY GATE VERIFICATION SUMMARY (October 27, 2026)
================================================================================
1. Full Regression Test Suite (npm test):
   - Command: node --test tests/*.test.mjs
   - Result: 110 passed, 0 failed, 0 skipped across 8 test suites (1600ms)

2. Dedicated Attendance Module Integration Suite (npm run test:attendance):
   - Command: tsx --test tests/attendance-module-integration.test.mjs
   - Result: 17 passed, 0 failed, 0 skipped (816ms)
   - Engine: PostgreSQL 16+ via @electric-sql/pglite with all 10 migrations active

3. TypeScript Compilation (npm run type-check):
   - Command: tsc --noEmit
   - Result: 0 errors across all 117 source files

4. ESLint Static Analysis (npm run lint):
   - Command: next lint
   - Result: No ESLint warnings or errors

5. Next.js Web Production Build (npm run build:web):
   - Command: next build
   - Result: 16 static/SSG pages generated successfully including /attendance (17.8 kB)

6. Mobile Static Export Build (npm run build:mobile):
   - Command: NEXT_PUBLIC_APP_TARGET=mobile next build
   - Result: Exported static HTML/JS bundle to out/ for Capacitor wrapping

7. Capacitor Native Synchronization:
   - Command: npx cap sync android && npx cap copy ios
   - Result: Android assets synced (5 plugins), iOS assets copied to ios/App/App/public
================================================================================
```

### 5.2 Breakdown of Attendance Integration Tests (17/17 Passing)

| Test # | Test Name | Key Invariant Verified | Result |
| :---: | :--- | :--- | :---: |
| **0** | PostgreSQL Engine Bootstrap | Applied all 10 sequential database migrations in memory | **PASS** |
| **1** | Geographic & Employee Seed | Provisioned multi-role hierarchy, projects, and district staff | **PASS** |
| **2** | Online Check-In & Office Geofence | Office punch inside 100m geofence evaluated and recorded | **PASS** |
| **3** | Online Check-Out & Auto Hours | `fn_calc_attendance_hours` trigger computes 8.5 hours | **PASS** |
| **4** | Field Attendance with Advisory GPS | Work location `'FIELD'` with advisory cluster GPS lock | **PASS** |
| **5** | Duplicate Check-In Prevention | Constraint `uq_attendance_emp_date` blocks second check-in | **PASS** |
| **6** | Inverted Check-Out Time Rejection | `chk_attendance_checkout_after_checkin` blocks invalid time | **PASS** |
| **7** | Idempotency Key De-duplication | Unique index `idx_attendance_client_mutation_id` de-duplicates | **PASS** |
| **8** | Cross-Employee Punch Denial | RLS blocks inserting attendance for other employees | **PASS** |
| **9** | Cross-Employee Read Isolation | Peers cannot read records; Block Manager sees direct reports | **PASS** |
| **10** | Regularisation Lifecycle (DAT-02) | Partial index `uq_regularisation_active_punch` permits resubmission | **PASS** |
| **11** | Regularisation Approval Trigger | `fn_apply_approved_attendance_regularisation` updates attendance row | **PASS** |
| **12** | Separation of Duties (SEC-03) | Manager self-approval prohibited; updates 0 rows under RLS | **PASS** |
| **13** | Haversine Distance Precision | Distance formulas verify within millimeter accuracy | **PASS** |
| **14** | Punctuality & Grace Periods | 09:25 Present, 09:50 Late, 14:00 Half-Day verified | **PASS** |
| **15** | Full Audit Logging Attribution | `trg_audit_attendance_records` records inserts/updates to audit table | **PASS** |
| **99** | Engine Cleanup | Closes isolated database cleanly | **PASS** |

### 5.3 Hosted Supabase vs. Isolated PostgreSQL Engine Distinction

> [!WARNING]
> **Essential Architectural Distinction:**
> All 110 automated tests were executed against an in-process PostgreSQL 16 engine (`@electric-sql/pglite`). 
> While this validates pure PostgreSQL DDL, triggers, check constraints, partial indexes, and RLS policies, it **does not validate hosted Supabase infrastructure**:
> - Supabase GoTrue Auth token issuance and network refresh cycles have not been end-to-end tested.
> - Network latency over rural cellular links (2G/3G) to Supabase Cloud Frankfurt/Mumbai regions was not evaluated.
> - Staging schema migration `20261027000001_phase6_attendance_and_geofencing.sql` must be applied to the hosted Supabase instance before user acceptance testing.

---

## 6. Remaining Defects, Technical Limitations, and Operational Risks

### 6.1 Architectural & Operational Risks
1. **Risk 1: Uncalibrated Office Geofences:**
   Because registered office coordinates in `src/config/attendance.ts` are prototype centroids, staff attempting office punches on Day 1 of deployment may be falsely flagged as out-of-bounds.
2. **Risk 2: Overnight Shift Self-Checkout Lockout:**
   Under RLS policy `"Attendance update policy"`, an employee working past midnight cannot self check-out on Day 2 without manager regularisation.
3. **Risk 3: Unratified Punctuality Thresholds:**
   The 09:45 AM grace period and 13:30 PM half-day cutoff are unratified defaults. If BAIF HR policies dictate different shift hours, configuration adjustments will be required.
4. **Risk 4: Hosted Staging Migration Application:**
   Migration `20261027000001_phase6_attendance_and_geofencing.sql` has been verified in local PostgreSQL and documented in `live_database_setup.sql`, but must be pushed to the hosted Supabase project.
5. **Risk 5: Physical Hardware Field Validation:**
   Native GNSS performance on budget Android devices in remote tribal forest areas remains unvalidated.

---

## 7. Concrete Remediation & Transition Roadmap

Prior to production pilot rollout, the following operational steps must be completed:

1. **Step 1: Apply Migration to Hosted Supabase Staging:**
   Execute migration `20261027000001_phase6_attendance_and_geofencing.sql` in the Supabase SQL Editor or push via Supabase CLI:
   ```bash
   npx supabase db push
   ```
2. **Step 2: Collect Survey-Grade Office Coordinates:**
   BAIF Gujarat District Coordinators must record exact GPS coordinates at physical office entrances for Ahmedabad, Dahod, Jhalod, Surat, and Godhra, and update [src/config/attendance.ts](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/config/attendance.ts).
3. **Step 3: Convene Stakeholder Policy Review:**
   Present Decisions DEC-01 (Overnight Shifts), DEC-02 (Regularisation Limits), and FS-DEC-01 to FS-DEC-03 (Punctuality & Geofence Radii) to the BAIF HR & Operations Committee for formal sign-off.
4. **Step 4: Conduct Physical Device Field Pilot:**
   Deploy the Capacitor Android build (`apk`) to 5 field coordinators in Dahod and Jhalod blocks to conduct real-world offline punch and synchronization trials.

---

## 8. Final Acceptance Recommendation & Sign-Off Verdict

### **FINAL RECOMMENDATION: ACCEPTED WITH EXPLICIT LIMITATIONS**

#### Accepted Components:
1. **Database Foundation:** Migration `20261027000001_phase6_attendance_and_geofencing.sql` is fully verified, non-destructive, and indexed.
2. **Automated Working Hours & Regularisation Triggers:** Triggers `fn_calc_attendance_hours` and `fn_apply_approved_attendance_regularisation` operate correctly.
3. **Seven-Role Authorization & Separation of Duties:** RLS policies prevent self-punching for others, enforce anti-self-approval on regularisations, and isolate data across reporting hierarchies.
4. **Offline Queue & Sync Engine:** IndexedDB storage, UUID idempotency, clock skew guards, and backoff retries pass all automated tests.
5. **Full Code Quality Standards:** 110/110 tests pass, TypeScript compiles with 0 errors, ESLint passes with 0 warnings, Next.js web build, static mobile export, and Capacitor synchronization complete cleanly.

#### Explicit Limitations:
1. **Hosted Supabase Staging Network Validation Pending:** Integration tests were run against in-process PostgreSQL 16; hosted Supabase testing remains pending.
2. **Physical Hardware Field Trials Pending:** Native device GNSS performance in remote rural areas has not been physically validated.
3. **Survey-Grade Office Coordinates Required:** Prototype coordinates in configuration must be replaced with surveyed coordinates.
4. **Overnight Shift Checkout Policy Pending Decision:** Next-day check-out currently requires regularisation due to RLS policy constraints.
5. **Business Policy Ratification Pending:** Punctuality grace periods (09:45), half-day cutoffs (13:30), geofence radii (100m), and regularisation resubmission caps await formal BAIF committee approval.

---

**In accordance with instructions:**
- No code has been deployed to production.
- No destructive database operations were executed.
- Phase 7 (Field Activities & DAR Module) has NOT been started.
- Execution has halted upon completion of this review, awaiting explicit user acceptance.
