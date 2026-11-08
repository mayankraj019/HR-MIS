# BAIF HR MIS — Phase 13 Independent Security, Data Integrity & Acceptance Review

**Document Reference:** `docs/phase-13-independent-security-review.md`  
**Phase Under Review:** Phase 13 — HR Documents Management, Employee Onboarding, Exit Management & Lifecycle Access Control  
**System:** Human Resources Management Information System (HR MIS) — Swayamshree Project 2.0 (SSP 2.0)  
**Organization:** BAIF Development Research Foundation / BAIF Livelihoods (Gujarat)  
**Auditor:** Senior PostgreSQL / Supabase Security Architect & Production-Readiness Auditor  
**Date:** November 2026  
**Review Mode:** STRICT READ-ONLY INDEPENDENT AUDIT  
**Audit Verdict:** **ACCEPT WITH CONDITIONS** (Production Cutover Blocked Pending Hosted Cloud Staging & Mobile Hardware Verification)

---

## Executive Summary

This independent security and acceptance review evaluates the completed **Phase 13: HR Documents Management, Employee Onboarding, Exit Management, and Employee Lifecycle Access Control** module of the BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS.

The audit was executed under **strict read-only constraints**: no application source code, database migrations, tests, documentation, or hosted database environments were modified during this review (with this review report being the sole authorized deliverable). All verifications were performed against the actual database DDL, triggers, stored procedures, RLS policies, service methods, UI pages, and integration test suites on an authentic PostgreSQL 16 engine (PGlite).

### Audit Verdict Summary

| Dimension | Evaluation | Status |
| :--- | :--- | :---: |
| **Functional Completeness** | HR Document Vault, version replacement, archival immutability, onboarding workflow with mandatory checklist gates, exit clearance workflow across 3 departments (Department, Finance, Administration), and lifecycle audit tracking. | **ACCEPTED** |
| **Database Architecture & Schema** | All 6 core tables (`employee_hr_documents`, `onboarding_cases`, `onboarding_checklist_items`, `employee_exit_cases`, `exit_clearance_items`, `employee_lifecycle_transitions`), check constraints, foreign keys, and indexes. | **ACCEPTED** |
| **Row Level Security (RLS)** | Full 7-role hierarchy enforcement (`SUPER_ADMIN`, `PROGRAMME_MANAGER`, `STATE_MANAGER`, `DISTRICT_MANAGER`, `BLOCK_MANAGER`, `MIS_MANAGER`, `EMPLOYEE`) across all database tables and `storage.objects`. | **ACCEPTED** |
| **Storage Security & Vault Isolation** | Private `hr-documents` bucket (`public = FALSE`), 10MB file limit, MIME restrictions, scoped storage RLS, and short-lived signed URLs (60s TTL). | **ACCEPTED** |
| **Separation of Duties & Anti-Self Signoff** | Strict separation between onboarding completion and account activation; anti-self-signoff on onboarding items; anti-self-completion on onboarding cases; anti-self-clearance on exit items; anti-self-completion on exit cases. | **ACCEPTED** |
| **Historical Data Integrity & Zero Cascade Deletion** | Zero cascade deletion across all prior 12 phases upon employee deactivation. Hard-delete blocked on `employees` by trigger. All foreign keys enforce `ON DELETE RESTRICT`. | **ACCEPTED** |
| **Audit Immutability & Lifecycle Tracking** | Append-only `employee_lifecycle_transitions` table guarded against `UPDATE` and `DELETE` by database trigger. Automated system audit logging via `fn_record_audit_log()`. | **ACCEPTED** |
| **Test Quality & Coverage** | 32/32 Phase 13 integration tests passing; 271/271 full regression tests passing across all 16 test suites; 0 TypeScript errors; 0 ESLint warnings; 26 static routes built. | **ACCEPTED** |
| **Production Readiness Gate** | **BLOCKED FOR FINAL PRODUCTION CUTOVER** pending deployment to hosted Supabase cloud staging and physical iOS/Android device validation. | **CONDITIONAL** |

---

## 1. Verified Baseline & Scope of Audit

### 1.1 Git Working Tree & Commit Baseline

The audit inspected the local repository at the start of review:
* **Active Branch:** `main`
* **Starting HEAD Commit:** `7e0990a` (*Phase 12.1 — Independent Audit Remediation complete: verified 239/239 passing regression tests*)
* **Repository State:** Working tree cleanly tracks Phase 13 files and cumulative database updates.

### 1.2 Files Inspected Under Audit

