# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
## Phase 2: Approval Rules & Workflow State Machine Architecture

**Document Reference**: `docs/approval-rules.md`  
**Version**: 2.0.0-PROPOSED  
**Author**: Senior HR MIS Business Analyst & Security Architect  
**Organization**: BAIF Livelihoods (Gujarat) / BAIF Development Research Foundation  
**Status**: Ready for Stakeholder Review  
**Date**: October 2026  

---

### Executive Summary

In enterprise field operations, approvals represent high-risk control gates involving financial commitments (travel advances, expense reimbursements), statutory compliance (leave records, working days), and operational authorizations.

This document establishes the formal **Approval Rules & Workflow State Machine Architecture** for the BAIF SSP 2.0 HR MIS. It defines:
1. The **Reporting Relationship Model** (how line managers are assigned and evaluated).
2. The **Universal Workflow State Machine** (states, transitions, and rejection accountability).
3. Detailed approval workflows for all 10 approval-driven modules.
4. The **Separation of Duties & Self-Approval Prevention Invariants**.
5. Handling of pending workflows during manager changes, transfers, and departures.
6. The **Temporary Delegation Protocol**.

---

### 1. Reporting Relationship Model

The reporting hierarchy is defined independently of role privileges. Holding a manager role (`BLOCK_MANAGER`, `DISTRICT_MANAGER`, `PROGRAMME_MANAGER`) does not confer universal approval power; a manager can approve transactions **only for employees who formally report to them within their assigned project and geographic scope**.

#### 1.1 Direct Line Reporting (`reporting_manager_id`)
- Every employee record in `public.employees` contains a `reporting_manager_id UUID REFERENCES employees(id)`.
- The direct reporting manager is the primary approver for:
  - Daily Attendance Regularisation
  - Leave Applications
  - Tour Plans and Tour Reports
  - Weekly and Monthly Work Plans
  - Quarterly KRA Performance Reviews

#### 1.2 Multi-Tier Hierarchical Approval Model

```mermaid
graph TD
    A["Field Staff / Employee (Cluster Level)"] -->|Reports to| B["Block Manager (Block Level)"]
    B -->|Reports to| C["District Manager (District Level)"]
    C -->|Reports to| D["Programme Manager / State Manager (Project/State Level)"]
    D -->|Reports to| E["Vice President / Regional Director (Executive Level)"]
```

#### 1.3 Approval Scoping Invariant in PostgreSQL RLS
The database strictly restricts approval mutations to authorized direct managers or higher managers within the same geographic chain:

```sql
-- Hardened Subordinate Scoping Invariant (Phase 1A / Phase 1C)
CREATE POLICY "Leave request approval policy" ON leave_requests
    FOR UPDATE TO authenticated
    USING (
        -- Approver must be the direct reporting manager of the employee
        employee_id IN (
            SELECT e.id FROM employees e 
            WHERE e.reporting_manager_id = get_auth_employee_id()
        )
        OR is_super_admin()
    )
    WITH CHECK (
        employee_id IN (
            SELECT e.id FROM employees e 
            WHERE e.reporting_manager_id = get_auth_employee_id()
        )
        OR is_super_admin()
    );
```

---

### 2. Universal Workflow State Machine

All approval-driven modules adhere to an immutable state machine:

```mermaid
stateDiagram-v2
    [*] --> DRAFT: Creator initiates record
    DRAFT --> SUBMITTED: Creator formally submits
    DRAFT --> CANCELLED: Creator abandons draft
    
    SUBMITTED --> UNDER_REVIEW: Reviewer opens ticket
    UNDER_REVIEW --> APPROVED: Authorized approver confirms
    UNDER_REVIEW --> REJECTED: Approver rejects with mandatory remarks
    UNDER_REVIEW --> RETURNED_FOR_CORRECTION: Approver requests amendments
    
    RETURNED_FOR_CORRECTION --> SUBMITTED: Creator corrects & resubmits
    RETURNED_FOR_CORRECTION --> CANCELLED: Creator withdraws request
    
    APPROVED --> CANCELLED: Creator requests cancellation (Requires Manager Sign-off)
    REJECTED --> [*]
    CANCELLED --> [*]
```

#### 2.1 State Definitions:
1. **`DRAFT`**: Record is saved locally or on the server. Mutable by creator. Invisible to reporting managers and excluded from official management reports.
2. **`SUBMITTED`**: Record is formally locked against creator modification. Queued in reporting manager’s approval inbox. Quota holds (e.g. leave balance hold) are placed.
3. **`UNDER_REVIEW`**: Approver has opened and acknowledged the request.
4. **`APPROVED`**: Record is formally ratified. Stored procedures execute downstream transactions (e.g. atomic leave ledger debit, tour report unlock). Record becomes permanently immutable.
5. **`REJECTED`**: Record is denied. **Mandates non-empty textual rejection remarks (`rejection_remarks`)**. Quota holds are released. Cannot be resubmitted; creator must create a new request if needed.
6. **`RETURNED_FOR_CORRECTION`**: Approver identifies minor errors (e.g. wrong attachment, incorrect date). Mandates correction instructions. Record unlocks for creator amendment and resubmission.
7. **`CANCELLED`**: An approved or submitted record is withdrawn. Cancellation of an approved item requires manager authorization to credit balances or release funds.

