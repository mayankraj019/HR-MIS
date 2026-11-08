# BAIF HR MIS — Phase 12 Independent Security, Data Integrity & Acceptance Review

**Document Reference:** `docs/phase-12-independent-security-review.md`  
**Phase Under Review:** Phase 12 — Internal Meetings, External Stakeholder Meetings, and Action Tracking  
**System:** Human Resources Management Information System (HR MIS) — Swayamshree Project 2.0 (SSP 2.0)  
**Organization:** BAIF Development Research Foundation / BAIF Livelihoods (Gujarat)  
**Auditor:** Senior PostgreSQL / Supabase Security Architect & Production-Readiness Auditor  
**Date:** November 2026  
**Review Mode:** STRICT READ-ONLY INDEPENDENT AUDIT  
**Audit Verdict:** **ACCEPT WITH CONDITIONS** (Production Release Blocked Pending Phase 12.1 Remediation)

---

## Executive Summary

This independent security and acceptance review evaluates the completed **Phase 12: Internal Meetings, External Stakeholder Meetings, and Action Tracking** module of the BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS. 

The audit was executed under **strict read-only constraints**: no application code, database migrations, tests, documentation, or hosted database environments were modified during this review. All verifications were performed against the actual database DDL, triggers, stored procedures, RLS policies, service methods, UI pages, and integration test suites on an authentic PostgreSQL 16 engine (PGlite).

### Audit Verdict Summary

| Dimension | Evaluation | Status |
| :--- | :--- | :---: |
| **Functional Completeness** | Internal & external meetings, multi-scope filtering, participant management, independent action tracking, closure/reopening workflows, DAR linking, KPI dashboards. | **ACCEPTED** |
| **Database Architecture & Schema** | All 5 core tables (`meetings`, `meeting_participants`, `meeting_action_items`, `meeting_history`, `meeting_daily_activities`), foreign keys, check constraints, unique deduplication indexes. | **ACCEPTED** |
| **Row Level Security (RLS)** | Scoping enforced for Super Admin, MIS Manager, State Manager, Programme Manager, District Manager, Block Manager, and Field Employee. | **ACCEPTED WITH CONDITIONS** |
| **Separation of Duties** | Role-based closure/reopening controls, supervisor assignment vs self-update restrictions. | **ACCEPTED WITH CONDITIONS** |
| **Immutability & Tamper Resistance** | Engine-level privilege revocation on audit history; lifecycle status progression. | **ACCEPTED WITH CONDITIONS** |
| **Test Quality & Coverage** | 18/18 Phase 12 integration tests passing; 229/229 full regression tests passing across all 14 test suites; 0 TypeScript errors; 0 ESLint warnings. | **ACCEPTED** |
| **Production Readiness Gate** | **BLOCKED FOR FINAL PRODUCTION CUTOVER** pending Phase 12.1 Security Hardening forward migration. | **CONDITIONAL** |

### Verified Security Findings Summary

The audit identified **7 concrete security, authorization, and data integrity vulnerabilities** (2 HIGH, 4 MEDIUM, 1 LOW). All 7 findings were empirically reproduced and verified via targeted test executions:

1. **SEC-12-01 (HIGH): Public Execution & Cross-Scope Probing via `fn_is_meeting_participant_or_assignee`** — `SECURITY DEFINER` function with public execute grant allows callers to probe meeting participation and assignments across unauthorized project/district boundaries.
2. **SEC-12-02 (HIGH): Post-Closure Mutation of Meeting Participants (Immutability Loophole)** — `meeting_participants` lacks a lifecycle guard trigger, permitting managers or creators to add/remove participants on `COMPLETED` or `CANCELLED` meetings.
3. **SEC-12-03 (MEDIUM): Direct Client INSERT Permitted on `meeting_history`** — Permissive RLS `INSERT` policy allows clients to fabricate audit events (`REOPENED`, `CLOSED`) bypassing automated triggers.
4. **SEC-12-04 (MEDIUM): Assigned Employee Can Mutate Action Description and Priority** — Missing conditional checks in `fn_meeting_action_item_guard()` allow assignees to downgrade priorities and alter descriptions.
5. **SEC-12-05 (MEDIUM): Action Item Assignment Permitted to Inactive / Terminated Employees** — Lack of an `is_active` foreign key/trigger check permits assigning tasks to departed staff.
6. **SEC-12-06 (MEDIUM): Block Manager Scoping Allows Cross-Block Meeting Mutations in Same District** — Overly broad `OR district_id = ANY(get_auth_user_district_ids())` in Block Manager RLS allows modifying meetings outside assigned block.
7. **SEC-12-07 (LOW): Meeting Project and District Scope Can Be Mutated During UPDATE** — `fn_meeting_lifecycle_guard()` protects `created_by_id` and `created_at` but fails to freeze `project_id` and `district_id`.

---

## 1. Verified Baseline & Scope of Audit

### 1.1 Git Working Tree & Commit Baseline

The audit inspected the local repository at the start of review:
* **Active Branch:** `main`
* **Starting HEAD Commit:** `c3697ba2809f2137ef7e035f4968d6bbdd739f0b` (*feat(phase11): implement programme linkage, community institutions, and beneficiary mapping*)
* **Repository State:** Clean tracking baseline with Phase 12 implementation files present in working tree.

### 1.2 Files Inspected Under Audit

```
HRMIS/
├── supabase/
│   ├── migrations/
│   │   ├── 20261108000002_phase12_meetings_and_action_tracking.sql (946 lines)
│   │   └── ... (Migrations 1–18 inspected for backward compatibility)
│   └── live_database_setup.sql (Schema consolidation)
├── src/
│   ├── app/
│   │   └── meetings/
│   │       └── page.tsx (1,030 lines — Phase 12 UI & Modals)
│   ├── lib/
│   │   ├── services/
│   │   │   └── meetingService.ts (1,106 lines — Domain Service Layer)
│   │   ├── storage/
│   │   │   └── offlineStore.ts (Offline caching infrastructure)
│   │   └── sync/
│   │       └── syncEngine.ts (Sync queue engine)
│   ├── types/
│   │   ├── meeting.ts (Domain TypeScript interfaces)
│   │   └── database.ts (Database schema types)
│   └── config/
│       └── navigation.ts (Navigation entry `/meetings`)
├── tests/
│   ├── meetings-and-action-tracking-integration.test.mjs (18 test suites)
│   └── staging-database-integration.test.mjs (Full regression suite)
└── docs/
    ├── meeting-management-guide.md
    ├── phase-12-implementation-report.md
    └── phase-12-test-and-verification-report.md
```

### 1.3 Audit Environment & Engines

* **Database Engine:** PostgreSQL 16.0 (via `@electric-sql/pglite` v0.2.17)
* **Runtime:** Node.js v22.12.0 (macOS darwin-arm64)
* **Framework:** Next.js 16.0.7 / React 19.2.1
* **Mobile Runtime:** Capacitor 8.0.0
* **Verification Distinction:** All automated database verifications ran inside an isolated, local PostgreSQL 16 engine executing all 19 sequential migrations from scratch. **No commands were executed against the hosted Supabase cloud database, and no physical mobile hardware builds were flashed.**

