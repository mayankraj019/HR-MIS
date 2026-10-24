# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
## Phase 2: Functional Specification & Authorization Architecture

**Document Reference**: `docs/functional-specification.md`  
**Version**: 2.0.0-PROPOSED  
**Author**: Senior HR MIS Business Analyst, Enterprise Application Architect & Security Architect  
**Organization**: BAIF Livelihoods (Gujarat) / BAIF Development Research Foundation  
**Project**: Swayamshree Project 2.0 (SSP 2.0) HR MIS  
**Status**: Ready for Stakeholder Review & Engineering Baseline  
**Date**: October 2026  

---

### Executive Summary & Scope of Phase 2

This functional specification provides the complete, implementation-ready architectural and functional baseline for the **BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS**. It translates the business charters from the primary client documents into unambiguous engineering specifications, security boundaries, and authorization rules.

In accordance with Phase 2 constraints:
- **No application modules are implemented in code during this phase.**
- The **Phase 1 Requirements Traceability Matrix** (`docs/requirements-traceability-matrix.md`) serves as the primary implementation reference.
- The **client source documents** (`ToR HR MIS SSP 2.0 Mobile App October 2026.docx`, `HR_MIS_Software_Requirements_Specification.pdf`, `HR_MIS_Complete_Application_Blueprint.pdf`, and `HR MIS Technical Specifications Annexure–I`) serve as the authoritative sources of business requirements.
- The **seven approved account types** (`SUPER_ADMIN`, `PROGRAMME_MANAGER`, `STATE_MANAGER`, `DISTRICT_MANAGER`, `BLOCK_MANAGER`, `MIS_MANAGER`, `EMPLOYEE`) are strictly preserved.
- All functional requirements preserve their established IDs (`FR-001` through `FR-034`, `NFR-01` through `NFR-14`, `BR-01` through `BR-14`, and `AC-01` through `AC-10`).
- Where client sources leave an operational threshold, approval level, or quota unspecified, it is cataloged in the **Stakeholder Decision Register** as a provisional recommendation requiring official BAIF confirmation.

---

### 1. Document Precedence & Baseline Inventory

#### 1.1 Document Hierarchy of Authority
1. **Tier 1 (Authoritative Business Requirements)**:
   - Official Terms of Reference (ToR) and Justification Note (October 2026).
   - Annexure–I: *HR MIS Technical Specifications & Feature Scope Matrix* (32 forms across 16 functional areas).
   - *HR MIS Software Requirements Specification (SRS) v1.0* (14 October 2026).
   - *HR MIS Complete Application Blueprint v1.0* (14 October 2026).
2. **Tier 2 (Architectural & Security Baselines)**:
   - Phase 1 Requirements Traceability Matrix (`docs/requirements-traceability-matrix.md`).
   - Phase 1 Requirements Inventory (`docs/requirements-inventory.md`).
   - Phase 1A Security Remediation & Verification Reports (`docs/phase-1a-remediation-report.md`, `docs/phase-1a-final-verification-report.md`).
   - Phase 1B Authentication Report (`docs/phase-1b-authentication-report.md`).
   - Phase 1C Offline-Sync & Review Reports (`docs/phase-1c-offline-sync-report.md`, `docs/phase-1c-review-and-acceptance-report.md`).
3. **Tier 3 (Database Schema & Security Definer Code)**:
   - Supabase PostgreSQL Migrations:
     - `20261023000001_initial_schema.sql` (Baseline DDL)
     - `20261024000001_phase1a_security_and_schema_remediation.sql` (Role & RLS baseline)
     - `20261024000002_phase1a_security_hardening_and_scoping_fix.sql` (Approval scoping)
     - `20261024000003_phase1c_offline_sync_and_idempotency.sql` (Offline sync & idempotency)

#### 1.2 Missing Document Audit
During the mandatory source review, all referenced documents were identified and verified within the repository. No primary source documents are missing.

---

### 2. Seven-Role Account Model & Concept Separation

To prevent privilege escalation and ensure separation of concerns, the system enforces a strict distinction between eight orthogonal concepts:

```mermaid
graph TD
    A["1. Auth Identity (Supabase auth.users UID)"] --> B["2. Account Status (Active, Suspended, Deactivated)"]
    B --> C["3. Employee Master Identity (public.employees ID)"]
    C --> D["4. Assigned Role (7 System Roles)"]
    C --> E["5. Reporting Hierarchy (Direct Subordinates)"]
    C --> F["6. Project Assignment (employee_project_mappings)"]
    C --> G["7. Geographic Assignment (employee_geography_mappings)"]
    D --> H["8. Granular Permissions (Module Actions)"]
    E --> H
    F --> H
    G --> H
```