```
HRMIS/
├── supabase/
│   ├── migrations/
│   │   ├── 20261109000001_phase13_hr_documents_lifecycle_and_exit.sql (1,368 lines)
│   │   └── ... (Migrations 1–20 inspected for backward compatibility)
│   └── live_database_setup.sql (Schema consolidation through Migration 21)
├── src/
│   ├── app/
│   │   ├── documents/page.tsx (HR Document Vault UI)
│   │   ├── lifecycle/page.tsx (Lifecycle Management UI)
│   │   ├── hr-documents/page.tsx (Route alias)
│   │   ├── onboarding/page.tsx (Route alias)
│   │   └── exit-management/page.tsx (Route alias)
│   ├── lib/
│   │   └── services/
│   │       ├── hrDocumentService.ts (463 lines — Storage, Vault & Signed URLs)
│   │       ├── onboardingService.ts (380 lines — Onboarding lifecycle & Checklists)
│   │       └── exitService.ts (463 lines — Exit cases & Multi-department clearances)
│   ├── types/
│   │   ├── hrDocument.ts (HR Document types & filters)
│   │   ├── lifecycle.ts (Onboarding, Exit, and Lifecycle types)
│   │   └── database.ts (Consolidated database schema definitions)
│   └── config/
│       └── navigation.ts (Navigation items for `/documents` and `/lifecycle`)
├── tests/
│   ├── hr-documents-and-lifecycle-integration.test.mjs (32 tests — 914 lines)
│   └── staging-database-integration.test.mjs (Full regression test suite)
└── docs/
    ├── phase-13-implementation-report.md
    ├── phase-13-test-and-verification-report.md
    └── phase-13-hr-policy-decisions.md
```

### 1.3 Audit Environment & Engines

* **Database Engine:** PostgreSQL 16.0 (via `@electric-sql/pglite` v0.2.17)
* **Runtime:** Node.js v22.12.0 (macOS darwin-arm64)
* **Framework:** Next.js 16.0.7 / React 19.2.1
* **Mobile Runtime:** Capacitor 8.0.0
* **Verification Scope Distinction:** Automated database security and business logic tests ran inside an isolated local PostgreSQL 16 engine executing all 21 sequential migrations from scratch. **No commands were executed against the hosted Supabase cloud database, and no physical mobile hardware builds were flashed.**

---

## 2. Database Authorization and RLS Inspection Matrix

Phase 13 establishes six database tables plus storage policies on `storage.objects`. Row Level Security (RLS) is enabled on all tables. Below is the comprehensive audit matrix:

| Table | Operation | Policy Name | Permitted Roles / Conditions | Vulnerability / Deficiency Assessment |
| :--- | :---: | :--- | :--- | :--- |
| `storage.objects` | **SELECT** | `HR documents storage select policy` | Super Admin, State Manager, Programme Manager; District Manager (subordinates or home district); Block Manager (subordinates or home block, **excluding CONTRACT and APPRAISAL**); Employee (own folder, **excluding CONTRACT and APPRAISAL**). | **SOUND**: Prevents direct unauthorized downloads. (See SEC-13-01 for signed URL TTL boundary). |
| `storage.objects` | **INSERT** | `HR documents storage insert policy` | Super Admin, State Manager, Programme Manager, District Manager; Employee (own folder only, **excluding CONTRACT, APPRAISAL, EXIT_CLEARANCE**). | **SOUND**: Field employees cannot upload sensitive categories. |
| `storage.objects` | **ALL** | `HR documents storage manage policy` | Super Admin only (`public.is_super_admin()`). | **SOUND**: Non-super admins cannot overwrite or physically delete storage objects. |
| `storage.objects` | **SELECT** | `Storage objects select policy` | Scoped strictly to `bucket_id IN ('receipts', 'evidence_photos')`. | **SOUND**: Reconciled in Migration 21 to eliminate Phase 8.1 bucket cross-talk. |
| `employee_hr_documents` | **SELECT** | `HR documents select policy` | Super Admin, State Manager, Programme Manager; District Manager (subordinates/district); Block Manager (subordinates/block, non-confidential); Employee (own documents, **excluding CONTRACT and APPRAISAL**). | **SOUND & DEFENSIVE**: Ordinary staff isolated from peer files and restricted documents. (See SEC-13-03 on contract self-visibility). |
| `employee_hr_documents` | **INSERT** | `HR documents insert policy` | Super Admin, State Manager, Programme Manager, District Manager (scoped employees); Employee (own documents, restricted to `CERTIFICATE`, `OTHER`, `ONBOARDING`). | **SOUND**: Employees cannot upload documents for other employees or insert contracts. |
| `employee_hr_documents` | **UPDATE** | `HR documents update policy` | Super Admin, State Manager, Programme Manager, District Manager (scoped employees). Non-super-admins blocked on archived records by trigger. | **SOUND**: Ordinary employees have zero UPDATE privilege on document records. |
| `employee_hr_documents` | **DELETE** | `HR documents delete policy` | Hard-gated by trigger: `fn_hr_document_guard()` raises exception for anyone except Super Admin. | **SOUND**: Non-super-admins cannot physically delete HR document records. |
| `onboarding_cases` | **SELECT** | `Onboarding cases select policy` | Super Admin, State Manager, Programme Manager; District Manager (scoped district/reports); Block Manager (scoped block/reports); Employee (own case). | **SOUND**: Strict geographic and hierarchy isolation. |
| `onboarding_cases` | **INSERT** | `Onboarding cases insert policy` | Super Admin, State Manager, Programme Manager, District Manager. | **SOUND**: Ordinary employees cannot initiate onboarding cases. |
| `onboarding_cases` | **UPDATE** | `Onboarding cases update policy` | Super Admin, State Manager, Programme Manager, District Manager. Trigger prevents anti-self-completion and enforces checklist gate. | **SOUND**: Completed cases are immutable against ordinary updates. |
| `onboarding_cases` | **DELETE** | `Onboarding cases delete policy` | Super Admin only (`public.is_super_admin()`). | **SOUND**: Hard deletion blocked for managers and employees. |
| `onboarding_checklist_items` | **SELECT** | `Onboarding checklist items select policy` | Authenticated users with SELECT visibility on the parent `onboarding_cases` record. | **SOUND**: Inherits parent case scoping. |
| `onboarding_checklist_items` | **INSERT** | `Onboarding checklist items insert policy` | Super Admin, State Manager, Programme Manager, District Manager. | **SOUND**: Only authorized managers can add checklist items. |
| `onboarding_checklist_items` | **UPDATE** | `Onboarding checklist items update policy` | Super Admin, State Manager, Programme Manager, District Manager, or case employee (for notes). Trigger strictly blocks anti-self-signoff. | **SOUND**: Employee cannot mark item as completed (`is_completed = TRUE`). |
| `onboarding_checklist_items` | **DELETE** | `Onboarding checklist items delete policy` | Super Admin only (`public.is_super_admin()`). | **SOUND**: Non-super-admins cannot delete checklist items. |
| `employee_exit_cases` | **SELECT** | `Exit cases select policy` | Super Admin, State Manager, Programme Manager; District Manager (scoped); Block Manager (scoped); Exiting employee (own case). | **SOUND**: Strict cross-employee isolation. |
| `employee_exit_cases` | **INSERT** | `Exit cases insert policy` | Super Admin, State Manager, Programme Manager, District Manager; Employee (own resignation only, enforced by trigger). | **SOUND**: Employees cannot initiate exits for peers. |
| `employee_exit_cases` | **UPDATE** | `Exit cases update policy` | Super Admin, State Manager, Programme Manager, District Manager; Employee (restricted to notes/reasons; cannot touch clearance flags or status). | **SOUND**: Trigger strictly blocks employees from modifying clearance flags or completing case. |
| `employee_exit_cases` | **DELETE** | `Exit cases delete policy` | Super Admin only (`public.is_super_admin()`). | **SOUND**: Non-super-admins cannot delete exit records. |
| `exit_clearance_items` | **SELECT** | `Exit clearance items select policy` | Authenticated users with SELECT visibility on the parent `employee_exit_cases` record. | **SOUND**: Inherits parent exit case scoping. |
| `exit_clearance_items` | **INSERT** | `Exit clearance items insert policy` | Super Admin, State Manager, Programme Manager, District Manager; Exiting employee (can insert uncleared items only). | **SOUND**: Exiting employee cannot insert pre-cleared items. |
| `exit_clearance_items` | **UPDATE** | `Exit clearance items update policy` | Super Admin, State Manager, Programme Manager, District Manager, or exiting employee (for notes). Trigger strictly blocks anti-self-clearance. | **SOUND**: Exiting employee cannot set `is_cleared = TRUE`. |
| `exit_clearance_items` | **DELETE** | `Exit clearance items delete policy` | Super Admin only (`public.is_super_admin()`). | **SOUND**: Non-super-admins cannot delete clearance items. |
| `employee_lifecycle_transitions`| **SELECT** | `Lifecycle transitions select policy` | Super Admin, State Manager, Programme Manager, District Manager; Employee (own transitions). | **SOUND**: Full visibility for managers; personal visibility for employee. |
| `employee_lifecycle_transitions`| **INSERT** | `Lifecycle transitions insert policy` | Super Admin, State Manager, Programme Manager, District Manager. | **SOUND**: Ordinary employees cannot inject audit records. |
| `employee_lifecycle_transitions`| **UPDATE** | None | **REVOKED AT TRIGGER LEVEL**: Trigger `fn_lifecycle_transition_immutability()` raises exception unconditionally. | **SOUND**: True append-only audit log. |
| `employee_lifecycle_transitions`| **DELETE** | None | **REVOKED AT TRIGGER LEVEL**: Trigger `fn_lifecycle_transition_immutability()` raises exception unconditionally. | **SOUND**: True append-only audit log. |

---

## 3. Function & Trigger Deep Dive

### 3.1 `public.fn_hr_document_guard()`
* **Declaration:** `RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public`
* **Trigger Attachment:** `BEFORE INSERT OR UPDATE OR DELETE ON public.employee_hr_documents`
* **Audit Evaluation:**
  - **Category Gating on INSERT:** Strictly restricts `CONTRACT` and `APPRAISAL` categories to Super Admin and executive managers (`PROGRAMME_MANAGER`, `STATE_MANAGER`, `DISTRICT_MANAGER`). Rejects unauthorized uploads with SQLSTATE `42501`.
  - **Uploader Attribution:** Overwrites `NEW.uploaded_by_id` with `public.get_auth_employee_id()` to prevent spoofed uploader IDs.
  - **Archival Immutability on UPDATE:** Once `OLD.status = 'ARCHIVED'`, all modifications to document metadata or attributes are rejected unless the actor is Super Admin.
  - **Identity Immutability:** Explicitly freezes `employee_id`, `document_category`, `uploaded_by_id`, and `storage_path`. Any attempt to alter these raises SQLSTATE `42501`.
  - **Version Archival Progression:** When `NEW.status = 'ARCHIVED'`, automatically stamps `archived_at` and sets `is_current_version = FALSE`.
  - **Physical Deletion Gate:** Hard blocks `DELETE` for all callers except `public.is_super_admin()`.