---

### 3. Detailed Workflow Specifications by Module

```
================================================================================
WORKFLOW 1: LEAVE APPLICATION & CANCELLATION
================================================================================
Initiator: Employee
Reviewer / Approver: Direct Reporting Manager (reporting_manager_id)
Escalation Approver: Next-Level Manager (District Manager / Programme Manager)
Rejection Authority: Reporting Manager, Super Admin
Return-for-Correction: Permitted (e.g. to attach medical certificate)

Permitted State Transitions:
  DRAFT -> SUBMITTED -> APPROVED -> CANCELLED
  SUBMITTED -> REJECTED
  SUBMITTED -> RETURNED_FOR_CORRECTION -> SUBMITTED

Business Rules:
  - Atomic Ledger Debit: Approval triggers PostgreSQL process_leave_approval() which atomically debits leave_ledger.
  - Mandatory Comments: Rejection or Return-for-Correction strictly requires comments (min 10 characters).
  - Cancellation Flow: If an approved leave is cancelled, the employee initiates a cancellation request. Manager approval atomically credits the days back to leave_ledger with an audit note.

================================================================================
WORKFLOW 2: ATTENDANCE REGULARISATION
================================================================================
Initiator: Employee (marked Absent, Late, or Incomplete)
Reviewer / Approver: Direct Reporting Manager (Block or District Manager)
Rejection Authority: Reporting Manager
Return-for-Correction: Not Permitted (Binary Decision: Approve regularisation or Reject)

Permitted State Transitions:
  SUBMITTED -> APPROVED
  SUBMITTED -> REJECTED

Business Rules:
  - Mandatory Justification: Employee must state operational cause (e.g. "Field transit in deep forest with no GNSS fix", "Phone battery died during official tour").
  - Audit Trail: Original GPS punch logs and capture attempts remain permanently in attendance_records and audit trail; regularisation updates status to PRESENT (REGULARISED).

================================================================================
WORKFLOW 3: TOUR PLAN & BUDGET ADVANCE APPROVAL
================================================================================
Initiator: Employee / Field Staff / Manager
Reviewer / Approver:
  - Block Staff -> Approved by Block Manager.
  - Block Managers -> Approved by District Manager.
  - District Managers -> Approved by Programme Manager / State Manager.
  - High Budget Tours (> ₹10,000) -> Dual Approval: District Manager + Programme Manager.
Rejection Authority: Assigned Approving Manager
Return-for-Correction: Permitted (e.g. to reduce requested budget or alter dates)

Permitted State Transitions:
  DRAFT -> SUBMITTED -> APPROVED -> CANCELLED
  SUBMITTED -> REJECTED
  SUBMITTED -> RETURNED_FOR_CORRECTION -> SUBMITTED

Business Rules:
  - Advance Notice: Tour Plan must be submitted at least 3 calendar days prior to departure (Decision DEC-06).
  - Unlocking Tour Report: Only an APPROVED Tour Plan permits the creation of a Tour Report.

================================================================================
WORKFLOW 4: TOUR REPORT & EXPENSE CLAIM RECONCILIATION
================================================================================
Initiator: Travelling Employee
Reviewer / Approver: Direct Reporting Manager & Project Finance Officer
Rejection Authority: Reporting Manager
Return-for-Correction: Permitted (e.g. missing expense receipts, unclear outcome)

Permitted State Transitions:
  DRAFT -> SUBMITTED -> APPROVED
  SUBMITTED -> REJECTED
  SUBMITTED -> RETURNED_FOR_CORRECTION -> SUBMITTED

Business Rules:
  - Verification: Manager reviews actual places visited against the approved plan.
  - Expense Receipts: Claims exceeding ₹500 mandate photo evidence of receipt/bill.
  - Post-Approval: Approval locks the report and forwards expense voucher to finance.

================================================================================
WORKFLOW 5: WEEKLY & MONTHLY WORK PLAN APPROVAL
================================================================================
Initiator: Employee
Reviewer / Approver: Direct Reporting Manager
Rejection Authority: Reporting Manager
Return-for-Correction: Permitted (to refine targets or add priority tasks)

Permitted State Transitions:
  DRAFT -> SUBMITTED -> APPROVED
  SUBMITTED -> REJECTED
  SUBMITTED -> RETURNED_FOR_CORRECTION -> SUBMITTED

Business Rules:
  - Submission Schedule: Weekly plans submitted by Monday 10:00 AM; Monthly plans by 1st of the month.
  - Manager Action: Approved plan establishes the operational baseline for task tracking (Module 10).

================================================================================
WORKFLOW 6: KRA SETTING & QUARTERLY PERFORMANCE EVALUATION
================================================================================
Initiator: Employee and Reporting Manager (Joint draft)
Approver (KRA Setting): District Manager / Programme Manager
Approver (Review & Scores): Direct Reporting Manager, countersigned by Programme Manager
Rejection Authority: Reviewing Manager
Return-for-Correction: Permitted

Permitted State Transitions:
  DRAFT -> SUBMITTED_SELF_ASSESSMENT -> MANAGER_REVIEWED -> FINAL_LOCKED

Business Rules:
  - Review Locking: Once manager scores and remarks are submitted, the evaluation becomes permanently LOCKED.
  - Immutable Audit: Any post-lock revision requires Super Admin executive intervention with logged rationale.

================================================================================
WORKFLOW 7: EMPLOYEE ONBOARDING & JOINING CLEARANCE
================================================================================
Initiator: HR Administrator
Reviewers: Block Manager, District IT / Asset Coordinator, Project Head
Final Approver: Super Admin / Regional HR Head

Permitted State Transitions:
  INITIATED -> DOCUMENTS_VERIFIED -> INDUCTION_COMPLETED -> ACTIVATED

Business Rules:
  - Hard Gate: Account status cannot become AUTHENTICATED until all mandatory onboarding checklist items (Aadhaar, PAN, Bank, Contract) are verified.

================================================================================
WORKFLOW 8: EMPLOYEE EXIT & CLEARANCE
================================================================================
Initiator: Employee (Submits Resignation)
Clearance Reviewers:
  1. Department / Line Manager (Handover of files, tasks & project notes)
  2. IT / Asset Custodian (Return of mobile device, SIM, laptop, keys)
  3. Finance Officer (Settlement of travel advances, imprest cash)
Final Approver: Super Admin / Regional Director

Permitted State Transitions:
  RESIGNED -> CLEARANCE_PENDING -> CLEARED -> SEPARATED (DEACTIVATED)

Business Rules:
  - Account Locking: Final clearance approval immediately triggers employees.is_active = FALSE and revokes all active Supabase Auth sessions.
```

