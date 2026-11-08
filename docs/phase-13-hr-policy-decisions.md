# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
## Phase 13 HR Policy Decisions & Governance Register

**Date:** November 9, 2026  
**Document Status:** Operational Default Implemented / Stakeholder Decisions Documented  

---

### 1. HR Document Management Policies

#### 1.1 Authorized HR Document Administrators
- **Implemented Default**: `SUPER_ADMIN`, `PROGRAMME_MANAGER`, `STATE_MANAGER`, and `DISTRICT_MANAGER` (within geographic district scope).
- **Rationale**: In the absence of an explicit dedicated HR department role in the 7-role account model, management personnel within the employee's project and geographic reporting chain are granted administrative authority over employee HR document uploads and archival.
- **Open Stakeholder Decision**: Confirm whether District Managers should have access to employee employment contracts or if contracts must be restricted strictly to State / Programme level and Super Admin.

#### 1.2 Document Categories & Visibility
- **Supported Categories**:
  1. `CONTRACT`: Employment contracts, appointment letters, and compensation addenda.
  2. `CERTIFICATE`: Educational qualifications, degree proofs, professional credentials.
  3. `TRAINING_RECORD`: Training certificates, workshop completion records.
  4. `APPRAISAL`: Annual performance appraisals, increment letters, formal evaluations.
  5. `ONBOARDING`: Joining forms, emergency contact declarations, code of conduct affirmations.
  6. `EXIT_CLEARANCE`: Relieving letters, service certificates, no-dues sign-offs.
  7. `OTHER`: General HR communications, government ID proofs (Aadhaar/PAN copies).
- **Visibility Tiers**:
  - **Employee-Visible (Self-Service)**: `CERTIFICATE`, `TRAINING_RECORD`, `ONBOARDING`, `OTHER`.
  - **Confidential / Management-Restricted**: `CONTRACT`, `APPRAISAL`, `EXIT_CLEARANCE`.
- **Open Stakeholder Decision**: Confirm whether employees may view their own executed employment contracts and final performance appraisal review forms. The implemented default restricts ordinary employees from direct access unless explicitly granted.

#### 1.3 File Size and MIME Type Validation
- **Implemented Limits**:
  - Maximum file size: **10 MB** (10,485,760 bytes).
  - Supported formats: PDF (`application/pdf`), JPEG (`image/jpeg`), PNG (`image/png`), WEBP (`image/webp`), Word DOCX (`application/vnd.openxmlformats-officedocument.wordprocessingml.document`).
- **Antivirus & File Scanning Limitation**:
  - The application performs client-side and database-level MIME type and file size validation.
  - Automated binary malware/antivirus scanning (e.g. ClamAV / AWS GuardDuty / VirusTotal API) is *not* currently integrated in the local database or Supabase client layer. This infrastructure requirement must be provisioned at the cloud storage edge before production launch.

#### 1.4 Version Replacement and Archival Process
- **Implemented Behavior**:
  - Replacing an HR document preserves the prior version with `status = 'REPLACED'` and `is_current_version = FALSE`, referencing `parent_document_id`.
  - Archiving sets `status = 'ARCHIVED'` and stamps `archived_at` and `archived_by_id`.
  - The trigger `fn_hr_document_guard` prevents modifying or deleting archived document records.
- **Physical Deletion Policy**:
  - Physical deletion of documents from the database is restricted strictly to `SUPER_ADMIN`. Archival is the required operational pattern.

---

### 2. Employee Onboarding Policies

#### 2.1 Standard Onboarding Checklist
- **Default Seed Checklist**:
  1. `DOC_IDENTITY`: Government Identity Proof Verification (Aadhaar / Voter ID / PAN) — **Mandatory**
  2. `DOC_ACADEMIC`: Educational & Professional Qualification Certificates — **Mandatory**
  3. `BANK_DETAILS`: Bank Account & Direct Deposit Information — **Mandatory**
  4. `HR_ORIENTATION`: BAIF Organization, Mission & Values Induction — **Mandatory**
  5. `IT_ACCESS`: Official MIS Account & Email Setup — *Optional / Milestone*
  6. `SAFETY_BRIEFING`: Field Safety, POSH & Child Protection Policy Briefing — **Mandatory**
