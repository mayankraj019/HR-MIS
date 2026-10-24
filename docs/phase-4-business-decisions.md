# Phase 4 Business & Policy Decisions Register

**Project:** BAIF HR MIS (Swayamshree Project 2.0 - BAIF Livelihoods Gujarat)  
**Document Version:** 1.0.0  
**Date:** 2026-10-24  
**Classification:** Operational Governance & Policy Formulation  
**Status:** PENDING STAKEHOLDER APPROVAL  

---

## 1. Executive Summary

During the Phase 4 database foundation hardening and independent verification cycles, three key operational and workflow questions were identified where business policy was underspecified in the original requirements. 

In accordance with strict pair-programming and engineering governance principles, technical assumptions must not replace stakeholder approval. This document formally captures each unresolved decision, analyzes the available options and their operational impacts, provides an engineering recommendation aligned with the existing architecture, and designates the responsible stakeholder for sign-off.

---

## 2. Decision Register

### Decision 1: Overnight Attendance Shift & Checkout Architecture (DAT-03)

#### Problem Statement:
Field officers and veterinary staff frequently engage in emergency interventions (e.g. night livestock deliveries, crisis management) spanning calendar boundaries (e.g., check-in at 21:00 on Day 1, check-out at 05:00 on Day 2). 

The underlying schema enforces:
* `attendance_date DATE NOT NULL`
* `check_in_time TIMESTAMPTZ NOT NULL`
* `check_out_time TIMESTAMPTZ`
* `CONSTRAINT uq_attendance_emp_date UNIQUE (employee_id, attendance_date, attendance_type)`
* `CONSTRAINT chk_attendance_checkout_after_checkin CHECK (check_out_time >= check_in_time)`

If the mobile client treats a next-morning punch as a fresh check-in on Day 2, Day 1 remains indefinitely flagged as `INCOMPLETE`, generating false regularisation backlogs and misrepresenting attendance stats.

#### Options Under Consideration:

* **Option A (Recommended — Session Updating):**
  * *Mechanism:* The attendance session is permanently anchored to the check-in calendar day (`attendance_date = Day 1`). When the user checks out the following morning, the client updates the existing open session (`UPDATE attendance_records SET check_out_time = ... WHERE id = :sessionId`).
  * *Operational Impact:*
    - The PostgreSQL check constraint `check_out_time >= check_in_time` evaluates full UTC timestamps (`TIMESTAMPTZ`) and naturally passes across midnight.
    - Zero breaking schema changes.
    - Day 1 reflects the full 8-hour shift.
    - Day 2 morning allows the employee to start a new shift after appropriate rest, without unique constraint conflicts.
  * *Technical Requirement:* Mobile UI must present an "Active Shift" card with a "Check Out" button whenever an unclosed punch exists within the previous 24 hours.

* **Option B (Dedicated Shift-Pairing Trigger):**
  * *Mechanism:* The database introduces a trigger on `BEFORE INSERT ON attendance_records`. If an `INSERT` arrives with `check_out_time` populated but no `check_in_time`, the trigger scans for an open session on `CURRENT_DATE - 1` and merges the timestamp into the previous row before cancelling the new insert.
  * *Operational Impact:*
    - Allows dumb client punches.
    - High complexity in trigger logic; edge cases if user legitimately forgot to punch out and begins an unrelated punch on Day 2.
    - Trigger-driven mutation suppression can desynchronize offline client queues expecting a corresponding local row.

* **Option C (Separate Overnight Shift Entity):**
  * *Mechanism:* Introduce an explicit `overnight_shifts` table or `is_overnight` boolean flag.
  * *Operational Impact:*
    - Major schema divergence across existing Phase 1A/1B mobile sync services.
    - Not recommended due to unnecessary complexity.

#### Responsible Stakeholder:
* **BAIF State Operations Manager & HR Policy Lead**

---

### Decision 2: Attendance Regularisation Resubmission Limits & Workflow (DAT-02)

#### Problem Statement:
When an employee's attendance punch is disputed, forgotten, or geofence-rejected, they submit an `attendance_regularisation` request. Previously, a table-level `UNIQUE (employee_id, attendance_date)` constraint caused an irrecoverable deadlock: if a manager rejected the request, the employee could not correct typos, update attachments, or resubmit for that date.