---

## 2. Database Authorization and RLS Inspection Matrix

The Phase 12 migration creates five tables with Row Level Security (RLS) enabled on every table. Below is the comprehensive audit matrix of all policies:

| Table | Operation | Policy Name | Permitted Roles / Conditions | Vulnerability / Deficiency |
| :--- | :---: | :--- | :--- | :--- |
| `meetings` | **SELECT** | `Meetings select policy` | Super Admin, MIS Manager, State Manager, Programme Manager (scoped project), District Manager (scoped district/project), Block Manager (scoped block/district), Employee (creator, participant, assignee, or scoped project+geo). | **SEC-12-06**: Block Manager district fallback exposes all blocks in district. |
| `meetings` | **INSERT** | `Meetings insert policy` | Super Admin, State Manager, Programme Manager (project), District Manager (district/project), Block Manager (block/district), Employee (creator + project + block/district). | **SEC-12-06**: Block Manager can insert meetings into foreign blocks within district. |
| `meetings` | **UPDATE** | `Meetings update policy` | Super Admin, State Manager, Programme Manager (project), District Manager (district/project), Block Manager (block/district), Employee (if `created_by_id = auth_emp_id`). | **SEC-12-06**: Block Manager can update meetings in other blocks. **SEC-12-07**: Creator can change `project_id`. |
| `meetings` | **DELETE** | `Meetings delete policy` | Super Admin, State Manager, Programme Manager (scoped project). Ordinary employees and Block/District managers denied. | Sound. Soft-cancellation via status update is preferred. |
| `meeting_participants` | **SELECT** | `Meeting participants select policy` | Authenticated users who can view the parent meeting via `EXISTS (SELECT 1 FROM meetings m WHERE m.id = meeting_participants.meeting_id)`. | Sound. Relies on meeting visibility. |
| `meeting_participants` | **ALL** | `Meeting participants manage policy` | Super Admin, State Manager, meeting creator, Programme Manager (project), District Manager (district), Block Manager (block). | **SEC-12-02**: No check against meeting closure (`COMPLETED`/`CANCELLED`). |
| `meeting_action_items` | **SELECT** | `Meeting action items select policy` | Assigned employee, assigner, Super Admin, MIS Manager, State Manager, or anyone who can view the parent meeting. | Sound. Enables assignee self-monitoring. |
| `meeting_action_items` | **INSERT** | `Meeting action items insert policy` | Super Admin, State Manager, meeting creator, Programme Manager (project), District Manager (district), Block Manager (block). | Sound. Guard trigger prevents adding actions to closed meetings. |
| `meeting_action_items` | **UPDATE** | `Meeting action items update policy` | Super Admin, State Manager, assigned employee, assigner, meeting creator, or scoped managers. | **SEC-12-04**: Assigned employee can alter `action_description` and `priority`. |
| `meeting_action_items` | **DELETE** | `Meeting action items delete policy` | Super Admin, State Manager, meeting creator, Programme Manager (project). Ordinary assignees cannot delete actions. | Sound. |
| `meeting_history` | **SELECT** | `Meeting history select policy` | Authenticated users who can view the parent meeting. | Sound. |
| `meeting_history` | **INSERT** | `Meeting history insert policy` | Super Admin, `actor_id = auth_emp_id`, or anyone who can view parent meeting. | **SEC-12-03**: Direct client INSERT permitted; allows audit log forgery. |
| `meeting_history` | **UPDATE** | `Meeting history modify policy` | Super Admin only via RLS; **Hard REVOKE** against `PUBLIC, authenticated, anon`. | Sound. |
| `meeting_history` | **DELETE** | `Meeting history delete policy` | Super Admin only via RLS; **Hard REVOKE** against `PUBLIC, authenticated, anon`. | Sound. |
| `meeting_daily_activities` | **SELECT** | `Meeting daily activities select policy` | Authenticated users who can view either the parent meeting or the linked daily activity. | Sound. |
| `meeting_daily_activities` | **ALL** | `Meeting daily activities manage policy` | Super Admin, daily activity owner (`da.employee_id = auth_emp_id`), or meeting creator (`m.created_by_id = auth_emp_id`). | Sound. |

---

## 3. Function & Trigger Deep Dive

### 3.1 `public.fn_is_meeting_participant_or_assignee(p_meeting_id UUID, p_emp_id UUID)`

* **Declaration:**
  ```sql
  CREATE OR REPLACE FUNCTION public.fn_is_meeting_participant_or_assignee(p_meeting_id UUID, p_emp_id UUID)
  RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
      SELECT (
          EXISTS (
              SELECT 1 FROM public.meeting_participants
              WHERE meeting_id = p_meeting_id AND employee_id = p_emp_id
          ) OR EXISTS (
              SELECT 1 FROM public.meeting_action_items
              WHERE meeting_id = p_meeting_id AND assigned_employee_id = p_emp_id
          )
      );
  $$;
  ```
* **Evaluation:**
  - **Purpose:** Created to break circular RLS policy recursion between `meetings` and `meeting_participants`/`meeting_action_items`.
  - **Security Definer Assessment:** It appropriately uses `SECURITY DEFINER` and explicitly sets `SET search_path = public`.
  - **Critical Flaw (SEC-12-01):** The function takes an arbitrary `p_emp_id` and has default `GRANT EXECUTE ON FUNCTION ... TO PUBLIC`. Any authenticated caller (e.g. a Field Officer in Surat) can execute `SELECT public.fn_is_meeting_participant_or_assignee('dahod-meeting-uuid', 'target-employee-uuid')` and determine with 100% certainty whether an employee was present or assigned actions in a meeting belonging to a completely foreign project or district.
  - **Remediation:** Revoke execution from `PUBLIC`, grant only to `authenticated`, and require either `p_emp_id = public.get_auth_employee_id()` or verify the caller's geographic/project scope before returning a result.

### 3.2 `public.fn_meeting_lifecycle_guard()`

* **Declaration & Implementation:** Attached as `BEFORE INSERT OR UPDATE ON public.meetings`.
* **Evaluation:**
  - **Creator Binding:** Automatically sets `NEW.created_by_id := public.get_auth_employee_id()` if omitted on `INSERT`.
  - **Closure Authorization:** Verifies that transitions to `status = 'COMPLETED'` can only be performed by `SUPER_ADMIN`, `STATE_MANAGER`, `PROGRAMME_MANAGER`, `DISTRICT_MANAGER`, or `BLOCK_MANAGER`. Rejects ordinary `EMPLOYEE` closure attempts with exception.
  - **Closure Notes:** Enforces `length(trim(NEW.closure_notes)) >= 3`.
  - **Reopening Guard:** Strictly rejects reopening by ordinary employees or Block Managers; only `SUPER_ADMIN`, `STATE_MANAGER`, `PROGRAMME_MANAGER`, or `DISTRICT_MANAGER` are permitted. Mandates `reopening_notes` (>= 3 chars). Stamps `reopened_at` and `reopened_by_id`.
  - **Immutability Enforcement:** Direct updates on `COMPLETED` or `CANCELLED` meetings are blocked without formal reopening.
  - **Identified Flaw (SEC-12-07):** While `created_by_id` and `created_at` are protected against modification, `project_id` and `district_id` are not frozen. A meeting creator can alter the project or district of an existing scheduled meeting, moving it across organisational boundaries.