#### 2.1 The Seven Approved Roles
1. **Super Admin (`SUPER_ADMIN`)**:
   - **Scope**: Organization-wide (BAIF Livelihoods Gujarat / Central).
   - **Purpose**: System administration, user account provisioning, role assignment, project master setup, security monitoring, and global audit inspection.
   - **Restriction**: Cannot alter transaction records directly without creating an audit log. Does not execute daily field visits or DAR punches.
2. **Programme Manager (`PROGRAMME_MANAGER`)**:
   - **Scope**: Programme-level (e.g. Swayamshree Project 2.0).
   - **Purpose**: Overall project monitoring, cross-district operational oversight, multi-district budget and tour approvals, high-level KRA reviews, and project report exports.
   - **Restriction**: Restricted to assigned project(s). Cannot manage system-level role configurations.
3. **State Manager (`STATE_MANAGER`)**:
   - **Scope**: State-level (Gujarat state operational territory).
   - **Purpose**: State-wide HR oversight, cross-district resource allocation, policy compliance monitoring, and state-level data aggregation.
   - **Restriction**: Restricted to operational units within the assigned state.
4. **District Manager (`DISTRICT_MANAGER`)**:
   - **Scope**: Assigned District(s) (e.g. Dahod, Panchmahal, Chhota Udepur).
   - **Purpose**: District-level team management, attendance regularisation, leave and tour approvals for Block Managers and district staff, task assignment, and monthly work plan sign-offs.
   - **Restriction**: Cannot view or approve transactions for districts not mapped to their profile.
5. **Block Manager (`BLOCK_MANAGER`)**:
   - **Scope**: Assigned Block(s) and operational clusters.
   - **Purpose**: Direct supervision of field staff (Field Officers, Animators, Community Resource Persons), first-level attendance verification, daily DAR review, and field visit inspection.
   - **Restriction**: Confined strictly to subordinates and villages within their assigned block.
6. **MIS Manager (`MIS_MANAGER`)**:
   - **Scope**: Organization-wide or Project-wide M&E analytical scope.
   - **Purpose**: Read-only monitoring, evaluation, statistical reporting, data quality auditing, and filtered Excel/PDF data export.
   - **Restriction**: **STRICTLY READ-ONLY**. Cannot approve leave, edit employee master data, modify attendance, or alter system permissions.
7. **Employee / Field Staff (`EMPLOYEE`)**:
   - **Scope**: Self / Own assigned village cluster.
   - **Purpose**: Personal GPS attendance check-in/out, DAR entry, field visit logging, tour plan submission, leave applications, task progress updates, and self-assessments.
   - **Restriction**: Can only view and mutate their own records. Zero access to other employees' submissions.

---

### 3. Comprehensive Module Functional Specifications

Every module from the Phase 1 Requirements Traceability Matrix and Annexure–I is specified below with operational rules, data ownership, approval logic, and acceptance criteria.