Phase 4 remediation resolved the deadlock by introducing a partial unique index:
```sql
CREATE UNIQUE INDEX uq_regularisation_active_punch
    ON attendance_regularisations (employee_id, attendance_date)
    WHERE approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED');
```
While this technically allows resubmission once the previous attempt enters `REJECTED` or `CANCELLED` status, business rules have not specified whether an employee may resubmit indefinitely or if a cap is required.

#### Options Under Consideration:

* **Option A (Recommended — Uncapped Resubmission with Audit Lineage):**
  * *Mechanism:* Allow employees to correct and resubmit rejected regularisations without an arbitrary numeric cap. Each rejection and resubmission creates a fully audited trail in `system_activity_logs`.
  * *Operational Impact:*
    - Preserves field staff rights to address legitimate administrative or evidence disputes.
    - Managers retain the authority to reject repeated frivolous requests.
    - Low operational friction.

* **Option B (Three-Attempt Cap Before Mandatory HR Escalation):**
  * *Mechanism:* Restrict regularisation submissions to a maximum of 3 attempts per punch date. On the 3rd rejection, the request is permanently locked and can only be regularised directly by `SUPER_ADMIN` or `MIS_MANAGER`.
  * *Operational Impact:*
    - Prevents spam or cyclical disputes between difficult subordinates and managers.
    - Requires additional schema tracking (e.g., `attempt_count INT DEFAULT 1`).

#### Responsible Stakeholder:
* **BAIF Human Resources Committee & Project Director**

---

### Decision 3: Cross-Project and Horizontal Task Assignment Boundaries (SEC-02)

#### Problem Statement:
In Phase 4 remediation, `assigned_tasks` `INSERT` policy was hardened to prevent employees from assigning arbitrary tasks to executive leadership. The policy strictly permits task creation only when:
1. The assigner holds a recognized managerial role (`PROGRAMME_MANAGER`, `STATE_MANAGER`, `DISTRICT_MANAGER`, `BLOCK_MANAGER`).
2. The assignee is a direct subordinate (`reporting_manager_id`), resides in the manager's assigned district (`home_district_id`), or is actively mapped to the manager's assigned project (`employee_project_mappings`).

This raises the question of horizontal collaboration: Can a Programme Manager of Project A assign a collaborative cross-cutting task to a Field Officer assigned exclusively to Project B?

#### Options Under Consideration:

* **Option A (Recommended — Strict Vertical & Geographic Delegation):**
  * *Mechanism:* Maintain the current hardened policy. Managers can only assign tasks down their established supervisory chain, within their geographic district, or within their funded project scope.
  * *Operational Impact:*
    - Enforces strict cost-center and project budget accountability under BAIF donor compliance (e.g. CSR / government grants).
    - Prevents cross-project resource cannibalization.
    - If a task requires multi-project input, the request must be routed through the relevant State Manager or Programme Manager.

* **Option B (Delegated Cross-Project Collaboration for Senior Managers):**
  * *Mechanism:* Permit `PROGRAMME_MANAGER` and `STATE_MANAGER` to assign tasks to any active employee across the state, while retaining strict vertical restrictions for `DISTRICT_MANAGER` and `BLOCK_MANAGER`.
  * *Operational Impact:*
    - Increases flexibility for state-level emergency campaigns.
    - Requires relaxing the RLS check for `STATE_MANAGER` and `PROGRAMME_MANAGER` to allow state-wide assignee selection.

#### Responsible Stakeholder:
* **BAIF Programme Director (Swayamshree Project 2.0)**

---

## 3. Stakeholder Sign-Off Matrix

| Decision ID | Summary | Proposed Recommendation | Approval Status | Sign-off Date |
| :--- | :--- | :--- | :---: | :---: |
| **DEC-01** | Overnight Shift Anchoring | **Option A** (Update Day 1 Session Record) | `PENDING REVIEW` | — |
| **DEC-02** | Regularisation Resubmission Limits | **Option A** (Uncapped with Full Audit Trail) | `PENDING REVIEW` | — |
| **DEC-03** | Task Assignment Delegation | **Option A** (Strict Vertical & Project Scoping) | `PENDING REVIEW` | — |