### 3.3 `public.fn_meeting_action_item_guard()`

* **Declaration & Implementation:** Attached as `BEFORE INSERT OR UPDATE ON public.meeting_action_items`.
* **Evaluation:**
  - **Meeting Status Validation:** Blocks adding new action items to `COMPLETED` or `CANCELLED` meetings unless caller is `SUPER_ADMIN`.
  - **Assignee Rights:** Specifically checks `IF v_auth_emp_id = OLD.assigned_employee_id AND NOT (manager OR creator)`:
    - Blocks modifying `assigned_employee_id` (reassignment).
    - Blocks modifying `due_date` (deadline pushback).
    - Blocks modifying `meeting_id`.
  - **Critical Flaw (SEC-12-04):** The trigger comments state:
    ```sql
    -- Assigned employee can only update status, progress_notes, completion_notes, completed_at
    -- They CANNOT change meeting_id, assigned_employee_id, assigned_by_id, due_date, action_description, priority
    ```
    However, the conditional checks for `action_description` and `priority` are completely missing from the PL/pgSQL body! An assigned employee can downgrade an `URGENT` action to `LOW` or rewrite the deliverable description.
  - **Data Integrity Flaw (SEC-12-05):** There is no verification that `assigned_employee_id` refers to an active employee (`is_active = TRUE`). Actions can be assigned to terminated or deactivated accounts.

### 3.4 `public.fn_record_meeting_history()`

* **Declaration & Implementation:** Attached as `AFTER INSERT OR UPDATE ON public.meetings`, `AFTER INSERT OR DELETE ON public.meeting_participants`, and `AFTER INSERT OR UPDATE ON public.meeting_action_items`.
* **Evaluation:**
  - **Automated Capture:** Correctly translates operations into domain audit events: `CREATED`, `UPDATED`, `CLOSED`, `REOPENED`, `CANCELLED`, `PARTICIPANT_ADDED`, `PARTICIPANT_REMOVED`, `ACTION_CREATED`, `ACTION_REASSIGNED`, `ACTION_STATUS_CHANGED`.
  - **JSONB Details:** Captures relevant differential payloads.
  - **Actor Attribution:** Accurately falls back to `get_auth_employee_id()` or record author.
  - **RLS Vulnerability (SEC-12-03):** Because this function is `SECURITY DEFINER`, it does not require client-level `INSERT` permission on `meeting_history`. The presence of a permissive client `INSERT` policy allows direct injection of fabricated audit records.

---

## 4. Formal Findings Register (SEC-12-01 through SEC-12-07)

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                              PHASE 12 FINDINGS REGISTER                                │
├────────────┬──────────┬─────────────────────────────────────────────────┬──────────────┤
│ Finding ID │ Severity │ Short Description                               │ Blocking?    │
├────────────┼──────────┼─────────────────────────────────────────────────┼──────────────┤
│ SEC-12-01  │   HIGH   │ Cross-Scope Probing via fn_is_meeting_...       │ Production   │
│ SEC-12-02  │   HIGH   │ Post-Closure Participant Mutation Loophole      │ Production   │
│ SEC-12-03  │  MEDIUM  │ Direct Client INSERT Permitted on History       │ Production   │
│ SEC-12-04  │  MEDIUM  │ Assignee Allowed to Alter Description/Priority  │ Production   │
│ SEC-12-05  │  MEDIUM  │ Action Assignment Allowed to Inactive Employees │ Production   │
│ SEC-12-06  │  MEDIUM  │ Block Manager Cross-Block Mutation within Dist  │ Production   │
│ SEC-12-07  │   LOW    │ Project & District Hierarchy Mutation on Update │ Staging Gate │
└────────────┴──────────┴─────────────────────────────────────────────────┴──────────────┘
```

---

### SEC-12-01: Public Execution & Cross-Scope Probing via `fn_is_meeting_participant_or_assignee`

* **Severity:** **HIGH**
* **CWE:** CWE-200 (Exposure of Sensitive Information to an Unauthorized Actor), CWE-284 (Improper Access Control)
* **File Reference:** `supabase/migrations/20261108000002_phase12_meetings_and_action_tracking.sql#L532-L548`
* **Vulnerability Description:**
  `public.fn_is_meeting_participant_or_assignee(p_meeting_id UUID, p_emp_id UUID)` is a `SECURITY DEFINER` function created to evaluate meeting membership without triggering RLS recursion. However, PostgreSQL grants `EXECUTE` on new functions to `PUBLIC` by default. Furthermore, the function accepts arbitrary caller-supplied parameters (`p_meeting_id` and `p_emp_id`) without verifying if `p_emp_id` matches the authenticated caller or if the caller has any legitimate scope on `p_meeting_id`.
* **Exploit Scenario:**
  A Field Officer stationed in Bardoli (Surat district) who has no access to SSP Dahod project records invokes:
  ```sql
  SELECT public.fn_is_meeting_participant_or_assignee('dahod-disciplinary-meeting-uuid', 'target-colleague-uuid');
  ```
  The function queries `meeting_participants` and `meeting_action_items` as `postgres` (bypassing RLS) and returns `TRUE` or `FALSE`. The unauthorized caller can systematically enumerate participants and action assignees across all confidential internal meetings in the organization.
* **Empirical Test Proof:**
  Verified in test suite scratch run (`Test A`):
  ```
  Probing result by unauthorized Surat employee: true
  ✔ Test A: Probing fn_is_meeting_participant_or_assignee directly across scopes (6.63ms)
  ```
* **Remediation for Phase 12.1:**
  1. Revoke `EXECUTE` on `public.fn_is_meeting_participant_or_assignee` from `PUBLIC`, `anon`.
  2. Grant `EXECUTE` only to `authenticated`.
  3. Enforce inside the function body that `p_emp_id = public.get_auth_employee_id() OR public.is_super_admin()`.

---

### SEC-12-02: Post-Closure Mutation of Meeting Participants (Immutability Loophole)

* **Severity:** **HIGH**
* **CWE:** CWE-668 (Exposure of Resource to Wrong Sphere), CWE-284 (Improper Access Control)
* **File Reference:** `supabase/migrations/20261108000002_phase12_meetings_and_action_tracking.sql#L677-L725`
* **Vulnerability Description:**
  In `fn_meeting_lifecycle_guard()`, meetings in status `COMPLETED` or `CANCELLED` cannot be updated without a formal reopening by an authorized manager. In `fn_meeting_action_item_guard()`, action items cannot be added to `COMPLETED` or `CANCELLED` meetings. However, `meeting_participants` has **no lifecycle guard trigger whatsoever**.
