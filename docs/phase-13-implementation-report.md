# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
## Phase 13 Implementation Report: HR Documents, Employee Onboarding, Exit Management & Lifecycle Access Control

**Date:** November 9, 2026  
**Module:** Phase 13 — HR Documents Vault, Employee Onboarding, Exit Clearance, and Account Access Control  
**Migration:** `supabase/migrations/20261109000001_phase13_hr_documents_lifecycle_and_exit.sql`  
**Cumulative Script Updated:** `supabase/live_database_setup.sql`  
**Test Suite:** `tests/hr-documents-and-lifecycle-integration.test.mjs` (32 tests passing)  
**Overall Regression:** 271 passing across 16 test suites, 0 failing, 0 skipped  

---

### 1. Executive Summary

Phase 13 establishes enterprise HR document repository management, structured employee onboarding, departmental exit clearances, and strict account lifecycle access enforcement for the BAIF SSP 2.0 HR MIS.

The implementation strictly satisfies all mandatory preservation and backward-compatibility invariants:
1. **Private Storage & Granular Authorization**: The `hr-documents` bucket is private (`public = FALSE`), rejecting direct public or anonymous URLs. Access is mediated through database-checked short-lived signed URLs (60-second default expiration) and granular RLS on `storage.objects`.
2. **Document Versioning & Archival Immutability**: Replacing an HR document preserves the parent version in the audit trail (`status = 'REPLACED'`, `is_current_version = FALSE`). Once marked `ARCHIVED`, documents are immutable against ordinary updates via the database trigger `fn_hr_document_guard`.
3. **Structured Onboarding Pipeline**: Enforces mandatory checklist item completion prior to marking an onboarding case `COMPLETED`. Ordinary employees cannot initiate onboarding or self-sign off checklist items.
4. **Separation of Onboarding Completion and Account Activation**: Completing onboarding does *not* automatically activate an employee account. Account activation is an explicit, privileged administrative action (`fn_activate_employee_account`) requiring `SUPER_ADMIN` authorization.
5. **Exit Management & Anti-Self-Clearance**: Tracks itemized clearance sign-offs across Department, Finance, and Administration. The exiting employee is strictly prevented from clearing their own checklist items or completing their own exit case via `fn_exit_clearance_item_guard` and `fn_exit_clearance_guard`.
6. **Account Deactivation & Zero Cascade Deletion**: Deactivating an employee sets `employees.is_active = FALSE`. The authentication helpers (`get_auth_employee_id()` and `get_auth_user_role()`) immediately resolve to `NULL`, revoking access across all RLS-protected tables. Crucially, all historical attendance, daily activities, tour plans, appraisals, meeting participations, action items, and audit logs remain permanently intact. Hard-deletion of employee records is prevented by database-level security triggers and `ON DELETE RESTRICT` foreign keys.

---

### 2. Baseline Architecture Decisions & Existing Schema Reconciliation

Phase 13 integrates seamlessly with existing database conventions established in Phases 1 through 12.1:
- **7-Role Authorization Model**: `SUPER_ADMIN`, `PROGRAMME_MANAGER`, `STATE_MANAGER`, `DISTRICT_MANAGER`, `BLOCK_MANAGER`, `MIS_MANAGER`, `EMPLOYEE`.
- **Pre-provisioning Compatibility**: Pre-provisioned employees retain nullable `user_id` until authenticating in Supabase Auth, allowing onboarding cases to be created before authentication accounts exist.
- **Audit Logging Convention**: All tables attach `AFTER INSERT OR UPDATE OR DELETE ... EXECUTE FUNCTION public.fn_record_audit_log()`.
- **Idempotency Keys**: Tables include nullable `client_mutation_id UUID` with partial indexes for offline sync conflict resolution.
- **Storage Object Scoping**: Storage policies on `storage.objects` were reconciled so that `receipts` and `evidence_photos` policies do not leak into the `hr-documents` namespace.

---

### 3. Database Schema Changes (Migration 21)