---

### 4. Separation of Duties & Self-Approval Prevention

A core security invariant of the BAIF HR MIS is the **strict prohibition of self-approval**. Under no circumstances may an employee approve their own workflow submissions:

| Initiator Role | Permitted Approver | Prohibited Approver | Security Enforcement Mechanism |
| :--- | :--- | :--- | :--- |
| **`EMPLOYEE`** | Direct Reporting Manager (`reporting_manager_id`) | Submitting Employee | Database RLS: `employee_id != get_auth_employee_id()` |
| **`BLOCK_MANAGER`** | Assigned `DISTRICT_MANAGER` | Self (Block Manager) | RLS policy verifies `reporting_manager_id` matches DM |
| **`DISTRICT_MANAGER`** | Assigned `PROGRAMME_MANAGER` or `STATE_MANAGER` | Self (District Manager) | RLS policy verifies `reporting_manager_id` matches PM/SM |
| **`PROGRAMME_MANAGER`** | Regional Director / VP (`SUPER_ADMIN`) | Self (Programme Manager) | RLS policy verifies approver is Executive |
| **`SUPER_ADMIN`** | Peer Admin or Board Governance | Self (when filing personal leave/tours) | Admin must have an assigned manager for personal leave |

---

### 5. Managing Reporting-Hierarchy Disruptions

In dynamic rural projects, manager transfers, leaves, and departures frequently disrupt approval queues. The following protocols govern hierarchy disruptions:

#### 5.1 Manager Departures & Reassignments
1. **Transfer of Manager**: When Manager $M_1$ departs or is transferred, the Super Admin updates `reporting_manager_id` on all subordinate records to Manager $M_2$.
2. **Pending Queue Migration**: All existing `SUBMITTED` requests automatically appear in $M_2$’s approval inbox because approval RLS dynamically queries `reporting_manager_id = get_auth_employee_id()`.
3. **Audit History**: Historical approvals executed by $M_1$ remain permanently attributed to $M_1$ via `approved_by UUID` foreign keys.

#### 5.2 Temporary Delegation Protocol
If a manager takes extended leave (> 5 days) or is incapacitated:
1. **Delegation Ticket**: Super Admin or the manager creates a temporary delegation record:
   ```sql
   CREATE TABLE IF NOT EXISTS manager_delegations (
       id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
       delegator_id UUID NOT NULL REFERENCES employees(id),
       delegatee_id UUID NOT NULL REFERENCES employees(id),
       start_date DATE NOT NULL,
       end_date DATE NOT NULL,
       is_active BOOLEAN NOT NULL DEFAULT TRUE,
       created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
       CONSTRAINT chk_different_employees CHECK (delegator_id != delegatee_id)
   );
   ```
2. **Delegation Scope**: The delegatee gains approval rights for the delegator’s direct subordinates strictly within the `start_date` to `end_date` window.
3. **Audit Tracking**: Approvals executed during delegation are stamped with `approved_by = delegatee_id` and flagged as `IS_DELEGATED = TRUE`.

---

### 6. Implementation Cross-References

This approval rules architecture is directly integrated with:
1. **[docs/functional-specification.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/functional-specification.md)**: Full module functional requirements and data models.
2. **[docs/role-permission-matrix.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/role-permission-matrix.md)**: Granular action codes for every role.
3. **[docs/organisation-and-data-scope.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/organisation-and-data-scope.md)**: Project and geographic boundary enforcement.