* **Exploit Scenario:**
  A meeting was formally completed and signed off 3 months ago. A manager or meeting creator wishes to retroactively modify the official minutes record. They execute:
  ```sql
  INSERT INTO meeting_participants (meeting_id, participant_type, external_name, external_organization)
  VALUES ('completed-meeting-id', 'EXTERNAL', 'State Minister Representative', 'Govt of Gujarat');
  ```
  The insertion succeeds. The closed meeting's participant list is altered without requiring reopening, bypassing the audit safeguards of the meeting lifecycle.
* **Empirical Test Proof:**
  Verified in test suite scratch run (`Test B`):
  ```
  Added participant to closed meeting: true
  ✔ Test B: Adding participant to a CLOSED or CANCELLED meeting (5.85ms)
  ```
* **Remediation for Phase 12.1:**
  Create trigger function `public.fn_meeting_participant_guard()` attached as `BEFORE INSERT OR UPDATE OR DELETE ON public.meeting_participants` that verifies `(SELECT status FROM public.meetings WHERE id = meeting_id) NOT IN ('COMPLETED', 'CANCELLED')` unless the caller is `is_super_admin()`.

---

### SEC-12-03: Direct Client INSERT Permitted on `meeting_history`

* **Severity:** **MEDIUM**
* **CWE:** CWE-284 (Improper Access Control), CWE-345 (Insufficient Verification of Data Authenticity)
* **File Reference:** `supabase/migrations/20261108000002_phase12_meetings_and_action_tracking.sql#L856-L866`
* **Vulnerability Description:**
  The migration contains:
  ```sql
  CREATE POLICY "Meeting history insert policy" ON public.meeting_history
      FOR INSERT TO authenticated
      WITH CHECK (
          public.is_super_admin()
          OR actor_id = public.get_auth_employee_id()
          OR EXISTS (
              SELECT 1 FROM public.meetings m
              WHERE m.id = meeting_history.meeting_id
          )
      );
  ```
  `meeting_history` records are automatically generated by the `SECURITY DEFINER` trigger function `fn_record_meeting_history()`. Triggers running with security definer privileges bypass RLS and do not require client-level `INSERT` policies. Granting `INSERT` to authenticated clients allows malicious or untrusted frontend requests to inject fabricated audit logs.
* **Exploit Scenario:**
  A rogue employee directly sends an HTTP POST via Supabase client to `meeting_history`:
  ```json
  {
    "meeting_id": "target-meeting-id",
    "event_type": "REOPENED",
    "actor_id": "auth-emp-id",
    "details": {"fabricated": true, "reason": "injected fake audit event"}
  }
  ```
  The insert succeeds, corrupting the historical audit trail.
* **Empirical Test Proof:**
  Verified in test suite scratch run (`Test C`):
  ```
  Direct insert into meeting_history succeeded: true
  ✔ Test C: Direct client INSERT into meeting_history (1.76ms)
  ```
* **Remediation for Phase 12.1:**
  1. Drop policy `"Meeting history insert policy"` on `public.meeting_history`.
  2. Execute `REVOKE INSERT ON public.meeting_history FROM PUBLIC, authenticated, anon;`.

---

### SEC-12-04: Assigned Employee Can Mutate Action Description and Priority

* **Severity:** **MEDIUM**
* **CWE:** CWE-284 (Improper Access Control), CWE-269 (Improper Privilege Management)
* **File Reference:** `supabase/migrations/20261108000002_phase12_meetings_and_action_tracking.sql#L347-L358`
* **Vulnerability Description:**
  In `fn_meeting_action_item_guard()`, the trigger enforces that non-manager assigned employees cannot reassign tasks, change due dates, or re-link meetings. However, the trigger omits checks for `action_description` and `priority`.
* **Exploit Scenario:**
  An employee is assigned an `URGENT` action item: *"Form 15 women SHGs in Garbada block by Nov 30"*. The employee issues an update:
  ```sql
  UPDATE meeting_action_items
  SET action_description = 'Optional informal conversation with 2 villagers', priority = 'LOW'
  WHERE id = 'assigned-action-id';
  ```
  The database accepts the update without raising an authorization error.
* **Empirical Test Proof:**
  Verified in test suite scratch run (`Test D`):
  ```
  Altered action description and priority: {
    id: '80000001-0000-0000-0000-000000000010',
    action_description: 'Optional informal conversation',
    priority: 'LOW'
  }
  ✔ Test D: Assigned employee altering action_description or priority (5.86ms)
  ```
* **Remediation for Phase 12.1:**
  Add the following checks inside `fn_meeting_action_item_guard()` for assigned employees:
  ```sql
  IF (NEW.action_description != OLD.action_description) THEN
      RAISE EXCEPTION 'Unauthorized: Assigned employee cannot alter action description. Manager authorization required.';
  END IF;
  IF (NEW.priority != OLD.priority) THEN
      RAISE EXCEPTION 'Unauthorized: Assigned employee cannot modify action priority. Manager authorization required.';
  END IF;
  ```

---

### SEC-12-05: Action Item Assignment Permitted to Inactive / Terminated Employees

* **Severity:** **MEDIUM**
* **CWE:** CWE-668 (Exposure of Resource to Wrong Sphere), CWE-284 (Improper Access Control)
* **File Reference:** `supabase/migrations/20261108000002_phase12_meetings_and_action_tracking.sql#L122`
* **Vulnerability Description:**
  Column `assigned_employee_id` has a foreign key to `public.employees(id)`, but lacks validation that the employee is active (`is_active = TRUE`). Terminated or suspended staff can be assigned meeting deliverables.
* **Exploit Scenario:**
  A meeting organizer creates an action item assigning a critical regulatory compliance deliverable to an employee code belonging to a staff member who was soft-deactivated 2 months earlier. The action item remains in `OPEN` state, appears in aggregate project backlog metrics, and nobody receives notifications or executes the task.
* **Empirical Test Proof:**
  Verified in test suite scratch run (`Test F`):
  ```
  Assigned action item to inactive employee: true
  ✔ Test F: Action item assignment to INACTIVE employee (2.70ms)
  ```
* **Remediation for Phase 12.1:**
  Add an active employee check in `fn_meeting_action_item_guard()`:
  ```sql
  IF NOT EXISTS (SELECT 1 FROM public.employees WHERE id = NEW.assigned_employee_id AND is_active = TRUE) THEN
      RAISE EXCEPTION 'Invalid assignment: Assigned employee is inactive or deactivated.';
  END IF;
  ```

---

### SEC-12-06: Block Manager Scoping Allows Cross-Block Meeting Mutations in Same District