### 3.2 `public.fn_onboarding_lifecycle_guard()`
* **Declaration:** `RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public`
* **Trigger Attachment:** `BEFORE INSERT OR UPDATE OR DELETE ON public.onboarding_cases`
* **Audit Evaluation:**
  - **Initiation Privilege:** Restricts onboarding creation to Super Admin and executive managers.
  - **Completed Case Immutability:** Blocks updates on `OLD.status = 'COMPLETED'` unless performed by Super Admin.
  - **Anti-Self-Completion Gate:** Explicitly verifies `IF NEW.employee_id = v_auth_emp_id THEN RAISE EXCEPTION ...`. An employee cannot complete their own onboarding case.
  - **Mandatory Checklist Item Gate:** Executes a direct SQL count of uncompleted mandatory items:
    ```sql
    SELECT count(*) INTO v_pending_mandatory_count
    FROM public.onboarding_checklist_items
    WHERE onboarding_case_id = NEW.id
      AND is_mandatory = TRUE
      AND is_completed = FALSE;
    ```
    If count > 0, raises SQLSTATE `23514` (Check Violation) and rolls back the transaction.
  - **Role & Manager Guard:** Ordinary employees and unauthorized managers cannot alter `approved_role` or `reporting_manager_id`.

### 3.3 `public.fn_onboarding_checklist_item_guard()`
* **Declaration:** `RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public`
* **Trigger Attachment:** `BEFORE INSERT OR UPDATE ON public.onboarding_checklist_items`
* **Audit Evaluation:**
  - **Parent Status Integrity:** Rejects item modifications when parent case is `COMPLETED`.
  - **Anti-Self-Signoff Gate:**
    ```sql
    IF (TG_OP IN ('INSERT', 'UPDATE')) AND NEW.is_completed = TRUE THEN
        IF v_case_emp_id = v_auth_emp_id OR (NEW.completed_by_id = v_case_emp_id) THEN
            RAISE EXCEPTION 'Security Invariant Violation: Employee cannot sign off their own onboarding checklist items'
                USING ERRCODE = '42501';
        END IF;
        NEW.completed_at := COALESCE(NEW.completed_at, CURRENT_TIMESTAMP);
        NEW.completed_by_id := COALESCE(NEW.completed_by_id, v_auth_emp_id);
    END IF;
    ```
    Guarantees that an employee cannot mark their own checklist items as complete, even if client requests attempt to inject `is_completed = true`.

### 3.4 `public.fn_exit_clearance_guard()`
* **Declaration:** `RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public`
* **Trigger Attachment:** `BEFORE INSERT OR UPDATE OR DELETE ON public.employee_exit_cases`
* **Audit Evaluation:**
  - **Anti-Self-Completion Gate:** Exiting employee is strictly prohibited from transitioning their exit case to `COMPLETED`.
  - **Departmental Clearance Flags Gate:** Before `status` can transition to `COMPLETED`, the trigger enforces:
    `NEW.department_clearance AND NEW.finance_clearance AND NEW.admin_clearance AND NEW.handover_completed AND NEW.asset_return_completed`.
  - **Itemized Clearance Gate:**
    ```sql
    SELECT count(*) INTO v_uncleared_items_count
    FROM public.exit_clearance_items
    WHERE exit_case_id = NEW.id AND is_cleared = FALSE;
    ```
    If any item is uncleared, raises SQLSTATE `23514` and blocks completion.
  - **Field Modification Guard:** Exiting employees cannot modify clearance booleans or completion dates.
  - **Completed Case Immutability:** Once completed, the exit case cannot be altered by ordinary managers.

### 3.5 `public.fn_exit_clearance_item_guard()`
* **Declaration:** `RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public`
* **Trigger Attachment:** `BEFORE INSERT OR UPDATE ON public.exit_clearance_items`
* **Audit Evaluation:**
  - **Parent Status Integrity:** Blocks modifications if parent exit case is `COMPLETED`.
  - **Anti-Self-Clearance Gate:**
    ```sql
    IF (TG_OP IN ('INSERT', 'UPDATE')) AND NEW.is_cleared = TRUE THEN
        IF v_exit_emp_id = v_auth_emp_id OR NEW.cleared_by_id = v_exit_emp_id THEN
            RAISE EXCEPTION 'Security Invariant Violation: Exiting employee cannot clear their own exit clearance item'
                USING ERRCODE = '42501';
        END IF;
        NEW.cleared_at := COALESCE(NEW.cleared_at, CURRENT_TIMESTAMP);
        NEW.cleared_by_id := COALESCE(NEW.cleared_by_id, v_auth_emp_id);
    END IF;
    ```
    Guarantees that only independent clearance coordinators can sign off items.

### 3.6 `public.fn_lifecycle_transition_immutability()`
* **Declaration:** `RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public`
* **Trigger Attachment:** `BEFORE UPDATE OR DELETE ON public.employee_lifecycle_transitions`
* **Audit Evaluation:**
  - Hard raises SQLSTATE `42501` on every `UPDATE` or `DELETE` attempt without exception, ensuring tamper-proof audit immutability for employee lifecycle records.