- **Completion Guard**:
  - The trigger `fn_onboarding_lifecycle_guard` strictly prevents transitioning an onboarding case to `COMPLETED` if any mandatory checklist item remains incomplete.

#### 2.2 Separation of Onboarding Completion and Account Activation
- **Policy Invariant**:
  - Marking an onboarding case as `COMPLETED` records that the employee has satisfied joining and orientation requirements.
  - Completing onboarding does *not* automatically activate the employee account (`employees.is_active` remains `FALSE`).
  - Account activation is an explicit security workflow (`fn_activate_employee_account`) requiring `SUPER_ADMIN` review.
- **Open Stakeholder Decision**: Confirm whether State Managers may also be delegated account activation privileges or if this remains exclusively with Super Admin.

---

### 3. Employee Exit Management Policies

#### 3.1 Exit Workflow & Notice Period
- **Workflow Stages**:
  - `INITIATED`: Resignation submitted by employee or exit initiated by management.
  - `IN_PROGRESS`: Handover and knowledge transfer underway.
  - `PENDING_CLEARANCE`: Final operational, financial, and administrative sign-offs in progress.
  - `PENDING_REVIEW`: All clearances verified, pending final relieving approval.
  - `COMPLETED`: Relieving letter authorized and exit closed.
  - `CANCELLED`: Resignation withdrawn with authorized manager consent.
- **Notice Period**:
  - Default: 30 days. Validated by database check constraint `last_working_day >= resignation_date`.

#### 3.2 Departmental Clearance Ownership
- **Itemized Clearance Categories**:
  1. **DEPARTMENT**: Work files handover, active task reassignment, field contact transition.
  2. **FINANCE**: Travel & tour advances reconciliation, pending expense claims settlement.
  3. **ADMINISTRATION**: ID card surrender, laptop and mobile asset return, office keys return.
- **Anti-Self-Clearance Invariant**:
  - The exiting employee is strictly blocked by `fn_exit_clearance_item_guard` from signing off their own clearance items.
  - The exit case cannot be completed while any clearance item remains uncleared.

#### 3.3 Account Deactivation Timing & Procedure
- **Trigger**:
  - Account deactivation is executed via `fn_deactivate_employee_account(p_employee_id, p_reason)`.
  - When invoked, `employees.is_active` is set to `FALSE`, and `'ACCOUNT_DEACTIVATED'` is logged in `employee_lifecycle_transitions`.
  - Authentication helpers immediately resolve to `NULL`, instantly blocking the user from creating or modifying records.
- **Open Stakeholder Decision**: Confirm whether deactivation should occur automatically at midnight on the Last Working Day, or remain manually triggered upon completion of the exit review.

---

### 4. Data Retention, Privacy & Historical Preservation

#### 4.1 Zero Cascade Deletion Invariant
- **Policy Requirement**: Exiting or terminated employees must never result in the loss or cascade-deletion of historical organizational data.
- **Implementation Guarantee**:
  - Tables referencing `employees(id)` (`attendance_records`, `daily_activities`, `tour_plans`, `tour_reports`, `leave_requests`, `performance_reviews`, `meeting_action_items`, `employee_hr_documents`) enforce `ON DELETE RESTRICT`.
  - The database trigger on `employees` actively blocks any hard `DELETE`, throwing: `Security Invariant Violation: Hard-deletion of employee records is strictly prohibited. Use soft-deactivation (is_active = FALSE) to preserve audit and operational integrity.`
  - Deactivated staff records remain queryable in read-only mode by authorized managers for compliance, audit, and reporting purposes.

#### 4.2 Audit Trail Retention
- All lifecycle events (`ONBOARDING_INITIATED`, `ROLE_ASSIGNED`, `ACCOUNT_ACTIVATED`, `EXIT_INITIATED`, `ACCOUNT_DEACTIVATED`, `ACCOUNT_SUSPENDED`, `STATUS_CHANGED`) are recorded in `employee_lifecycle_transitions`.
- `fn_lifecycle_transition_immutability()` permanently prohibits `UPDATE` and `DELETE` on this table.
- System-wide changes across all Phase 13 tables are automatically stamped into `system_audit_logs` via `public.fn_record_audit_log()`.