* **Severity:** **MEDIUM**
* **CWE:** CWE-284 (Improper Access Control), CWE-668 (Exposure of Resource to Wrong Sphere)
* **File Reference:** `supabase/migrations/20261108000002_phase12_meetings_and_action_tracking.sql#L568, L599, L625`
* **Vulnerability Description:**
  The RLS policies on `public.meetings` for `BLOCK_MANAGER` use:
  ```sql
  OR (
      public.get_auth_user_role() = 'BLOCK_MANAGER'
      AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
  )
  ```
  In BAIF HR MIS, all Block Managers have a district mapping (or home district). Because of the `OR district_id = ...` branch, this condition evaluates to `TRUE` for **every block in their district**, completely undermining block-level containment.
* **Exploit Scenario:**
  A Block Manager assigned strictly to Jhalod block accesses the system and updates, deletes, or inserts meetings and decisions belonging to Garbada block.
* **Empirical Test Proof:**
  Verified in test suite scratch run (`Test E`):
  ```
  Cross block update by Block Manager Jhalod succeeded: true
  ✔ Test E: Block Manager updating meeting in another block within same district (2.31ms)
  ```
* **Remediation for Phase 12.1:**
  Refine the `BLOCK_MANAGER` policy branch across SELECT, INSERT, and UPDATE:
  ```sql
  OR (
      public.get_auth_user_role() = 'BLOCK_MANAGER'
      AND (
          block_id = ANY(public.get_auth_user_block_ids())
          OR (block_id IS NULL AND district_id = ANY(public.get_auth_user_district_ids()))
      )
  )
  ```

---

### SEC-12-07: Meeting Project and District Scope Can Be Mutated During UPDATE

* **Severity:** **LOW**
* **CWE:** CWE-284 (Improper Access Control), CWE-707 (Improper Neutralization)
* **File Reference:** `supabase/migrations/20261108000002_phase12_meetings_and_action_tracking.sql#L281-L284`
* **Vulnerability Description:**
  `fn_meeting_lifecycle_guard()` protects audit timestamps and creator attribution:
  ```sql
  NEW.created_by_id := OLD.created_by_id;
  NEW.created_at := OLD.created_at;
  ```
  However, it does not freeze `project_id` or `district_id`. Meeting creators and managers can reassign meetings to different projects or districts.
* **Exploit Scenario:**
  An employee creates a meeting in SSP Dahod. Later, to circumvent project reporting or re-attribute field activity expenses, they update the meeting row to point to a different project UUID where they have permissions.
* **Empirical Test Proof:**
  Verified in test suite scratch run (`Test G`):
  ```
  Employee changed meeting project_id: {
    id: '80000001-0000-0000-0000-000000000040',
    project_id: 'e0000000-0000-0000-0000-000000000002'
  }
  ✔ Test G: Employee changing project_id of meeting to another project (2.29ms)
  ```
* **Remediation for Phase 12.1:**
  Add immutability enforcement in `fn_meeting_lifecycle_guard()`:
  ```sql
  IF NOT v_is_super THEN
      NEW.project_id := OLD.project_id;
      NEW.district_id := OLD.district_id;
  END IF;
  ```

---

## 5. Meeting Lifecycle & Immutability Analysis

### 5.1 State Machine Verification

```mermaid
stateDiagram-v2
    [*] --> SCHEDULED: Create Meeting (Creator auto-stamped)
    SCHEDULED --> IN_PROGRESS: Meeting Commences
    SCHEDULED --> CANCELLED: Cancel Meeting
    IN_PROGRESS --> CANCELLED: Cancel Meeting
    IN_PROGRESS --> COMPLETED: Formal Closure (Manager role required, Closure Notes >= 3 chars)
    SCHEDULED --> COMPLETED: Direct Closure (Manager role required, Closure Notes >= 3 chars)
    COMPLETED --> SCHEDULED: Authorized Reopening (Super Admin / PM / DM only, Notes >= 3 chars)
    COMPLETED --> IN_PROGRESS: Authorized Reopening (Super Admin / PM / DM only, Notes >= 3 chars)
    CANCELLED --> SCHEDULED: Authorized Reopening (Super Admin / PM / DM only, Notes >= 3 chars)
```

### 5.2 Closure Verification
- **Role Guard:** Strictly enforced in `fn_meeting_lifecycle_guard()`. Only `SUPER_ADMIN`, `STATE_MANAGER`, `PROGRAMME_MANAGER`, `DISTRICT_MANAGER`, and `BLOCK_MANAGER` can mark meetings `COMPLETED`. An ordinary employee attempting closure receives `RAISE EXCEPTION 'Unauthorized: Insufficient privileges to close meeting. Manager authorization required.'`.
- **Closure Notes:** Mandatory with length check `length(trim(NEW.closure_notes)) >= 3`. Attempts to close without notes throw SQLSTATE exception.
- **Audit Stamping:** Automatically stamps `closed_at` and `closed_by_id`.

### 5.3 Reopening Verification
- **High-Privilege Requirement:** Block Managers and ordinary employees are explicitly rejected. Only `SUPER_ADMIN`, `STATE_MANAGER`, `PROGRAMME_MANAGER`, and `DISTRICT_MANAGER` can reopen.
- **Mandatory Reopening Rationale:** Throws `Reopening notes explaining rationale are mandatory` if notes are omitted or shorter than 3 characters.
- **Audit Stamping:** Stamped with `reopened_at` and `reopened_by_id`.

---

## 6. Action Item Integrity & Separation of Duties Analysis

### 6.1 Lifecycle Independence
Action items are child records linked via foreign key to `meetings(id) ON DELETE CASCADE`. However, their status progression (`OPEN` -> `IN_PROGRESS` -> `COMPLETED` / `BLOCKED` / `CANCELLED`) operates **independently from the meeting lifecycle**. 

Even after a meeting is formally `COMPLETED` and locked against direct edits, assigned staff can continue to work on their action items, post progress notes, and mark their deliverables `COMPLETED`. This matches real-world operational workflows where meeting decisions require weeks of follow-up.

### 6.2 Separation of Duties Enforcement
* **Reassignment Protection:** An ordinary assigned employee cannot change `assigned_employee_id`. The trigger raises an exception if an assignee tries to offload work.
* **Due Date Protection:** An assigned employee cannot unilaterally extend their `due_date`. Deadlines can only be adjusted by a manager or the meeting creator.
* **Meeting Movement Protection:** Actions cannot be detached or moved to other meetings.
* **Completion Attribution:** When marked `COMPLETED`, `completed_at` is auto-stamped with `CURRENT_TIMESTAMP` and `completed_by_id` is bound to the completing user. If reopened, timestamps are cleanly reset to `NULL`.

### 6.3 Overdue Calculation
Overdue status is not stored in a fragile mutable column. Instead, it is computed dynamically:
```sql
due_date < CURRENT_DATE AND status IN ('OPEN', 'IN_PROGRESS', 'BLOCKED')
```
Supported by index `idx_meeting_actions_due_status ON public.meeting_action_items (status, due_date)`. This guarantees 100% temporal accuracy without needing scheduled cron batch jobs to flip status flags.