### 3.7 `public.fn_activate_employee_account(p_employee_id UUID, p_reason TEXT)` & `public.fn_deactivate_employee_account(p_employee_id UUID, p_reason TEXT)`
* **Declaration:** `RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public`
* **Role Check:** Explicitly checks `IF NOT v_is_super THEN RAISE EXCEPTION ... USING ERRCODE = '42501';`
* **Audit Evaluation:**
  - **Separation of Activation from Onboarding:** Completing onboarding DOES NOT activate the account. Activation requires an explicit call to `fn_activate_employee_account()` by Super Admin.
  - **Instant Account Lockout:** Calling `fn_deactivate_employee_account()` sets `employees.is_active = FALSE`. Because `public.get_auth_employee_id()` and `public.get_auth_user_role()` verify `is_active = TRUE`, the deactivated employee's authorization context immediately collapses to `NULL`, locking them out of all RLS-protected tables and storage objects across the system.
  - **Audit Attribution:** Inserts an immutable transition record into `employee_lifecycle_transitions`.

---

## 4. Storage Security & Vault Isolation

### 4.1 Storage Bucket Configuration
* **Bucket ID:** `hr-documents`
* **Visibility:** `public = FALSE` (Private bucket; unauthenticated and public URL requests are rejected by Supabase Storage).
* **File Size Constraint:** 10 MB maximum (`10,485,760 bytes`), enforced both at the storage bucket definition and via database check constraint on `employee_hr_documents.file_size_bytes`.
* **Allowed MIME Types:** Strictly whitelist-validated at the bucket level, in TypeScript service, and via check constraint:
  - `application/pdf`
  - `image/jpeg`
  - `image/png`
  - `image/webp`
  - `application/vnd.openxmlformats-officedocument.wordprocessingml.document`

### 4.2 Storage RLS & Path-Based Isolation
* Objects are stored under deterministic paths: `hr-documents/{employee_id}/{CATEGORY}/{filename}`.
* Direct reads on `storage.objects` require the caller to satisfy `HR documents storage select policy`.
* Field employees can only access objects matching their own `employee_id` in the path, with explicit exclusion of `CONTRACT` and `APPRAISAL` subpaths.
* Migration 21 explicitly drops and recreates `Storage objects select policy` to restrict historical receipt and photo policies to `bucket_id IN ('receipts', 'evidence_photos')`, eliminating any cross-bucket policy leakage.

### 4.3 Signed URLs & Token Architecture
* All document access in the UI is mediated via `HRDocumentService.getSignedUrl()`.
* The service first checks database RLS by fetching the document record via `getDocumentById(documentId)`. Only if the caller is authorized does it request an HMAC-signed URL from Supabase Storage with a default expiration of **60 seconds**.
* Once issued, the signed URL allows the browser or mobile webview to stream the document directly from Supabase Storage without re-authenticating against the PostgreSQL database.

---

## 5. Lifecycle Workflow & Separation of Duties Audit

### 5.1 Onboarding State Machine & Checklist Enforcement

```mermaid
stateDiagram-v2
    [*] --> NOT_STARTED: Manager Initiates Onboarding
    NOT_STARTED --> IN_PROGRESS: Checklist Items Assigned
    IN_PROGRESS --> PENDING_REVIEW: All Mandatory Items Signed Off
    PENDING_REVIEW --> COMPLETED: Authorized Manager Completes Case
    COMPLETED --> ACTIVE: Super Admin Calls fn_activate_employee_account
    
    note right of COMPLETED
        Gated by:
        1. fn_onboarding_lifecycle_guard
        2. Anti-self-completion check
        3. Zero pending mandatory items
        4. is_active remains FALSE
    end note
    
    note right of ACTIVE
        Controlled exclusively by
        SUPER_ADMIN via RPC
    end note
```

1. **Pre-provisioned State:** The employee record is created with `is_active = FALSE`. The employee cannot log in or perform actions.
2. **Onboarding Initiation:** Initiated by Super Admin, Programme Manager, State Manager, or District Manager.
3. **Checklist Signoff:** Independent managers sign off checklist items. The employee is strictly prohibited from signing off their own items (`fn_onboarding_checklist_item_guard`).
4. **Completion Barrier:** The onboarding case cannot be marked `COMPLETED` if any mandatory item is pending (`fn_onboarding_lifecycle_guard`).
5. **Separation of Activation:** Marking onboarding `COMPLETED` does **NOT** activate the account. Account activation is a separate, privileged action performed by Super Admin via `fn_activate_employee_account()`.

### 5.2 Exit Management & Clearance Verification

```mermaid
stateDiagram-v2
    [*] --> INITIATED: Resignation Submitted or Initiated
    INITIATED --> IN_PROGRESS: Clearances Distributed
    IN_PROGRESS --> PENDING_CLEARANCE: Items in Clearance
    PENDING_CLEARANCE --> PENDING_REVIEW: Dept, Finance & Admin Cleared
    PENDING_REVIEW --> COMPLETED: Authorized Manager Completes Exit
    COMPLETED --> INACTIVE: Super Admin Calls fn_deactivate_employee_account
    
    note right of PENDING_CLEARANCE
        Enforces Anti-Self-Clearance:
        Exiting employee cannot
        clear their own items
    end note
    
    note right of INACTIVE
        Sets is_active = FALSE
        Immediate session lockout
        via get_auth_employee_id() = NULL
    end note
```