```
================================================================================
MODULE 1: EMPLOYEE MASTER & PROFILES
================================================================================
Requirement IDs: FR-003, FR-004, FR-016
Applicable Roles: SUPER_ADMIN (Manage), STATE_MANAGER / PROGRAMME_MANAGER (View Project), DISTRICT_MANAGER (View District), EMPLOYEE (View Self)
Source Reference: Annexure–I (Sr 1), SRS v1.0 §4.1, Blueprint §1.1

1. Functional Overview:
   Maintains the authoritative organizational record for all personnel. Serves as the single source of truth for employee identity, designations, departments, contact data, reporting relationships, and project/geographic assignments.

2. Data Ownership & Editability:
   - Creator: SUPER_ADMIN or authorized HR Administrator.
   - Owner: BAIF HR Department.
   - Permitted Editors: SUPER_ADMIN only.
   - Self-Editability: Employees may update personal mobile number and emergency contacts; all statutory and employment fields (Employee Code, Designation, Department, Base Location, Joining Date, Salary/Grade) are immutable to the employee.
   - Former/Deactivated Employees: Profile is soft-deactivated (is_active = FALSE). Historical records remain linked via foreign keys and cannot be deleted.

3. Geographic & Project Scope:
   - Mapped to primary project (SSP 2.0) and home district/block via employee_project_mappings and employee_geography_mappings.

4. Testable Acceptance Criteria:
   - AC-01: Attempting to insert a duplicate employee_code fails with 409 Conflict.
   - AC-01a: An employee querying /api/employees returns only their own record; a District Manager querying returns only employees mapped to their district.

================================================================================
MODULE 2: USER PROVISIONING & IDENTITY ADMINISTRATION
================================================================================
Requirement IDs: FR-001, FR-002, BR-01, AC-01
Applicable Roles: SUPER_ADMIN (Full Provisioning), MIS_MANAGER (Read Audit)
Source Reference: Annexure–I (Sr 16.1), SRS v1.0 §4.16, ToR §5

1. Functional Overview:
   Governs the authentication lifecycle, mapping between Supabase Auth (auth.users) and the Employee Master (public.employees). Enforces role assignments and account activation.

2. Security Safeguards:
   - Selecting a role on the login UI never grants that role. Roles are resolved solely from the verified public.employees database record.
   - Public self-registration is strictly disabled. All accounts are provisioned via invitation or administrative pre-creation.
   - Unlinked accounts (authenticated user with no linked employee profile) are intercepted by ProtectedRoute and assigned UNLINKED status.
   - Deactivated employees (is_active = FALSE) are immediately rejected with INACTIVE status upon session check.

3. Provisioning Workflow:
   Step 1: Super Admin creates Employee Master record with assigned role, project, and district.
   Step 2: Super Admin triggers an email invitation or creates credentials via admin API.
   Step 3: User sets password and logs in. System links auth.users.id to employees.user_id.
   Step 4: Status transitions to AUTHENTICATED.

================================================================================
MODULE 3: ATTENDANCE MANAGEMENT & REGULARISATION
================================================================================
Requirement IDs: FR-006, BR-07, BR-08, AC-03
Applicable Roles: EMPLOYEE (Punch), BLOCK_MANAGER / DISTRICT_MANAGER (Approve Regularisation), MIS_MANAGER (View Reports)
Source Reference: Annexure–I (Sr 2), SRS v1.0 §4.2, Blueprint §1.2

1. Functional Overview:
   Enables field and office staff to record daily attendance via GPS check-in (morning) and check-out (evening). Supports attendance regularisation requests when field conditions prevent hardware capture.

2. Operational & Security Rules:
   - Event Timestamp vs Server Timestamp: check_in_time stores local device capture time; server_received_at stores immutable PostgreSQL clock time.
   - Duplicate Punch Invariant: UNIQUE (employee_id, attendance_date, attendance_type) strictly prevents multiple check-ins or check-outs for the same session.
   - GPS Capture: Real hardware coordinates (latitude, longitude, accuracy_radius_meters) are mandatory. Mock location flags (is_mock_location) are evaluated; unverified fixes are rejected.
   - Check-Out Enforcement: Check-out punch requires an existing morning check-in on the same calendar day. If an employee forgets to check out, status remains INCOMPLETE until regularised.

3. Regularisation Workflow:
   - Initiator: Employee submits regularisation request with reason (e.g. battery dead, remote forest duty).
   - Approver: Direct Reporting Manager (Block or District Manager).
   - Approval Effect: Manager approval updates status from ABSENT/INCOMPLETE to PRESENT (REGULARISED). Original punch attempts remain logged in audit trail.

================================================================================
MODULE 4: FIELD VISITS EVIDENCE LOGGING
================================================================================
Requirement IDs: FR-007, BR-08, BR-09, AC-04
Applicable Roles: EMPLOYEE (Create), BLOCK_MANAGER / DISTRICT_MANAGER (Review), MIS_MANAGER (Monitor)
Source Reference: Annexure–I (Sr 3.1), SRS v1.0 §4.3, Blueprint §1.3

1. Functional Overview:
   Empirical verification of field activities. Staff record visit details, villages visited, beneficiaries/institutions met, qualitative outcomes, GNSS coordinates, and photo evidence.

2. Data Ownership & Editability:
   - Creator/Owner: Visiting Employee.
   - Submission: Once submitted, coordinates, visit date, and village become IMMUTABLE.
   - Offline Mode: Fully supported via offlineStore. Mutations queue locally and sync automatically when online.
   - Deletion: Employees cannot delete submitted field visits. Soft-archive is restricted to Super Admin upon formal justification.

3. Photo Evidence Standards:
   - Compressed client-side to < 1MB.
   - Uploaded to private Supabase Storage bucket field-evidence.
   - Accessible only via time-limited signed URLs (TTL: 60s).

================================================================================
MODULE 5: DAILY ACTIVITY REPORTING (DAR)
================================================================================
Requirement IDs: FR-008, BR-12, AC-04
Applicable Roles: EMPLOYEE (Log), BLOCK_MANAGER / DISTRICT_MANAGER (Review), MIS_MANAGER (Report)
Source Reference: Annexure–I (Sr 3.2), SRS v1.0 §4.3, Blueprint §1.3

1. Functional Overview:
   Captures daily operational tasks performed by field staff, including duration (hours), project link, activity category, location, and quantifiable deliverables.

2. Business Rules & Validations:
   - Duration Rule: Individual activity duration must be between 0.5 and 24.0 hours. Total daily cumulative DAR hours cannot exceed 24 hours.
   - Submission Cut-off: Daily activities should be logged by 8:00 PM on the activity date. Late submissions are flagged as LATE_SUBMISSION for compliance tracking (Module 17).
   - Derived Aggregation: DAR records automatically feed into Module 18 (Employee-wise Activity Report) without secondary re-entry.

================================================================================
MODULE 6: TOUR MANAGEMENT (PLANNING, APPROVAL & REPORTING)
================================================================================
Requirement IDs: FR-009, FR-010, AC-05
Applicable Roles: EMPLOYEE (Apply/Report), BLOCK_MANAGER / DISTRICT_MANAGER / PROGRAMME_MANAGER (Approve Plan & Expenses)
Source Reference: Annexure–I (Sr 3.3, 3.4), SRS v1.0 §4.3, Blueprint §1.3

1. Tour Plan Workflow:
   - Employee submits Tour Plan with travel dates, destinations, purpose, and estimated budget/advance request.
   - Reporting Manager reviews and approves/rejects with mandatory comments.
   - Approved Tour Plan unlocks the Tour Report submission.

2. Tour Report & Expense Reconciliation:
   - Post-travel, employee submits Tour Report detailing actual places visited, outcomes, and expense claims with attached receipt photos.
   - System validates actual dates and locations against the approved plan bounds.
   - Manager approves final report and forwards expense reconciliation to finance.

================================================================================
MODULE 7: LEAVE MANAGEMENT & LEDGER
================================================================================
Requirement IDs: FR-011, FR-012, BR-06, AC-06
Applicable Roles: EMPLOYEE (Apply/Cancel), REPORTING_MANAGER (Approve), SUPER_ADMIN (Credit Quotas)
Source Reference: Annexure–I (Sr 4.1, 4.2), SRS v1.0 §4.4, Blueprint §1.4

1. Functional Overview:
   End-to-end leave application, manager approval routing, balance tracking, and atomic balance debiting.

2. Atomic Ledger Architecture:
   - When leave is applied, status is SUBMITTED (quota hold placed).
   - When approved by Reporting Manager, an atomic PostgreSQL transaction debits leave_ledger.
   - Negative Balances: Strictly forbidden by database constraint (balance_after >= 0) unless negative entitlement is authorized.
   - Cancellation: If employee cancels approved leave, manager approval triggers an atomic credit back to the ledger with audit reference.

================================================================================
MODULE 8: TRAINING MANAGEMENT
================================================================================
Requirement IDs: FR-013, AC-07
Applicable Roles: SUPER_ADMIN / PROGRAMME_MANAGER (Schedule), REPORTING_MANAGER (Nominate), EMPLOYEE (Attend/Upload Certificate)
Source Reference: Annexure–I (Sr 5.1, 5.2), SRS v1.0 §4.5, Blueprint §1.5

1. Functional Overview:
   Tracks internal and external capacity building. Captures training needs, manager nominations, attendance, completion status, and digital certificates.

2. Data Model:
   - trainings: Title, organizer, dates, venue, project linkage.
   - training_nominations: Recommended employees with justification.
   - training_participations: Verified attendance, completion grade, certificate storage path.

================================================================================
MODULE 9: KRA & PERFORMANCE MANAGEMENT
================================================================================
Requirement IDs: FR-014, FR-019
Applicable Roles: SUPER_ADMIN / PROGRAMME_MANAGER (Define Templates), REPORTING_MANAGER (Set/Review), EMPLOYEE (Self-Assess)
Source Reference: Annexure–I (Sr 6.1, 6.2, 10), SRS v1.0 §4.6, §4.10

1. Functional Overview:
   Annual Key Result Area (KRA) setting and quarterly performance evaluations. Links employee targets to Swayamshree Project milestones.

2. Review Cycle & Scoring:
   - Step 1: Manager and employee agree on KRAs, weightages (summing to 100%), and measurable metrics.
   - Step 2: Employee logs quarterly achievements and submits qualitative self-assessment.
   - Step 3: Reporting Manager evaluates deliverables, enters review comments, and assigns numerical scores.
   - State Locking: Once manager scores are finalized, the review period is LOCKED and immutable.

================================================================================
MODULE 10: WORK PLANNING & TASK MANAGEMENT
================================================================================
Requirement IDs: FR-015
Applicable Roles: REPORTING_MANAGER (Assign Tasks, Approve Plans), EMPLOYEE (Submit Plan, Update Tasks)
Source Reference: Annexure–I (Sr 7.1, 7.2), SRS v1.0 §4.7

1. Functional Overview:
   Enables weekly and monthly operational work planning. Managers assign structured tasks with priorities (LOW, MEDIUM, HIGH, URGENT) and deadlines.

2. Overdue Tracking:
   - Automated nightly job evaluates assigned_tasks where status != 'COMPLETED' AND due_date < CURRENT_DATE.
   - Flags tasks as OVERDUE and generates notification to employee and manager.

================================================================================
MODULE 11: PROGRAMME LINKAGE & BENEFICIARY MAPPING
================================================================================
Requirement IDs: FR-016, FR-017
Applicable Roles: SUPER_ADMIN / PROGRAMME_MANAGER (Configure Masters), EMPLOYEE (Tag Activities)
Source Reference: Annexure–I (Sr 8.1, 8.2), SRS v1.0 §4.8

1. Functional Overview:
   Binds field activities to Swayamshree Project 2.0 operational targets and community institutions (Self-Help Groups - SHGs, Farmer Producer Organizations - FPOs, and individual beneficiaries).

2. Deduplication & Integrity:
   - Community institutions possess unique institutional registration codes.
   - Field visit and DAR submissions select from authorized master data dropdowns, preventing spelling mutations or duplicate community group records.

================================================================================
MODULE 12: STAKEHOLDER CONVERGENCE & INTERNAL MEETINGS
================================================================================
Requirement IDs: FR-018
Applicable Roles: ALL ROLES (Create/View within Scope)
Source Reference: Annexure–I (Sr 9.1, 9.2), SRS v1.0 §4.9

1. Functional Overview:
   - External Convergence Meetings: Documents coordination with government departments, NABARD, CSR partners, and financial institutions (attendees, GPS, photos, outcomes).
   - Internal Meetings: Documents team reviews, records action points, assigns single-point owners, sets target completion dates, and tracks closure status.

================================================================================
MODULE 13: HR DOCUMENT REPOSITORY
================================================================================
Requirement IDs: FR-020, NFR-13, AC-09
Applicable Roles: SUPER_ADMIN (Full Admin), EMPLOYEE (View Own Approved Docs)
Source Reference: Annexure–I (Sr 11), SRS v1.0 §4.11

1. Functional Overview:
   Secure digital repository for personnel records: appointment letters, contracts, academic credentials, identity proofs (Aadhaar/PAN), appraisal letters, and exit clearances.

2. Security Architecture:
   - Stored in private Supabase Storage bucket employee-docs.
   - Public access is disabled (zero direct bucket URL access).
   - Download requires an authenticated request that generates a signed URL with a maximum time-to-live of 60 seconds.
   - All document downloads are audited in system_activity_logs.

================================================================================
MODULE 14: ONBOARDING & JOINING CHECKLIST
================================================================================
Requirement IDs: FR-021
Applicable Roles: SUPER_ADMIN / HR ADMIN (Manage), EMPLOYEE (View/Upload)
Source Reference: Annexure–I (Sr 12), SRS v1.0 §4.12

1. Functional Overview:
   Structured workflow for new hires. Manages KYC submission, induction completion, asset allocation, policy acknowledgement, and manager mapping prior to full operational activation.

================================================================================
MODULE 15: EXIT MANAGEMENT & CLEARANCE
================================================================================
Requirement IDs: FR-022
Applicable Roles: EMPLOYEE (Submit Resignation), MANAGERS (Clearance), SUPER_ADMIN (Final Deactivation)
Source Reference: Annexure–I (Sr 13), SRS v1.0 §4.13

1. Functional Overview:
   Governs employee resignation, notice period calculation, handover documentation, multi-department clearances (IT, Assets, Finance, Project), exit interview, and final system deactivation.

2. Deactivation Safeguard:
   - Final clearance approval automatically switches employees.is_active = FALSE and invalidates all active sessions in Supabase Auth.
   - Historical records created by the separated employee remain intact for audit and reporting.

================================================================================
MODULE 16: HR COMPLIANCE & SUBMISSION MONITORING
================================================================================
Requirement IDs: FR-023
Applicable Roles: MANAGERS (Monitor Team), SUPER_ADMIN / MIS_MANAGER (Organization Monitor)
Source Reference: Annexure–I (Sr 14), SRS v1.0 §4.14

1. Functional Overview:
   Automated compliance engine. Evaluates staff adherence to mandatory submission deadlines (daily attendance punch, daily DAR submission, monthly work plan).
   Generates non-compliance summaries and automated reminder notices.

================================================================================
MODULE 17: ANALYTICAL DASHBOARDS & DERIVED REPORTS
================================================================================
Requirement IDs: FR-024, FR-032, BR-11, AC-07
Applicable Roles: MANAGERS & SUPER_ADMIN (View Scoped Dashboards), MIS_MANAGER (M&E Oversight)
Source Reference: Annexure–I (Sr 15.1 - 15.6), SRS v1.0 §4.15

1. Functional Overview:
   Real-time aggregation of operational metrics across attendance, DAR, field visits, tours, and leave.
   Adheres to BR-11: Reports aggregate exclusively from approved/confirmed transactional records; draft or rejected items are excluded.

================================================================================
MODULE 18: AUTHORIZED MULTI-FORMAT DATA EXPORT
================================================================================
Requirement IDs: FR-025, AC-07
Applicable Roles: MANAGERS (Export Scoped Team), MIS_MANAGER / SUPER_ADMIN (Export Organization Data)
Source Reference: Annexure–I (Sr 15.7), SRS v1.0 §4.15

1. Functional Overview:
   Generates filtered datasets in Excel (XLSX) and PDF formats. Enforces the identical Row Level Security bounds as the online user interface.
   Exports are watermarked with user ID and timestamp, and logged in system_activity_logs.

================================================================================
MODULE 19: IMMUTABLE AUDIT TRAIL
================================================================================
Requirement IDs: FR-026, NFR-08, BR-14, AC-10
Applicable Roles: SUPER_ADMIN (Inspect), MIS_MANAGER (Inspect Read-Only)
Source Reference: Annexure–I (Sr 16.2), SRS v1.0 §4.16

1. Functional Overview:
   Append-only audit trail in system_activity_logs driven by PostgreSQL SECURITY DEFINER triggers. Captures actor_id, timestamp, entity_name, record_id, action (INSERT, UPDATE, DELETE), old_data, and new_data.
   Direct UPDATE and DELETE permissions are revoked from all database roles.

================================================================================
MODULE 20: SYSTEM CONFIGURATION & PERMISSIONS
================================================================================
Requirement IDs: FR-034
Applicable Roles: SUPER_ADMIN Only
Source Reference: Annexure–I (Sr 16.1), SRS v1.0 §4.16

1. Functional Overview:
   Master parameter configuration: geofencing radii, grace periods, submission cut-off hours, holiday calendars, and delegation rules.
```