#### 3.1 Storage Bucket Configuration
- **Bucket ID**: `hr-documents`
- **Visibility**: `public = FALSE`
- **File Size Limit**: `10485760` bytes (10 MB)
- **Allowed MIME Types**: `application/pdf`, `image/jpeg`, `image/png`, `image/webp`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`
- **RLS on `storage.objects`**:
  - `SELECT`: Allowed for `SUPER_ADMIN`, `PROGRAMME_MANAGER`, `STATE_MANAGER`, `DISTRICT_MANAGER` (within geographic scope), `BLOCK_MANAGER` (non-confidential), and `EMPLOYEE` (own files excluding `/CONTRACT/` and `/APPRAISAL/`).
  - `INSERT`: Allowed for Managers within scope, or Employees uploading to their own path (excluding restricted categories).
  - `UPDATE/DELETE`: Restricted to `SUPER_ADMIN`.

#### 3.2 Tables Created

| Table Name | Primary Key | Foreign Keys | RLS Enabled | Core Purpose |
|---|---|---|---|---|
| `public.employee_hr_documents` | `id UUID` | `employee_id -> employees(id) RESTRICT`, `parent_document_id -> employee_hr_documents(id) SET NULL`, `uploaded_by_id -> employees(id) RESTRICT`, `archived_by_id -> employees(id) SET NULL` | Yes | Stores document metadata, version numbers, status (`ACTIVE`, `ARCHIVED`, `REPLACED`), category, and storage paths. |
| `public.onboarding_cases` | `id UUID` | `employee_id -> employees(id) RESTRICT UNIQUE`, `assigned_project_id -> projects(id)`, `assigned_district_id -> districts(id)`, `assigned_block_id -> blocks(id)`, `reporting_manager_id -> employees(id)`, `coordinator_id -> employees(id)`, `completed_by_id -> employees(id)` | Yes | Tracks onboarding lifecycle (`NOT_STARTED`, `IN_PROGRESS`, `PENDING_REVIEW`, `COMPLETED`, `CANCELLED`), joining details, and approved role. |
| `public.onboarding_checklist_items` | `id UUID` | `onboarding_case_id -> onboarding_cases(id) CASCADE`, `completed_by_id -> employees(id)` | Yes | Itemized mandatory and optional onboarding milestones and verification sign-offs. |
| `public.employee_exit_cases` | `id UUID` | `employee_id -> employees(id) RESTRICT UNIQUE`, `initiated_by_id -> employees(id)`, `completed_by_id -> employees(id)` | Yes | Tracks exit lifecycle (`INITIATED`, `IN_PROGRESS`, `PENDING_CLEARANCE`, `PENDING_REVIEW`, `COMPLETED`, `CANCELLED`), notice periods, and clearance flags. |
| `public.exit_clearance_items` | `id UUID` | `exit_case_id -> employee_exit_cases(id) CASCADE`, `cleared_by_id -> employees(id)` | Yes | Itemized clearances categorized under `DEPARTMENT`, `FINANCE`, and `ADMINISTRATION`. |
| `public.employee_lifecycle_transitions` | `id UUID` | `employee_id -> employees(id) RESTRICT`, `performed_by_id -> employees(id)` | Yes | Append-only audit trail recording every state change (`ONBOARDING_INITIATED`, `ROLE_ASSIGNED`, `ACCOUNT_ACTIVATED`, `EXIT_INITIATED`, `ACCOUNT_DEACTIVATED`, etc.). |

#### 3.3 Database Triggers & Security Guards
1. `fn_hr_document_guard()`:
   - Blocks non-managers from uploading restricted document categories (`CONTRACT`, `APPRAISAL`).
   - Disallows modification or deletion of archived documents (`OLD.status = 'ARCHIVED'`).
   - Enforces immutability of `employee_id`, `document_category`, and `storage_path` once created.
   - Enforces that physical deletion of official documents is restricted to `SUPER_ADMIN`.
2. `fn_onboarding_lifecycle_guard()`:
   - Prohibits non-managers from initiating or modifying onboarding cases.
   - Anti-self-completion: The employee being onboarded cannot mark their own case completed.
   - Checklist gate: Rejects transitioning case to `COMPLETED` if any mandatory checklist item (`is_mandatory = TRUE`) is incomplete.
   - Immutability: Once `COMPLETED`, onboarding case is locked against further modification.
3. `fn_onboarding_checklist_item_guard()`:
   - Anti-self-signoff: The employee cannot sign off their own onboarding checklist items.
   - Freezes checklist items when parent case is completed.
4. `fn_exit_clearance_guard()`:
   - Prohibits exiting employees from modifying clearance flags or marking their own exit case `COMPLETED`.
   - Clearance gate: Rejects completing exit case if any clearance item is uncleared or if summary flags are incomplete.
   - Immutability: Completed exit cases are immutable against ordinary updates.
5. `fn_exit_clearance_item_guard()`:
   - Anti-self-clearance: The exiting employee cannot sign off their own clearance items (`NEW.cleared_by_id = exit_employee_id` is blocked).
   - Freezes clearance items once parent exit case is completed.
6. `fn_lifecycle_transition_immutability()`:
   - Blocks any `UPDATE` or `DELETE` on `employee_lifecycle_transitions`, maintaining a tamper-proof audit log.

#### 3.4 RPC Functions
- `public.fn_deactivate_employee_account(p_employee_id UUID, p_reason TEXT)` (SECURITY DEFINER):
  - Validates caller has `SUPER_ADMIN` privileges.
  - Updates `employees SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP`.
  - Records `'ACCOUNT_DEACTIVATED'` in `employee_lifecycle_transitions`.
- `public.fn_activate_employee_account(p_employee_id UUID, p_reason TEXT)` (SECURITY DEFINER):
  - Validates caller has `SUPER_ADMIN` privileges.
  - Updates `employees SET is_active = TRUE, updated_at = CURRENT_TIMESTAMP`.
  - Records `'ACCOUNT_ACTIVATED'` in `employee_lifecycle_transitions`.

---

### 4. Document Authorization Matrix

| Role | List / Metadata | View / Download Self | View Subordinates | View Confidential (Contract / Appraisal) | Upload Self-Service | Upload Official / Sensitive | Replace Version | Archive Document | Hard Delete |
|---|---|---|---|---|---|---|---|---|---|
| `SUPER_ADMIN` | All | Yes | All | All | Yes | Yes | Yes | Yes | Yes |
| `PROGRAMME_MANAGER` | Assigned Projects | Yes | Assigned Projects | Assigned Projects | Yes | Yes | Yes | Yes | No |
| `STATE_MANAGER` | State Scope | Yes | State Scope | State Scope | Yes | Yes | Yes | Yes | No |
| `DISTRICT_MANAGER` | District Scope | Yes | District Scope | Direct Subordinates | Yes | Yes | Yes | Yes | No |
| `BLOCK_MANAGER` | Block Scope | Yes | Block Scope | No | Yes | Non-Confidential | Within Scope | No | No |
| `MIS_MANAGER` | Read-only Stats | Yes | Analytical | No | No | No | No | No | No |
| `EMPLOYEE` | Self Only | Yes (non-confidential) | No | No | Certificates / Other | No | No | No | No |

---

### 5. Service Layer Implementation

1. `src/lib/services/hrDocumentService.ts`:
   - Enforces pre-upload file validation: size <= 10MB, allowed MIME types (PDF, JPEG, PNG, WEBP, DOCX).
   - Manages secure storage path generation: `${employee_id}/${category}/${timestamp}_${sanitizedFilename}`.
   - Handles version replacement: sets original document status to `REPLACED` and `is_current_version = FALSE`, creates new record with incremented version number.
   - Generates short-lived signed URLs with 60-second default expiration after verifying session authorization.
2. `src/lib/services/onboardingService.ts`:
   - Initiates onboarding cases and seeds standard checklist items.
   - Manages checklist item toggles and supervisor sign-offs.
   - Handles case completion and explicit account activation RPC calls.
3. `src/lib/services/exitService.ts`:
   - Initiates resignation and exit cases, populating departmental clearance items.
   - Records clearance sign-offs across Department, Finance, and Administration.
   - Enforces completion gates and executes deactivation RPC.

---

### 6. User Interface & Navigation

- **Navigation**: Registered `lifecycle` ("Onboarding & Exit") and `documents` ("HR Document Vault") under the "HR & Organization" navigation group in `src/config/navigation.ts`.
- **`src/app/documents/page.tsx`**:
  - Filterable document list with category chips, status filters, and search.
  - Private signed URL download preview.
  - Upload modal with file picker, MIME check, and category selection.
  - Version replacement modal and archival action.
  - Route alias: `src/app/hr-documents/page.tsx`.
- **`src/app/lifecycle/page.tsx`**:
  - Three-tab enterprise console:
    1. **Onboarding Pipeline**: Active cases, checklist progress, induction status, and completion/activation actions.
    2. **Exit Management**: Resignation tracking, last working day, departmental clearance sign-offs, and deactivation action.
    3. **Lifecycle Audit Trail**: Append-only event history table.
  - Route aliases: `src/app/onboarding/page.tsx` and `src/app/exit-management/page.tsx`.

---

### 7. Offline & Mobile Compatibility

- **Capacitor Mobile Build**: Passes static export (`NEXT_PUBLIC_APP_TARGET=mobile next build`) generating 26 static routes.
- **Capacitor Android Sync**: Successfully synced assets to `android/app/src/main/assets/public`.
- **Offline Security Rules**:
  - Private document binary contents and signed URLs are *never* persisted to offline storage or indexed mutation queues.
  - Signed URLs are dynamically requested when connectivity is available and expire after 60 seconds.
  - Privileged lifecycle transitions (account activation, deactivation, clearance sign-off) require live database authorization and cannot be queued for blind offline re-execution.