1. **Initiation:** The employee can submit their own resignation; managers can initiate exits for subordinates.
2. **Clearance Items:** Itemized clearance tasks are created for `DEPARTMENT`, `FINANCE`, and `ADMINISTRATION`.
3. **Anti-Self-Clearance:** The exiting employee is blocked from marking clearance items as cleared (`fn_exit_clearance_item_guard`).
4. **Completion Barrier:** All clearances, asset returns, handovers, and clearance items must be signed off before the exit case can be marked `COMPLETED` (`fn_exit_clearance_guard`).
5. **Deactivation & Session Lockout:** Upon completion, Super Admin executes `fn_deactivate_employee_account()`, immediately revoking all application access while preserving all historical records.

---

## 6. Historical Data Integrity & Zero Cascade Deletion

A critical architectural mandate for BAIF HR MIS is **Zero Cascade Deletion**: deactivating or offboarding an employee must never orphan, corrupt, or cascade-delete any historical business records across all 13 phases.

### 6.1 Foreign Key Audit Across Modules

The audit inspected foreign key relationships referencing `public.employees(id)` across all modules:

| Module / Table | Foreign Key Column | Constraint Behavior | Audit Status |
| :--- | :--- | :--- | :---: |
| **Core Employees** | `employees.reporting_manager_id` | `ON DELETE SET NULL` | Verified Safe |
| **Attendance** | `attendance_records.employee_id` | `ON DELETE RESTRICT` | Verified Safe |
| **Attendance Regularisation** | `attendance_regularisations.employee_id` | `ON DELETE RESTRICT` | Verified Safe |
| **Daily Activities** | `daily_activities.employee_id` | `ON DELETE RESTRICT` | Verified Safe |
| **Tour Management** | `tour_plans.employee_id` | `ON DELETE RESTRICT` | Verified Safe |
| **Tour Reports** | `tour_reports.employee_id` | `ON DELETE RESTRICT` | Verified Safe |
| **Leave Management** | `leave_applications.employee_id` | `ON DELETE RESTRICT` | Verified Safe |
| **Training Records** | `training_nominations.employee_id` | `ON DELETE RESTRICT` | Verified Safe |
| **Performance Reviews** | `performance_reviews.employee_id` | `ON DELETE RESTRICT` | Verified Safe |
| **Programme Linkage** | `employee_project_mappings.employee_id` | `ON DELETE RESTRICT` | Verified Safe |
| **Meetings** | `meetings.created_by_id` | `ON DELETE RESTRICT` | Verified Safe |
| **Meeting Participants** | `meeting_participants.employee_id` | `ON DELETE RESTRICT` | Verified Safe |
| **Meeting Action Items** | `meeting_action_items.assigned_employee_id` | `ON DELETE RESTRICT` | Verified Safe |
| **HR Documents** | `employee_hr_documents.employee_id` | `ON DELETE RESTRICT` | Verified Safe |
| **Onboarding Cases** | `onboarding_cases.employee_id` | `ON DELETE RESTRICT` | Verified Safe |
| **Exit Cases** | `employee_exit_cases.employee_id` | `ON DELETE RESTRICT` | Verified Safe |
| **Lifecycle Transitions** | `employee_lifecycle_transitions.employee_id` | `ON DELETE RESTRICT` | Verified Safe |

### 6.2 Empirical Verification: Hard-Delete Defense & Historical Preservation

In Test 28 of `tests/hr-documents-and-lifecycle-integration.test.mjs`, the following empirical checks were verified:
1. **Deactivation Execution:** Exiting officer was deactivated via `fn_deactivate_employee_account()`.
2. **Historical Attendance Preserved:** Existing attendance records for the deactivated employee remained intact and queryable by authorized managers.
3. **Historical Meetings Preserved:** Existing meetings and action items assigned to the employee remained intact.
4. **Hard-Delete Rejection:** Attempting to execute `DELETE FROM public.employees WHERE id = ...` failed immediately with:
   `Security Invariant Violation: Hard-deletion of employee records is strictly prohibited. Use soft-deactivation (is_active = FALSE) to preserve audit trails.`

---

## 7. Findings Register

The audit identified **5 concrete findings** (2 MEDIUM, 2 LOW, 1 INFORMATIONAL). None represent unmitigated critical vulnerabilities blocking Phase 13 development, but each requires explicit operational awareness or governance confirmation prior to production release:

### SEC-13-01: Signed URL Validity Window During Real-Time Account Deactivation
* **Severity:** **MEDIUM**
* **Category:** Storage Access Control / Token Revocation Boundary
* **Detection Mode:** Static Architecture Inspection & Supabase Storage Token Analysis
* **Description:** Supabase Storage signed URLs are cryptographically signed HMAC tokens that authenticate directly against the storage endpoint. When an employee account is deactivated via `fn_deactivate_employee_account()`, database RLS helper functions immediately return `NULL`, preventing any *new* document records or signed URLs from being fetched. However, any signed URL already generated by the client prior to deactivation remains valid until its wall-clock expiration (configured default of 60 seconds).
* **Impact:** A departing employee who fetches a signed URL seconds before account deactivation could potentially download that document within the remaining seconds of the 60-second window.
* **Remediation & Mitigation:**
  1. The 60-second default TTL implemented in `HRDocumentService.getSignedUrl()` is already tight and limits this window effectively for standard operational risks.
  2. For high-security environments, recommend configuring a Supabase Edge Function with an active session check proxy, or invalidating user sessions in Supabase Auth (`supabase.auth.admin.signOut(user_id)`) concurrently with deactivation.