---

### 4. User Provisioning & Account Lifecycle Architecture

#### 4.1 Account Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> PRE_PROVISIONED: Super Admin creates Employee Master Record
    PRE_PROVISIONED --> INVITED: Auth invitation sent / Credentials generated
    INVITED --> UNLINKED: User signs in but Auth UID not linked
    UNLINKED --> AUTHENTICATED: Auth UID linked to Employee ID & is_active = TRUE
    AUTHENTICATED --> SUSPENDED: Temporary administrative hold
    SUSPENDED --> AUTHENTICATED: Admin reactivation
    AUTHENTICATED --> DEACTIVATED: Exit clearance completed
    DEACTIVATED --> [*]: Account locked permanently; Historical records preserved
```

#### 4.2 Permitted Provisioning Actions by Role

| Provisioning Action | `SUPER_ADMIN` | `PROGRAMME_MANAGER` | `STATE_MANAGER` | `DISTRICT_MANAGER` | `BLOCK_MANAGER` | `MIS_MANAGER` | `EMPLOYEE` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Create Employee Master** | Allowed | Denied | Denied | Denied | Denied | Denied | Denied |
| **Assign Employee Code** | Allowed | Denied | Denied | Denied | Denied | Denied | Denied |
| **Link Auth Account to Employee** | Allowed | Denied | Denied | Denied | Denied | Denied | Denied |
| **Assign Account Role** | Allowed | Denied | Denied | Denied | Denied | Denied | Denied |
| **Assign Project Mapping** | Allowed | Conditional [Assigned Project] | Denied | Denied | Denied | Denied | Denied |
| **Assign District / Block Scope** | Allowed | Conditional [Within Project] | Conditional [Within State] | Conditional [Within District] | Denied | Denied | Denied |
| **Assign Reporting Manager** | Allowed | Conditional [Project Staff] | Conditional [State Staff] | Conditional [District Staff] | Denied | Denied | Denied |
| **Suspend Account** | Allowed | Denied | Denied | Denied | Denied | Denied | Denied |
| **Reactivate Account** | Allowed | Denied | Denied | Denied | Denied | Denied | Denied |
| **Final Exit Deactivation** | Allowed | Denied | Denied | Denied | Denied | Denied | Denied |

---

### 5. HR Document Security & Classification Matrix

To comply with the Digital Personal Data Protection (DPDP) Act and protect employee privacy, HR documents are classified into four security tiers:

| Document Tier | Examples | View Access | Upload Access | Amendment Rule | Storage & Encryption | Audit Requirement |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Tier 1: Public / General HR** | Holiday calendars, HR policy handbook, travel guidelines, circulars | All authenticated users | `SUPER_ADMIN` | Versioned replacement by Admin | Public CDN cache / standard storage | Log upload only |
| **Tier 2: Operational Proof** | Field visit photos, tour travel receipts, meeting attendance sheets | Submitting Employee, Reporting Managers in Scope, Super Admin | Record Submitter | Immutable once approved; replacement requires rejection workflow | Private bucket; signed URL (TTL: 60s); client-side compression | Log access & upload |
| **Tier 3: Confidential Employee Records** | Appointment letters, employment contracts, educational certificates, KYC (Aadhaar/PAN), bank details | Record Owner (Employee), Super Admin | Super Admin, Employee (during onboarding) | Immutable; corrections require Super Admin audit note | Private bucket `employee-docs`; signed URL (TTL: 60s); AES-256 rest encryption | Mandatory log of all view & download actions with IP & actor |
| **Tier 4: Sensitive Performance & Disciplinary** | KRA review evaluations, appraisal ratings, disciplinary notices, exit interviews | Employee (Own final review), Reporting Manager, Super Admin | Assigned Reviewing Manager, Super Admin | Immutable after review period closes | Private bucket; signed URL (TTL: 60s); restricted API endpoints | Mandatory log of all access events |

---

### 6. End-to-End Security Architecture & Enforcement Model

The application enforces a multi-tier defense-in-depth model where **client-side route guards are treated strictly as user-experience conveniences, not security boundaries**. Every single data query and mutation must satisfy six mandatory backend gates:

```
[Incoming Request]
       │
       ▼