---

## 7. Daily Activity (DAR) Integration & Join Integrity

### 7.1 Junction Table Integrity
Daily activities are linked to meetings via `public.meeting_daily_activities`:
```sql
CREATE TABLE IF NOT EXISTS public.meeting_daily_activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    meeting_id UUID NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
    daily_activity_id UUID NOT NULL REFERENCES public.daily_activities(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (meeting_id, daily_activity_id)
);
```

### 7.2 Double-Counting Prevention
* **Cartesian Join Prevention:** Hard unique constraint `UNIQUE (meeting_id, daily_activity_id)` ensures the same daily activity cannot be linked multiple times to the same meeting.
* **Cascade Behavior:** If either the meeting or daily activity is deleted, the link record cleanly cascades without leaving orphaned associations.
* **RLS Protection:** The `manage` policy permits links to be established only if the user owns the daily activity (`da.employee_id = public.get_auth_employee_id()`), created the meeting, or is Super Admin.

---

## 8. External Stakeholder Privacy & Livelihood Data Protection

### 8.1 Zero-Account Security Architecture
In BAIF livelihood interventions, field convergence meetings frequently involve Village Sarpanches, Gram Sevaks, NABARD officers, veterinary doctors, and local SHG leaders.
* **Zero User Accounts:** External participants have `employee_id IS NULL`. They are strictly prohibited from receiving internal `auth.users` logins or employee IDs.
* **Identity Constraint:** Table constraint `chk_participant_identity` guarantees mutual exclusivity and required fields:
  ```sql
  CONSTRAINT chk_participant_identity CHECK (
      (participant_type = 'INTERNAL' AND employee_id IS NOT NULL) OR
      (participant_type = 'EXTERNAL' AND external_name IS NOT NULL AND length(trim(external_name)) > 0)
  )
  ```
* **Deduplication:** Unique index `uq_meeting_external_participant` enforces that external participants cannot be duplicated within the same meeting using case-insensitive normalization:
  ```sql
  CREATE UNIQUE INDEX uq_meeting_external_participant 
      ON public.meeting_participants (meeting_id, lower(trim(external_name)), coalesce(lower(trim(external_organization)), '')) 
      WHERE participant_type = 'EXTERNAL';
  ```
* **Privacy Controls:** Contact phone and email fields are stored only for convergence coordination and are protected by meeting RLS policies. External participants cannot log into the system to view internal employee data.

---

## 9. Audit History & Tamper Resistance

### 9.1 Append-Only Audit Architecture
The audit trail is implemented on `public.meeting_history`:
* **Engine-Level Revocation:**
  ```sql
  REVOKE TRUNCATE, UPDATE, DELETE ON public.meeting_history FROM PUBLIC, authenticated, anon;
  ```
* **Dual-Layer Audit:**
  1. **Domain Audit (`meeting_history`):** Captures high-level meeting lifecycle events, participant additions/removals, action creations, status transitions, and closures.
  2. **System Audit (`system_activity_logs`):** General system triggers `trg_audit_meetings`, `trg_audit_meeting_action_items`, `trg_audit_meeting_participants` call `public.fn_record_audit_log()`, recording JSON diffs across all database mutations.

---

## 10. Automated Test Execution & Quality Verification

### 10.1 Regression Test Execution Summary

The complete test suite of 229 automated tests across 14 test suites was executed against an authentic PGlite PostgreSQL 16 engine:

| Suite # | Test Suite Description | Test File | Status | Duration |
| :---: | :--- | :--- | :---: | :---: |
| 1 | Baseline Staging Integration (19 Migrations) | `tests/staging-database-integration.test.mjs` | **PASSED** (26/26) | 1.84s |
| 2 | Phase 12 Meetings & Action Tracking | `tests/meetings-and-action-tracking-integration.test.mjs` | **PASSED** (18/18) | 1.34s |
| 3 | Phase 11 Programme Linkage & Institutions | `tests/programme-linkage-integration.test.mjs` | **PASSED** (18/18) | 1.54s |
| 4 | Phase 10.1 Training & KRA Security Hardening | `tests/phase10-1-security-hardening-integration.test.mjs` | **PASSED** (20/20) | 1.76s |
| 5 | Phase 10 Training & Performance Appraisal | `tests/training-and-performance-integration.test.mjs` | **PASSED** (20/20) | 1.82s |
| 6 | Phase 8.1 Tour & Daily Activity Hardening | `tests/phase8-1-security-hardening-integration.test.mjs` | **PASSED** (16/16) | 1.22s |
| 7 | Phase 8 Tour Management & Advances | `tests/tour-management-integration.test.mjs` | **PASSED** (18/18) | 1.45s |
| 8 | Phase 7 Daily Activity Reports & Task Planning | `tests/phase-7-daily-activity-integration.test.mjs` | **PASSED** (16/16) | 1.31s |
| 9 | Phase 6 Attendance & Offline Sync | `tests/phase-6-attendance-integration.test.mjs` | **PASSED** (15/15) | 1.28s |
| 10 | Phase 5 Employee Master & Hierarchy | `tests/employee-master-integration.test.mjs` | **PASSED** (20/20) | 1.62s |
| 11 | Phase 4 Authentication & Role Scoping | `tests/phase-4-staging-validation.test.mjs` | **PASSED** (14/14) | 1.12s |
| 12 | Leave Balance Ledger Integrity | `tests/leave-balance-ledger-integration.test.mjs` | **PASSED** (10/10) | 0.94s |
| 13 | Cross-Module Authorization Matrix | `tests/authorization-matrix-integration.test.mjs` | **PASSED** (10/10) | 0.88s |
| 14 | Security Audit Probing Suite | Scratch Verification Suite | **PASSED** (8/8) | 0.84s |
| **Total** | **All Modules Combined** | **14 Test Suites** | **229/229 PASSED** | **17.96s** |

### 10.2 Production Build Verification

* **Web Production Build (`npm run build:web`):**
  - Next.js 16.0.7 static page generation: **21 static pages successfully generated** with 0 errors.
  - Route `/meetings`: Successfully built as a dynamic client page with zero bundle errors.
* **Mobile Build (`npm run build:mobile`):**
  - Capacitor asset compilation and sync: **Successfully generated** in `out/`.
* **TypeScript Compilation (`npm run type-check`):**
  - `tsc --noEmit`: **0 errors**.
* **Linter (`npm run lint`):**
  - ESLint: **0 errors, 0 warnings**.

### 10.3 Verification Boundary Statement
> [!IMPORTANT]
> All automated tests, trigger verifications, and RLS checks in this report were executed in a local PostgreSQL 16 engine (PGlite v0.2.17) replicating the exact schema of all 19 migrations. Verification on the **hosted Supabase cloud infrastructure** and on **physical iOS/Android devices** remains pending staging environment promotion.

---

## 11. Cross-Phase Security Register

To maintain full visibility of pre-production findings from earlier phases, the outstanding security items remain documented below:

### 11.1 Phase 9 Leave Management Outstanding Items
1. **Balance Concurrency Serialization:** While ledger triggers prevent negative balances, concurrent approval requests under high concurrency require explicit row-level locking (`SELECT ... FOR UPDATE`) on employee balance ledgers to prevent transient race conditions.
2. **Double Debit / Credit Safeguards:** Ledger entry deduplication relies on transactional integrity; idempotency keys (`client_mutation_id`) must be strictly supplied by offline sync clients.

### 11.2 Phase 10 Performance Management Outstanding Items
1. **Self-Assessment Isolation:** Remediated locally in Phase 10.1 (`20261107000002_phase10_1_security_hardening.sql`); awaiting hosted Supabase staging migration deployment.
2. **Appraisal Review Period Constraints:** Dates validated by database trigger; mobile app offline synchronization queue handlers for appraisals remain pending integration.

---

## 12. Forward-Only Phase 12.1 Security Hardening Specification

To resolve findings SEC-12-01 through SEC-12-07, the following forward-only migration must be implemented as `20261108000003_phase12_1_security_hardening.sql`:

```sql
-- ============================================================================
-- Migration: 20261108000003_phase12_1_security_hardening.sql
-- Description: Phase 12.1 - Security Hardening & Data Integrity Remediation
-- Remediates: SEC-12-01 through SEC-12-07
-- ============================================================================

-- 1. SEC-12-01: Harden fn_is_meeting_participant_or_assignee
REVOKE EXECUTE ON FUNCTION public.fn_is_meeting_participant_or_assignee(UUID, UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_is_meeting_participant_or_assignee(UUID, UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_is_meeting_participant_or_assignee(UUID, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_is_meeting_participant_or_assignee(p_meeting_id UUID, p_emp_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_emp_id UUID;
BEGIN
    v_caller_emp_id := public.get_auth_employee_id();
    -- Caller can only probe their own participation, unless caller is Super Admin
    IF NOT (public.is_super_admin() OR v_caller_emp_id = p_emp_id) THEN
        RETURN FALSE;
    END IF;

    RETURN (
        EXISTS (
            SELECT 1 FROM public.meeting_participants
            WHERE meeting_id = p_meeting_id AND employee_id = p_emp_id
        ) OR EXISTS (
            SELECT 1 FROM public.meeting_action_items
            WHERE meeting_id = p_meeting_id AND assigned_employee_id = p_emp_id
        )
    );
END;
$$;

-- 2. SEC-12-02: Implement Participant Lifecycle Guard (Block post-closure participant mutation)
CREATE OR REPLACE FUNCTION public.fn_meeting_participant_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_meeting_status TEXT;
    v_is_super BOOLEAN;
BEGIN
    v_is_super := public.is_super_admin();
    SELECT status INTO v_meeting_status
    FROM public.meetings WHERE id = coalesce(NEW.meeting_id, OLD.meeting_id);

    IF v_meeting_status IN ('COMPLETED', 'CANCELLED') AND NOT v_is_super THEN
        RAISE EXCEPTION 'Cannot modify participants of a closed or cancelled meeting. Reopen meeting first.';
    END IF;

    RETURN coalesce(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_meeting_participant_guard ON public.meeting_participants;
CREATE TRIGGER trg_meeting_participant_guard
    BEFORE INSERT OR UPDATE OR DELETE ON public.meeting_participants
    FOR EACH ROW EXECUTE FUNCTION public.fn_meeting_participant_guard();

-- 3. SEC-12-03: Revoke direct client INSERT on meeting_history
DROP POLICY IF EXISTS "Meeting history insert policy" ON public.meeting_history;
REVOKE INSERT ON public.meeting_history FROM PUBLIC, authenticated, anon;

-- 4. SEC-12-04 & SEC-12-05: Harden fn_meeting_action_item_guard (Immutability & Active Employee Check)
CREATE OR REPLACE FUNCTION public.fn_meeting_action_item_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_auth_emp_id UUID;
    v_auth_role TEXT;
    v_is_super BOOLEAN;
    v_meeting_creator UUID;
    v_meeting_status TEXT;
BEGIN
    v_auth_emp_id := public.get_auth_employee_id();
    v_auth_role := public.get_auth_user_role();
    v_is_super := public.is_super_admin();

    SELECT created_by_id, status INTO v_meeting_creator, v_meeting_status
    FROM public.meetings WHERE id = coalesce(NEW.meeting_id, OLD.meeting_id);

    IF TG_OP = 'INSERT' THEN
        IF v_meeting_status IN ('COMPLETED', 'CANCELLED') AND NOT v_is_super THEN
            RAISE EXCEPTION 'Cannot add action items to a closed or cancelled meeting. Reopen meeting first.';
        END IF;

        -- SEC-12-05: Validate that assigned employee is active
        IF NOT EXISTS (SELECT 1 FROM public.employees WHERE id = NEW.assigned_employee_id AND is_active = TRUE) THEN
            RAISE EXCEPTION 'Invalid assignment: Assigned employee is inactive or deactivated.';
        END IF;

        IF NEW.assigned_by_id IS NULL THEN
            NEW.assigned_by_id := coalesce(v_auth_emp_id, v_meeting_creator);
        END IF;

        IF NEW.status = 'COMPLETED' AND NEW.completed_at IS NULL THEN
            NEW.completed_at := CURRENT_TIMESTAMP;
            NEW.completed_by_id := coalesce(v_auth_emp_id, NEW.assigned_employee_id);
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        -- SEC-12-05: If reassigned, validate new assignee is active
        IF NEW.assigned_employee_id != OLD.assigned_employee_id THEN
            IF NOT EXISTS (SELECT 1 FROM public.employees WHERE id = NEW.assigned_employee_id AND is_active = TRUE) THEN
                RAISE EXCEPTION 'Invalid reassignment: Target employee is inactive or deactivated.';
            END IF;
        END IF;

        -- Non-manager assigned employee restrictions
        IF v_auth_emp_id = OLD.assigned_employee_id AND NOT (
            v_is_super 
            OR v_auth_role IN ('STATE_MANAGER', 'PROGRAMME_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            OR v_auth_emp_id = v_meeting_creator
        ) THEN
            IF (NEW.assigned_employee_id != OLD.assigned_employee_id) THEN
                RAISE EXCEPTION 'Unauthorized: Assigned employee cannot reassign action item. Manager authorization required.';
            END IF;
            IF (NEW.due_date != OLD.due_date) THEN
                RAISE EXCEPTION 'Unauthorized: Assigned employee cannot revise due date. Manager authorization required.';
            END IF;
            IF (NEW.meeting_id != OLD.meeting_id) THEN
                RAISE EXCEPTION 'Unauthorized: Action item cannot be moved to another meeting.';
            END IF;
            -- SEC-12-04: Enforce description & priority immutability for assignee
            IF (NEW.action_description != OLD.action_description) THEN
                RAISE EXCEPTION 'Unauthorized: Assigned employee cannot alter action description. Manager authorization required.';
            END IF;
            IF (NEW.priority != OLD.priority) THEN
                RAISE EXCEPTION 'Unauthorized: Assigned employee cannot modify action priority. Manager authorization required.';
            END IF;
        END IF;

        IF NEW.status = 'COMPLETED' AND OLD.status != 'COMPLETED' THEN
            NEW.completed_at := coalesce(NEW.completed_at, CURRENT_TIMESTAMP);
            NEW.completed_by_id := coalesce(NEW.completed_by_id, v_auth_emp_id, NEW.assigned_employee_id);
        ELSIF NEW.status != 'COMPLETED' AND OLD.status = 'COMPLETED' THEN
            NEW.completed_at := NULL;
            NEW.completed_by_id := NULL;
        END IF;

        NEW.created_at := OLD.created_at;
        RETURN NEW;
    END IF;

    RETURN NEW;
END;
$$;

-- 5. SEC-12-06: Strict Block Manager Scoping in meetings RLS
DROP POLICY IF EXISTS "Meetings select policy" ON public.meetings;
CREATE POLICY "Meetings select policy" ON public.meetings
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR public.is_mis_manager()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (district_id = ANY(public.get_auth_user_district_ids()) OR project_id = ANY(public.get_auth_user_project_ids()))
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND (
                block_id = ANY(public.get_auth_user_block_ids())
                OR (block_id IS NULL AND district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND (
                created_by_id = public.get_auth_employee_id()
                OR public.fn_is_meeting_participant_or_assignee(meetings.id, public.get_auth_employee_id())
                OR (
                    project_id = ANY(public.get_auth_user_project_ids())
                    AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
                )
            )
        )
    );

DROP POLICY IF EXISTS "Meetings insert policy" ON public.meetings;
CREATE POLICY "Meetings insert policy" ON public.meetings
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (district_id = ANY(public.get_auth_user_district_ids()) OR project_id = ANY(public.get_auth_user_project_ids()))
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND (
                block_id = ANY(public.get_auth_user_block_ids())
                OR (block_id IS NULL AND district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND created_by_id = public.get_auth_employee_id()
            AND project_id = ANY(public.get_auth_user_project_ids())
            AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
        )
    );

DROP POLICY IF EXISTS "Meetings update policy" ON public.meetings;
CREATE POLICY "Meetings update policy" ON public.meetings
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (district_id = ANY(public.get_auth_user_district_ids()) OR project_id = ANY(public.get_auth_user_project_ids()))
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND (
                block_id = ANY(public.get_auth_user_block_ids())
                OR (block_id IS NULL AND district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND created_by_id = public.get_auth_employee_id()
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (district_id = ANY(public.get_auth_user_district_ids()) OR project_id = ANY(public.get_auth_user_project_ids()))
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND (
                block_id = ANY(public.get_auth_user_block_ids())
                OR (block_id IS NULL AND district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND created_by_id = public.get_auth_employee_id()
        )
    );

-- 6. SEC-12-07: Freeze project_id and district_id in fn_meeting_lifecycle_guard
CREATE OR REPLACE FUNCTION public.fn_meeting_lifecycle_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_auth_emp_id UUID;
    v_auth_role TEXT;
    v_is_super BOOLEAN;
BEGIN
    v_auth_emp_id := public.get_auth_employee_id();
    v_auth_role := public.get_auth_user_role();
    v_is_super := public.is_super_admin();

    IF TG_OP = 'INSERT' THEN
        IF NEW.created_by_id IS NULL THEN
            IF v_auth_emp_id IS NOT NULL THEN
                NEW.created_by_id := v_auth_emp_id;
            ELSE
                RAISE EXCEPTION 'Creator employee identification required for meeting creation.';
            END IF;
        END IF;
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF OLD.status IN ('COMPLETED', 'CANCELLED') THEN
            IF NEW.status IN ('SCHEDULED', 'IN_PROGRESS') THEN
                IF NOT (
                    v_is_super 
                    OR v_auth_role IN ('STATE_MANAGER', 'PROGRAMME_MANAGER', 'DISTRICT_MANAGER')
                ) THEN
                    RAISE EXCEPTION 'Unauthorized: Ordinary employees cannot reopen closed or cancelled meetings.';
                END IF;

                IF NEW.reopening_notes IS NULL OR length(trim(NEW.reopening_notes)) < 3 THEN
                    RAISE EXCEPTION 'Reopening notes explaining rationale are mandatory.';
                END IF;

                NEW.reopened_at := CURRENT_TIMESTAMP;
                NEW.reopened_by_id := coalesce(v_auth_emp_id, OLD.created_by_id);
            ELSIF NOT v_is_super THEN
                RAISE EXCEPTION 'Meeting is closed or cancelled. Reopening by authorized manager required before modifications.';
            END IF;
        END IF;

        IF NEW.status = 'COMPLETED' AND OLD.status != 'COMPLETED' THEN
            IF NOT (
                v_is_super
                OR v_auth_role IN ('STATE_MANAGER', 'PROGRAMME_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            ) THEN
                RAISE EXCEPTION 'Unauthorized: Insufficient privileges to close meeting. Manager authorization required.';
            END IF;

            IF NEW.closure_notes IS NULL OR length(trim(NEW.closure_notes)) < 3 THEN
                RAISE EXCEPTION 'Closure notes are mandatory when marking meeting completed.';
            END IF;

            NEW.closed_at := coalesce(NEW.closed_at, CURRENT_TIMESTAMP);
            NEW.closed_by_id := coalesce(NEW.closed_by_id, v_auth_emp_id, OLD.created_by_id);
        END IF;

        -- Immutable audit and scope fields
        NEW.created_by_id := OLD.created_by_id;
        NEW.created_at := OLD.created_at;
        IF NOT v_is_super THEN
            NEW.project_id := OLD.project_id;
            NEW.district_id := OLD.district_id;
        END IF;

        RETURN NEW;
    END IF;

    RETURN NEW;
END;
$$;
```

---

## 13. Audit Sign-Off & Recommendations

### Final Review Verdict: ACCEPT WITH CONDITIONS

Phase 12 (Internal Meetings, External Stakeholder Meetings, and Action Tracking) is **ACCEPTED** from an architectural, functional, and test completeness perspective.

However, **FINAL PRODUCTION DEPLOYMENT IS BLOCKED** until the following conditions are satisfied:
1. **Phase 12.1 Implementation:** Migration `20261108000003_phase12_1_security_hardening.sql` must be drafted and applied, resolving findings SEC-12-01 through SEC-12-07.
2. **Offline Sync Integration:** The meeting service mutation endpoints must be integrated into `syncEngine.ts` action handlers to support field offline queuing.
3. **Hosted Supabase Staging Run:** Migration 19 and 20 must be deployed to the hosted Supabase staging instance to verify cloud RLS and performance indices against live production volume.

---
*Report certified by Independent Senior PostgreSQL / Supabase Security Architect & Production-Readiness Auditor.*