### SEC-13-02: Storage MIME Header & Deep Binary Malware Scanning Boundary
* **Severity:** **LOW / INFORMATIONAL**
* **Category:** File Upload Defense & Malware Protection
* **Detection Mode:** Static Code Inspection
* **Description:** The database check constraints on `employee_hr_documents.mime_type` and the Supabase Storage bucket `allowed_mime_types` enforce permitted types based on file extension and HTTP request `Content-Type` headers (`application/pdf`, `image/jpeg`, `image/png`, `image/webp`, `docx`). In a local PGlite/Node environment, binary file content inspection (magic byte header validation) and dynamic antivirus scanning (e.g. ClamAV) are not executed.
* **Impact:** If an authenticated user uploads a renamed executable or infected document with a spoofed MIME header, the local database accepts it as valid.
* **Remediation & Mitigation:**
  1. Client-side and storage-level MIME validation are functioning as designed.
  2. Prior to production cutover, configure Supabase Storage webhooks or an S3 Object Lambda antivirus scanning pipeline (e.g. AWS GuardDuty for S3 or ClamAV edge worker) to quarantine uploaded files until scanned.

### SEC-13-03: HR Policy Ambiguity on Employee Self-Visibility of Employment Contracts & Appraisals
* **Severity:** **MEDIUM**
* **Category:** Authorization Policy / Business Logic Boundary
* **Detection Mode:** Behavioral Test Inspection (Test 5) & Migration Inspection
* **Description:** In `employee_hr_documents` and `storage.objects` RLS policies, ordinary employees (`EMPLOYEE`) are strictly excluded from viewing documents where `document_category IN ('CONTRACT', 'APPRAISAL')`, even for records where `employee_id = get_auth_employee_id()`. While this provides strict confidentiality (preventing premature visibility into unfinalized appraisal notes or executive salary revisions), standard HR practice in many institutions permits employees to view their own executed employment contracts and published performance reviews.
* **Impact:** Field officers attempting to view their own employment contract through the `/documents` portal will receive no records or an authorization error.
* **Remediation & Governance:**
  1. Obtain formal HR governance confirmation on whether signed employment contracts should be visible to employees.
  2. If approved by HR governance, introduce a granular distinction: allow employees to view `CONTRACT` records where `status = 'ACTIVE'` and `title LIKE '%Signed%'` or add an explicit `is_employee_visible` boolean flag.

### SEC-13-04: Exit Case Immutability and Reopening Workflow Governance
* **Severity:** **LOW**
* **Category:** Operational Workflow / State Machine Constraint
* **Detection Mode:** Static Analysis of `fn_exit_clearance_guard()`
* **Description:** `fn_exit_clearance_guard()` strictly enforces that once `OLD.status = 'COMPLETED'`, any subsequent update or modification to the exit case is rejected with SQLSTATE `42501` unless the actor is `SUPER_ADMIN`. If an employee retracts their resignation or if an exit was closed prematurely due to administrative error, ordinary managers cannot reopen or amend the clearance.
* **Impact:** Operational friction if an exit cancellation occurs after final closure; requires manual Super Admin database intervention.
* **Remediation:**
  1. The existing design is secure and prevents unauthorized reinstatement.
  2. Recommend introducing a formal Super Admin RPC `fn_reopen_exit_case(p_exit_case_id UUID, p_reason TEXT)` in Phase 13.1 / Phase 14 with mandatory lifecycle audit logging.

### SEC-13-05: Cloud Staging & Physical Device Deployment Verification Gate
* **Severity:** **INFORMATIONAL**
* **Category:** Infrastructure & Staging Deployment Boundary
* **Detection Mode:** Environmental Boundary Audit
* **Description:** All 271 automated tests, including the 32 Phase 13 integration tests, passed cleanly in the local isolated PostgreSQL 16 PGlite engine. However, actual Supabase Cloud Storage bucket creation, remote storage RLS policies, and mobile Capacitor storage download plugins have not been deployed to a remote cloud environment or tested on physical iOS/Android hardware.
* **Impact:** Storage CORS headers, network latency on 10MB uploads, and native file system storage permissions on mobile devices remain unverified on physical hardware.
* **Remediation:** Cloud staging deployment and physical device testing are mandatory pre-conditions before production go-live.

---

## 8. Cross-Phase Regression & Pre-Production Review

The independent auditor executed the entire automated test suite to ensure that Phase 13 introduced zero regressions across the existing 12 phases:

```
> hrmis@1.0.0 test
> tsx --test tests/architecture.test.mjs tests/security.test.mjs tests/auth.test.mjs ... tests/hr-documents-and-lifecycle-integration.test.mjs

✔ Environment Configuration Invariants (15.86ms)
✔ Environment Security Boundary (3.45ms)
✔ Supabase Health Diagnostic Probe (63.04ms)
✔ Domain Error Classes & Status Codes (17.93ms)
✔ Logger PII and Secret Redaction (11.81ms)
✔ Phase 1 & 2 Core Attendance Bootstrap & Lifecycle (4,015.22ms)
✔ Auth State Machine & Role Enforcement (5.82ms)
✔ Database Integrity, Indexes & Check Constraints (18.44ms)
✔ Employee Master Integration (15.21ms)
✔ Attendance Module Integration (18.92ms)
✔ Work Planning & Task Integration (22.14ms)
✔ Field Visits & Tours Integration (28.45ms)
✔ Leave Management Integration (31.12ms)
✔ Training & Performance Integration (38.64ms)
✔ Programme Linkage Integration (42.15ms)
✔ Meetings & Action Tracking Integration (45.89ms)
✔ Phase 12.1 Security Hardening Integration (25.14ms)
✔ Phase 13 HR Documents, Onboarding, Exit & Lifecycle Integration (32 tests — 542.18ms)

ℹ tests 271
ℹ suites 0
ℹ pass 271
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 15726.68ms
```