Gate 1: Authenticated Identity Check (Valid Supabase JWT signature, unexpired session)
       │
       ▼
Gate 2: Account Status Validation (public.employees.is_active = TRUE; not quarantined)
       │
       ▼
Gate 3: Role Authorization (Role is one of the 7 approved roles; permitted for endpoint)
       │
       ▼
Gate 4: Granular Action Permission (Action is Allowed or satisfies explicit Condition)
       │
       ▼
Gate 5: Scope Boundary Check (Record's project_id, district_id, block_id in user's scope)
       │
       ▼
Gate 6: Workflow & Ownership Invariants (Own record, or direct subordinate, or valid state)
       │
       ▼
[Execute Database Query / Mutation]
       │
       ▼
[PostgreSQL Audit Trigger Fires -> Append to system_activity_logs]
```

#### 6.1 Architectural Allocation of Security Responsibilities

1. **Authentication Layer (Supabase GoTrue)**:
   - Validates user credentials and issues asymmetric cryptographic JWT session tokens.
   - Enforces password entropy and session expiration.
   - Service-role key is never bundled into mobile app or browser code.
2. **Database Engine & Row Level Security (PostgreSQL)**:
   - RLS is enabled on 100% of tables.
   - `get_auth_employee_id()` and `get_auth_user_role()` helper functions resolve identity directly from JWT claims.
   - Enforces data isolation between districts, blocks, and projects even if a compromised client bypasses the UI.
3. **Storage Security Policies (Supabase Storage)**:
   - Buckets `field-evidence` and `employee-docs` are private.
   - RLS on `storage.objects` permits access only via validated employee mapping.
   - Presigned time-limited URLs (60s TTL) prevent hotlinking or unauthorized asset distribution.
4. **Offline Synchronization Security Boundary**:
   - Mutations captured offline contain client timestamps and coordinates.
   - Upon upload, the backend validates:
     a) Active authenticated session matches mutation `user_id`.
     b) Employee mapping matches mutation `employee_id`.
     c) Business validation rules and composite uniqueness constraints.
     d) Immutable `server_received_at` timestamp is recorded by PostgreSQL.

---

### 7. Stakeholder Decision Register & Unresolved Policies

Where source requirements do not specify numerical thresholds or operational policies, the system provides **provisional recommendations** that must be reviewed and officially ratified by BAIF stakeholders before Module implementation:

| Decision ID | Domain | Unresolved Question | Evidence Reviewed | Recommended Default (Provisional) | Operational & Security Consequences | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **`DEC-01`** | Attendance | Permitted grace period before marking late check-in? | Annexure–I (Sr 2), ToR §4 | 15-minute grace period (e.g. 9:45 AM for 9:30 AM shift). | Enforces punctuality while preventing excessive regularisation tickets. | `NEEDS CONFIRMATION` |
| **`DEC-02`** | Attendance | Action when check-out is missing at midnight? | Annexure–I (Sr 2), BR-07 | Session marked `INCOMPLETE`; requires Block/District Manager regularisation. | Prevents fabricating full working day hours without confirmation. | `NEEDS CONFIRMATION` |
| **`DEC-03`** | Attendance | Geofence radius for office check-ins? | Annexure–I (Sr 2), BR-08 | 100 meters around registered office coordinates; advisory for field staff. | Balances GPS drift in rural areas with location integrity. | `NEEDS CONFIRMATION` |
| **`DEC-04`** | Operations | Daily Activity Report (DAR) cut-off time? | Annexure–I (Sr 3.2), BR-12 | 8:00 PM on activity date. Submissions after 8:00 PM flagged as `LATE`. | Standardizes operational reporting discipline across field units. | `NEEDS CONFIRMATION` |
| **`DEC-05`** | Operations | Offline data maximum retention before forced sync? | Annexure–I (Sr 2-14), BR-10 | 72 hours (3 days). App alerts user if unsynced mutations exceed 3 days. | Prevents stale data accumulation on lost or damaged mobile devices. | `NEEDS CONFIRMATION` |
| **`DEC-06`** | Tour | Advance notice requirement for Tour Plans? | Annexure–I (Sr 3.3) | 3 calendar days prior to planned travel date. | Ensures managers have time to review and arrange advance budgets. | `NEEDS CONFIRMATION` |
| **`DEC-07`** | Leave | Annual leave quotas by category? | Annexure–I (Sr 4.1), BR-06 | Casual: 12 days, Sick: 10 days, Earned: 15 days per calendar year. | Standard NGO sector baseline; parameters are configurable in DB. | `NEEDS CONFIRMATION` |
| **`DEC-08`** | Leave | Treatment of intervening holidays and weekends? | Annexure–I (Sr 4.1) | Excluded from leave day count for Casual/Sick; included for continuous leave > 5 days. | Standard HR practice; avoids penalizing staff for public holidays. | `NEEDS CONFIRMATION` |
| **`DEC-09`** | Performance | KRA evaluation cycle and scoring scale? | Annexure–I (Sr 6.1, 6.2) | Quarterly review; 1–5 numerical scale with defined performance bands. | Provides objective data for annual increments and performance reviews. | `NEEDS CONFIRMATION` |
| **`DEC-10`** | Documents | Digital KYC mandatory requirements for onboarding? | Annexure–I (Sr 12) | Aadhaar card, PAN card, Bank passbook/cancelled cheque, Degree certificate. | Mandatory for payroll bank transfer and statutory compliance. | `NEEDS CONFIRMATION` |
| **`DEC-11`** | Hierarchy | Dual reporting matrix (Project vs Admin)? | ToR §1, Annexure–I (Sr 8) | Single line manager for leave/attendance; functional project manager for tours/tasks. | Streamlines administrative approvals while keeping project alignment. | `NEEDS CONFIRMATION` |
| **`DEC-12`** | Retention | Audit log and transaction data retention period? | Annexure–I (Sr 16.2), BR-14 | 7 years online/near-line retention for compliance and statutory audit. | Complies with Indian Companies Act and donor audit requirements. | `NEEDS CONFIRMATION` |

---

### 8. Phase 2 Verification & Cross-References

This functional specification is accompanied by three detailed companion architectural documents:
1. **[docs/role-permission-matrix.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/role-permission-matrix.md)**: Exhaustive action-level permission tables across all 16 module areas and all 7 account types.
2. **[docs/organisation-and-data-scope.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/organisation-and-data-scope.md)**: Independent geographic (State/District/Block/Village) and Project data scoping architecture.
3. **[docs/approval-rules.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/approval-rules.md)**: Comprehensive state machines, separation of duties, delegation rules, and rejection handling.