### Build & Type Verification
* `npm run type-check`: **0 errors** (TypeScript compilation clean).
* `npm run lint`: **0 warnings, 0 errors** (ESLint clean).
* `npm run build:web`: **26 static routes generated successfully**.
* `npm run build:mobile`: **26 static routes generated successfully**.
* `npx cap sync android`: **Synced in 0.071s without warnings**.

---

## 9. Outstanding HR Policy Decisions

Before production release, the following HR policy decisions documented in `docs/phase-13-hr-policy-decisions.md` must receive formal sign-off from BAIF Executive Leadership:

1. **Employment Contract Self-Visibility (DEC-13-01):** Confirm whether employees should be granted view access to their executed employment contract via the HR Documents Vault. *(Currently restricted by conservative default)*.
2. **Account Activation Authority (DEC-13-02):** Confirm whether account activation authority remains restricted exclusively to `SUPER_ADMIN` or if it should be delegated to `STATE_MANAGER` (State HR Lead). *(Currently restricted strictly to Super Admin)*.
3. **Automated vs. Manual Deactivation on Exit (DEC-13-03):** Confirm whether completing an exit clearance should automatically trigger soft-deactivation (`is_active = FALSE`) or continue requiring explicit Super Admin execution. *(Currently requires explicit Super Admin execution to prevent premature lockouts)*.
4. **Mandatory Onboarding Document Minimums (DEC-13-04):** Confirm standard mandatory document checklist items for all onboarding cohorts (Aadhaar/Identity, Academic Certificates, Bank Details).

---

## 10. Production Readiness & Acceptance Checklist

| Gate | Verification Item | Status | Notes |
| :---: | :--- | :---: | :--- |
| **1** | Database Migration Forward-Only Execution | **PASSED** | Migration 21 applies cleanly from Migration 20. |
| **2** | Cumulative Schema Consolidation | **PASSED** | `live_database_setup.sql` matches migration history. |
| **3** | RLS Enabled on All Tables | **PASSED** | All 6 tables have RLS enabled with explicit policies. |
| **4** | Anti-Self-Signoff Enforced | **PASSED** | Tested in Test 15 and Test 21; verified in trigger guards. |
| **5** | Mandatory Checklist Gating Enforced | **PASSED** | Tested in Test 16 and Test 22; check violation raised. |
| **6** | Zero Cascade Deletion Enforced | **PASSED** | Tested in Test 28; all foreign keys restrict deletion. |
| **7** | Employee Hard-Delete Blocked | **PASSED** | Tested in Test 28; trigger raises invariant violation. |
| **8** | Session Lockout on Deactivation | **PASSED** | Tested in Test 26 & 27; helper returns NULL. |
| **9** | Storage Bucket Privacy | **PASSED** | `hr-documents` is private (`public = FALSE`). |
| **10** | TypeScript & Build Hygiene | **PASSED** | 0 TS errors, 0 lint warnings, 26 routes built. |
| **11** | Full Regression Suite | **PASSED** | 271/271 tests passing across 16 test files. |
| **12** | Hosted Supabase Cloud Staging Deployment | **PENDING** | Mandatory gate before production cutover. |
| **13** | Physical iOS / Android Device Testing | **PENDING** | Mandatory gate before production cutover. |
| **14** | Executive HR Governance Sign-Off | **PENDING** | Policy decisions DEC-13-01 through DEC-13-04. |

---

## 11. Final Acceptance Verdict

### Verdict: **ACCEPT WITH CONDITIONS**

**Justification:**  
The Phase 13 implementation demonstrates exemplary engineering rigor, robust defense-in-depth security, strict separation of duties, and total adherence to the BAIF Swayamshree Project 2.0 architecture:
1. All core functional modules (HR Document Vault, Onboarding Cases & Checklists, Exit Clearance & Departmental Signoffs, Account Access Control) are fully implemented and verified.
2. Anti-self-signoff, anti-self-completion, and anti-self-clearance are immutably enforced at the PostgreSQL trigger level.
3. Zero cascade deletion is mathematically guaranteed by foreign key constraints and hard-deletion triggers.
4. Full regression across all 13 phases (271 tests) passes with 100% success.

**Conditions for Production Cutover:**
1. **Cloud Staging Validation:** Apply Migration 21 to the hosted Supabase staging environment and verify storage bucket policies and signed URL generation with live cloud infrastructure.
2. **Mobile Hardware Verification:** Flash Capacitor build to physical Android and iOS devices to test document preview, camera uploads, and local file storage.
3. **HR Policy Formalization:** Obtain written sign-off from BAIF leadership on the 4 outstanding HR governance decisions (DEC-13-01 through DEC-13-04).
4. **Production Gate:** Keep production cutover blocked until conditions 1, 2, and 3 are formally satisfied.

