# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
## Phase 2: Role-Permission Matrix & Access Control Model

**Document Reference**: `docs/role-permission-matrix.md`  
**Version**: 2.0.0-PROPOSED  
**Author**: Senior HR MIS Business Analyst & Security Architect  
**Organization**: BAIF Livelihoods (Gujarat) / BAIF Development Research Foundation  
**Status**: Ready for Stakeholder Review  
**Date**: October 2026  

---

### Executive Summary

This document establishes the exhaustive, action-level Role-Permission Matrix for the **BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS**. It maps every functional module from the Phase 1 Requirements Traceability Matrix and Annexure–I across all **seven approved account types**:

1. `SUPER_ADMIN` (Super Admin)
2. `PROGRAMME_MANAGER` (Programme Manager)
3. `STATE_MANAGER` (State Manager)
4. `DISTRICT_MANAGER` (District Manager)
5. `BLOCK_MANAGER` (Block Manager)
6. `MIS_MANAGER` (MIS Manager)
7. `EMPLOYEE` (Employee / Field Staff)

#### Action Code Legend & Strict Notation
To prevent ambiguity, every permission is classified using four standardized designations:

- **`Allowed`**: The role has unqualified permission to perform the action across its assigned organizational scope.
- **`Denied`**: The role is strictly forbidden from performing the action. Attempts are blocked by UI guards and rejected with HTTP 403 / PostgreSQL RLS denial (`42501`).
- **`Conditional [Condition]`**: The permission is granted only when specific ownership, reporting hierarchy, project mapping, or workflow state conditions are satisfied.
- **`N/A`**: The action is not structurally applicable to the module (e.g. "Approve" on a self-profile view).

---

### 1. Master Module Role-Permission Matrices

#### Module 1: Employee Master & Profiles (FR-003, FR-004)
| Role | View | Create | Edit | Delete/Archive | Submit | Approve | Reject | Return for Corr. | Export | Manage Users | Config Perms |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`SUPER_ADMIN`** | Allowed [Org-wide] | Allowed | Allowed | Allowed [Soft-archive only] | Allowed | N/A | N/A | N/A | Allowed [Org-wide] | Allowed | Allowed |
| **`PROGRAMME_MANAGER`** | Conditional [Assigned Project] | Denied | Denied | Denied | Denied | N/A | N/A | N/A | Conditional [Assigned Project] | Denied | Denied |
| **`STATE_MANAGER`** | Conditional [Assigned State] | Denied | Denied | Denied | Denied | N/A | N/A | N/A | Conditional [Assigned State] | Denied | Denied |
| **`DISTRICT_MANAGER`** | Conditional [Assigned District] | Denied | Denied | Denied | Denied | N/A | N/A | N/A | Conditional [Assigned District] | Denied | Denied |
| **`BLOCK_MANAGER`** | Conditional [Assigned Block] | Denied | Denied | Denied | Denied | N/A | N/A | N/A | Conditional [Assigned Block] | Denied | Denied |
| **`MIS_MANAGER`** | Allowed [Org-wide, Masked PII] | Denied | Denied | Denied | Denied | N/A | N/A | N/A | Allowed [Masked PII] | Denied | Denied |
| **`EMPLOYEE`** | Conditional [Own profile only] | Denied | Conditional [Contact & Emergency only] | Denied | Denied | N/A | N/A | N/A | Denied | Denied | Denied |

*Conditions & Phase 5 Technical Enforcement*:
- **Zero Hard-Deletes:** `trg_protect_employees_hard_delete` raises SQLSTATE `23504` on any `DELETE` statement. Hard deletes are revoked at the PostgreSQL engine level (`REVOKE DELETE ON employees FROM PUBLIC, authenticated, anon`). Status changes use soft-deactivation (`is_active = FALSE`).
- **Field-Level Security:** Enforced by database trigger `trg_enforce_employee_field_security`. Non-super-admins updating their own record are blocked from mutating official fields (`employee_code`, `primary_role`, `designation`, `department`, `joining_date`, `employment_type`, `reporting_manager_id`, `home_district_id`, `home_block_id`, `is_active`, `official_email`). Only self-service contact fields (`phone_number`, `personal_email`, `emergency_contact_name`, `emergency_contact_phone`, `blood_group`) can be modified.
- **Reporting Hierarchy Integrity:** Trigger `trg_validate_employee_reporting` validates designated managers are active, holds eligible managerial roles (`SUPER_ADMIN`, `PROGRAMME_MANAGER`, `STATE_MANAGER`, `DISTRICT_MANAGER`, `BLOCK_MANAGER`), prohibits self-reporting, and executes 30-level recursive traversal preventing circular reporting loops.
- **Record-Level RLS Visibility:** Enforced by policy `"Scoped view employees policy"` on `employees`:
  - `SUPER_ADMIN`: Org-wide visibility across active and inactive profiles.
  - `MIS_MANAGER`: Org-wide read visibility across active employees with PII redaction (`maskEmployeePII`).
  - `PROGRAMME_MANAGER`: Staff mapped to projects assigned to the manager or direct reports.
  - `STATE_MANAGER`: Staff located in the state or direct reports.
  - `DISTRICT_MANAGER`: Staff assigned to the district or direct reports.
  - `BLOCK_MANAGER`: Staff assigned to the block or direct reports.
  - `EMPLOYEE`: Strictly own profile (`id = get_auth_employee_id()`); peer profiles return zero rows.
- **Audit Lineage:** Updates automatically trigger `system_activity_logs` logging `table_name = 'employees'`, `action = 'UPDATE'`, `record_id`, `old_data`, and `new_data`.

---

#### Module 2: User Provisioning & Account Administration (FR-001, FR-002)
| Role | View | Create | Edit | Delete/Archive | Submit | Approve | Reject | Return for Corr. | Export | Manage Users | Config Perms |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`SUPER_ADMIN`** | Allowed [Org-wide] | Allowed | Allowed | Allowed [Deactivate] | Allowed | Allowed | Allowed | N/A | Allowed | Allowed | Allowed |
| **`PROGRAMME_MANAGER`** | Denied | Denied | Denied | Denied | Denied | Denied | Denied | N/A | Denied | Denied | Denied |
| **`STATE_MANAGER`** | Denied | Denied | Denied | Denied | Denied | Denied | Denied | N/A | Denied | Denied | Denied |
| **`DISTRICT_MANAGER`** | Denied | Denied | Denied | Denied | Denied | Denied | Denied | N/A | Denied | Denied | Denied |
| **`BLOCK_MANAGER`** | Denied | Denied | Denied | Denied | Denied | Denied | Denied | N/A | Denied | Denied | Denied |
| **`MIS_MANAGER`** | Conditional [Audit Log only] | Denied | Denied | Denied | Denied | Denied | Denied | N/A | Denied | Denied | Denied |
| **`EMPLOYEE`** | Denied | Denied | Denied | Denied | Denied | Denied | Denied | N/A | Denied | Denied | Denied |

*Conditions*:
- Only `SUPER_ADMIN` can provision accounts, assign roles, and map reporting managers.
- Self-role assignment or escalation is blocked at the database trigger layer (`trg_protect_employee_roles`).

---

#### Module 3: GPS Attendance & Regularisation (FR-006, BR-07)
| Role | View | Create | Edit | Delete/Archive | Submit | Approve | Reject | Return for Corr. | Export | Manage Users | Config Perms |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`SUPER_ADMIN`** | Allowed [Org-wide] | Denied | Conditional [Audit correction] | Denied | Denied | Conditional [Escalated only] | Conditional [Escalated only] | Denied | Allowed [Org-wide] | Denied | Allowed [Geofence] |
| **`PROGRAMME_MANAGER`** | Conditional [Project Staff] | Denied | Denied | Denied | Denied | Conditional [Direct reports] | Conditional [Direct reports] | Conditional [Direct reports] | Conditional [Project Staff] | Denied | Denied |
| **`STATE_MANAGER`** | Conditional [State Staff] | Denied | Denied | Denied | Denied | Conditional [Direct reports] | Conditional [Direct reports] | Conditional [Direct reports] | Conditional [State Staff] | Denied | Denied |
| **`DISTRICT_MANAGER`** | Conditional [District Staff] | Denied | Denied | Denied | Denied | Conditional [Direct reports & Block staff] | Conditional [Direct reports & Block staff] | Conditional [Direct reports & Block staff] | Conditional [District Staff] | Denied | Denied |
| **`BLOCK_MANAGER`** | Conditional [Block Staff] | Conditional [Own Punch] | Denied | Denied | Conditional [Own Regularisation] | Conditional [Direct Field Reports] | Conditional [Direct Field Reports] | Conditional [Direct Field Reports] | Conditional [Block Staff] | Denied | Denied |
| **`MIS_MANAGER`** | Allowed [Org-wide] | Denied | Denied | Denied | Denied | Denied | Denied | Denied | Allowed [Org-wide] | Denied | Denied |
| **`EMPLOYEE`** | Conditional [Own punches] | Conditional [Own Punch] | Denied | Denied | Conditional [Own Regularisation] | Denied | Denied | Denied | Denied | Denied | Denied |

*Conditions*:
- Morning Check-In and Evening Check-Out can only be created for self (`employee_id = get_auth_employee_id()`).
- Regularisation approval is permitted only for direct reporting managers within the authorized district and project scope. Self-approval is strictly forbidden.
- Attendance punches are immutable once confirmed; corrections require a formal regularisation ticket.

---

#### Module 4: Field Visit Evidence Logging (FR-007, BR-08, BR-09)
| Role | View | Create | Edit | Delete/Archive | Submit | Approve | Reject | Return for Corr. | Export | Manage Users | Config Perms |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`SUPER_ADMIN`** | Allowed [Org-wide] | Denied | Denied | Allowed [Soft-archive] | Denied | N/A | N/A | N/A | Allowed [Org-wide] | Denied | Denied |
| **`PROGRAMME_MANAGER`** | Conditional [Project Scope] | Denied | Denied | Denied | Denied | N/A | N/A | N/A | Conditional [Project Scope] | Denied | Denied |
| **`STATE_MANAGER`** | Conditional [State Scope] | Denied | Denied | Denied | Denied | N/A | N/A | N/A | Conditional [State Scope] | Denied | Denied |
| **`DISTRICT_MANAGER`** | Conditional [District Scope] | Denied | Denied | Denied | Denied | N/A | N/A | N/A | Conditional [District Scope] | Denied | Denied |
| **`BLOCK_MANAGER`** | Conditional [Block Scope] | Conditional [Own Visits] | Conditional [Own Drafts] | Denied | Conditional [Own Visits] | N/A | N/A | N/A | Conditional [Block Scope] | Denied | Denied |
| **`MIS_MANAGER`** | Allowed [Org-wide] | Denied | Denied | Denied | Denied | N/A | N/A | N/A | Allowed [Org-wide] | Denied | Denied |
| **`EMPLOYEE`** | Conditional [Own Visits] | Conditional [Own Visits] | Conditional [Own Drafts] | Denied | Conditional [Own Visits] | N/A | N/A | N/A | Denied | Denied | Denied |

*Conditions*:
- Draft visits may be edited only by the creator prior to final submission.
- Once submitted, visit coordinates, village, date, and photo evidence become immutable.
- Field visits do not require a formal binary approval/rejection state machine; they feed management review and monitoring dashboards.

---

#### Module 5: Daily Activity Reporting / DAR (FR-008, BR-12)
| Role | View | Create | Edit | Delete/Archive | Submit | Approve | Reject | Return for Corr. | Export | Manage Users | Config Perms |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`SUPER_ADMIN`** | Allowed [Org-wide] | Denied | Denied | Denied | Denied | N/A | N/A | N/A | Allowed [Org-wide] | Denied | Allowed [Cut-off] |
| **`PROGRAMME_MANAGER`** | Conditional [Project Scope] | Denied | Denied | Denied | Denied | N/A | N/A | N/A | Conditional [Project Scope] | Denied | Denied |
| **`STATE_MANAGER`** | Conditional [State Scope] | Denied | Denied | Denied | Denied | N/A | N/A | N/A | Conditional [State Scope] | Denied | Denied |
| **`DISTRICT_MANAGER`** | Conditional [District Scope] | Denied | Denied | Denied | Denied | N/A | N/A | N/A | Conditional [District Scope] | Denied | Denied |
| **`BLOCK_MANAGER`** | Conditional [Block Scope] | Conditional [Own DAR] | Conditional [Own Drafts] | Denied | Conditional [Own DAR] | N/A | N/A | N/A | Conditional [Block Scope] | Denied | Denied |
| **`MIS_MANAGER`** | Allowed [Org-wide] | Denied | Denied | Denied | Denied | N/A | N/A | N/A | Allowed [Org-wide] | Denied | Denied |
| **`EMPLOYEE`** | Conditional [Own DAR] | Conditional [Own DAR] | Conditional [Own Drafts] | Denied | Conditional [Own DAR] | N/A | N/A | N/A | Denied | Denied | Denied |

*Conditions*:
- DAR submissions must be submitted on the date of activity. Submissions after the 8:00 PM cut-off are flagged as `LATE`.
- Editing is allowed only while in `DRAFT` status. Submitted DAR records are locked against deletion.

---

#### Module 6: Tour Plans & Tour Reports (FR-009, FR-010, AC-05)
| Role | View | Create | Edit | Delete/Archive | Submit | Approve | Reject | Return for Corr. | Export | Manage Users | Config Perms |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`SUPER_ADMIN`** | Allowed [Org-wide] | Denied | Denied | Allowed [Cancel Plan] | Denied | Conditional [Escalated only] | Conditional [Escalated only] | Denied | Allowed [Org-wide] | Denied | Allowed [DA/TA Caps] |
| **`PROGRAMME_MANAGER`** | Conditional [Project Scope] | Conditional [Own Tours] | Conditional [Own Drafts] | Denied | Conditional [Own Tours] | Conditional [Subordinate Managers] | Conditional [Subordinate Managers] | Conditional [Subordinate Managers] | Conditional [Project Scope] | Denied | Denied |
| **`STATE_MANAGER`** | Conditional [State Scope] | Conditional [Own Tours] | Conditional [Own Drafts] | Denied | Conditional [Own Tours] | Conditional [District Managers] | Conditional [District Managers] | Conditional [District Managers] | Conditional [State Scope] | Denied | Denied |
| **`DISTRICT_MANAGER`** | Conditional [District Scope] | Conditional [Own Tours] | Conditional [Own Drafts] | Denied | Conditional [Own Tours] | Conditional [Block Managers & Staff] | Conditional [Block Managers & Staff] | Conditional [Block Managers & Staff] | Conditional [District Scope] | Denied | Denied |
| **`BLOCK_MANAGER`** | Conditional [Block Scope] | Conditional [Own Tours] | Conditional [Own Drafts] | Denied | Conditional [Own Tours] | Conditional [Direct Field Staff] | Conditional [Direct Field Staff] | Conditional [Direct Field Staff] | Conditional [Block Scope] | Denied | Denied |
| **`MIS_MANAGER`** | Allowed [Org-wide] | Denied | Denied | Denied | Denied | Denied | Denied | Denied | Allowed [Org-wide] | Denied | Denied |
| **`EMPLOYEE`** | Conditional [Own Tours] | Conditional [Own Tours] | Conditional [Own Drafts] | Denied | Conditional [Own Tours] | Denied | Denied | Denied | Denied | Denied | Denied |

*Conditions*:
- An employee can submit a Tour Report only against a Tour Plan that has achieved `APPROVED` status.
- Rejection or return for correction requires mandatory explanatory remarks.
- Approvers cannot approve their own tour plans or expense claims (Separation of Duties).

---

#### Module 7: Leave Applications & Ledger (FR-011, FR-012, BR-06, AC-06)
| Role | View | Create | Edit | Delete/Archive | Submit | Approve | Reject | Return for Corr. | Export | Manage Users | Config Perms |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`SUPER_ADMIN`** | Allowed [Org-wide] | Denied | Conditional [Ledger adjust] | Denied | Denied | Conditional [Admin override] | Conditional [Admin override] | Denied | Allowed [Org-wide] | Denied | Allowed [Quotas] |
| **`PROGRAMME_MANAGER`** | Conditional [Project Scope] | Conditional [Own Leave] | Conditional [Own Drafts] | Denied | Conditional [Own Leave] | Conditional [Direct Subordinates] | Conditional [Direct Subordinates] | Conditional [Direct Subordinates] | Conditional [Project Scope] | Denied | Denied |
| **`STATE_MANAGER`** | Conditional [State Scope] | Conditional [Own Leave] | Conditional [Own Drafts] | Denied | Conditional [Own Leave] | Conditional [Direct Subordinates] | Conditional [Direct Subordinates] | Conditional [Direct Subordinates] | Conditional [State Scope] | Denied | Denied |
| **`DISTRICT_MANAGER`** | Conditional [District Scope] | Conditional [Own Leave] | Conditional [Own Drafts] | Denied | Conditional [Own Leave] | Conditional [Direct Subordinates] | Conditional [Direct Subordinates] | Conditional [Direct Subordinates] | Conditional [District Scope] | Denied | Denied |
| **`BLOCK_MANAGER`** | Conditional [Block Scope] | Conditional [Own Leave] | Conditional [Own Drafts] | Denied | Conditional [Own Leave] | Conditional [Direct Subordinates] | Conditional [Direct Subordinates] | Conditional [Direct Subordinates] | Conditional [Block Scope] | Denied | Denied |
| **`MIS_MANAGER`** | Allowed [Org-wide] | Denied | Denied | Denied | Denied | Denied | Denied | Denied | Allowed [Org-wide] | Denied | Denied |
| **`EMPLOYEE`** | Conditional [Own Leave] | Conditional [Own Leave] | Conditional [Own Drafts] | Denied | Conditional [Own Leave] | Denied | Denied | Denied | Denied | Denied | Denied |

*Conditions*:
- Leave application requires active balance in `leave_ledger`. Negative balances are strictly blocked by database constraint unless authorized.
- Approval atomically debits the ledger via `process_leave_approval()` stored procedure.
- Cancellation of an approved leave requires manager approval, which triggers an atomic ledger credit.

---

#### Module 8: Training Management (FR-013)
| Role | View | Create | Edit | Delete/Archive | Submit | Approve | Reject | Return for Corr. | Export | Manage Users | Config Perms |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`SUPER_ADMIN`** | Allowed [Org-wide] | Allowed [Training Master] | Allowed | Allowed | Allowed | N/A | N/A | N/A | Allowed [Org-wide] | Denied | Allowed |
| **`PROGRAMME_MANAGER`** | Conditional [Project Scope] | Allowed [Project Training] | Conditional [Project Training] | Denied | Allowed | Conditional [Nomination] | Conditional [Nomination] | Denied | Conditional [Project Scope] | Denied | Denied |
| **`STATE_MANAGER`** | Conditional [State Scope] | Allowed [State Training] | Conditional [State Training] | Denied | Allowed | Conditional [Nomination] | Conditional [Nomination] | Denied | Conditional [State Scope] | Denied | Denied |
| **`DISTRICT_MANAGER`** | Conditional [District Scope] | Denied | Denied | Denied | Conditional [Nominate staff] | Conditional [District Nom.] | Conditional [District Nom.] | Denied | Conditional [District Scope] | Denied | Denied |
| **`BLOCK_MANAGER`** | Conditional [Block Scope] | Denied | Denied | Denied | Conditional [Nominate staff] | Denied | Denied | Denied | Conditional [Block Scope] | Denied | Denied |
| **`MIS_MANAGER`** | Allowed [Org-wide] | Denied | Denied | Denied | Denied | Denied | Denied | Denied | Allowed [Org-wide] | Denied | Denied |
| **`EMPLOYEE`** | Conditional [Own training record] | Denied | Denied | Denied | Conditional [Certificate upload] | Denied | Denied | Denied | Denied | Denied | Denied |

---

#### Module 9: KRA & Performance Review (FR-014, FR-019)
| Role | View | Create | Edit | Delete/Archive | Submit | Approve | Reject | Return for Corr. | Export | Manage Users | Config Perms |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`SUPER_ADMIN`** | Allowed [Org-wide] | Allowed [Templates] | Allowed | Denied | Allowed | N/A | N/A | N/A | Allowed [Org-wide] | Denied | Allowed |
| **`PROGRAMME_MANAGER`** | Conditional [Project Scope] | Conditional [Subordinates] | Conditional [Draft Review] | Denied | Conditional [Final Scores] | Conditional [Project Staff] | Denied | Conditional [Project Staff] | Conditional [Project Scope] | Denied | Denied |
| **`STATE_MANAGER`** | Conditional [State Scope] | Conditional [Subordinates] | Conditional [Draft Review] | Denied | Conditional [Final Scores] | Conditional [State Staff] | Denied | Conditional [State Staff] | Conditional [State Scope] | Denied | Denied |
| **`DISTRICT_MANAGER`** | Conditional [District Scope] | Conditional [Subordinates] | Conditional [Draft Review] | Denied | Conditional [Final Scores] | Conditional [District Staff] | Denied | Conditional [District Staff] | Conditional [District Scope] | Denied | Denied |
| **`BLOCK_MANAGER`** | Conditional [Block Scope] | Conditional [Subordinates] | Conditional [Draft Review] | Denied | Conditional [Final Scores] | Conditional [Block Staff] | Denied | Conditional [Block Staff] | Conditional [Block Scope] | Denied | Denied |
| **`MIS_MANAGER`** | Allowed [Org-wide, Anonymous Scores] | Denied | Denied | Denied | Denied | Denied | Denied | Denied | Allowed [Aggregated] | Denied | Denied |
| **`EMPLOYEE`** | Conditional [Own KRAs & Review] | Denied | Conditional [Self-assessment draft] | Denied | Conditional [Own Self-assessment] | Denied | Denied | Denied | Denied | Denied | Denied |

*Conditions*:
- Review scores become permanently locked once submitted by the reviewing manager.
- Self-assessment must be submitted by the employee before the manager evaluation window unlocks.

---

#### Module 10: Work Planning & Task Tracking (FR-015)
| Role | View | Create | Edit | Delete/Archive | Submit | Approve | Reject | Return for Corr. | Export | Manage Users | Config Perms |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`SUPER_ADMIN`** | Allowed [Org-wide] | Denied | Denied | Denied | Denied | N/A | N/A | N/A | Allowed [Org-wide] | Denied | Denied |
| **`PROGRAMME_MANAGER`** | Conditional [Project Scope] | Conditional [Assign to DMs] | Conditional [Own tasks] | Denied | Conditional [Plan] | Conditional [Direct reports] | Conditional [Direct reports] | Conditional [Direct reports] | Conditional [Project Scope] | Denied | Denied |
| **`STATE_MANAGER`** | Conditional [State Scope] | Conditional [Assign to DMs] | Conditional [Own tasks] | Denied | Conditional [Plan] | Conditional [Direct reports] | Conditional [Direct reports] | Conditional [Direct reports] | Conditional [State Scope] | Denied | Denied |
| **`DISTRICT_MANAGER`** | Conditional [District Scope] | Conditional [Assign to BMs/Staff] | Conditional [Own tasks] | Denied | Conditional [Plan] | Conditional [Direct reports] | Conditional [Direct reports] | Conditional [Direct reports] | Conditional [District Scope] | Denied | Denied |
| **`BLOCK_MANAGER`** | Conditional [Block Scope] | Conditional [Assign to Staff] | Conditional [Own tasks] | Denied | Conditional [Plan] | Conditional [Field staff] | Conditional [Field staff] | Conditional [Field staff] | Conditional [Block Scope] | Denied | Denied |
| **`MIS_MANAGER`** | Allowed [Org-wide] | Denied | Denied | Denied | Denied | Denied | Denied | Denied | Allowed [Org-wide] | Denied | Denied |
| **`EMPLOYEE`** | Conditional [Own tasks/plans] | Denied | Conditional [Own task status] | Denied | Conditional [Weekly/Monthly Plan] | Denied | Denied | Denied | Denied | Denied | Denied |

*Conditions & Phase 7 Technical Enforcement*:
- **Work Plan Lifecycle:** Employees create weekly/monthly work plans with line-item activities in `DRAFT` status and submit for approval. Managers review (`APPROVED`, `RETURNED_FOR_CORRECTION`, `REJECTED`) within permitted project/district scope.
- **Anti-Self-Approval:** Managers cannot approve their own work plans (`employee_id != get_auth_employee_id()`) or their own task completions (`status = 'COMPLETED'` blocked for self-update).
- **Duplicate Prevention:** Enforced by partial unique index `uq_work_plan_active_period` on `(employee_id, plan_type, start_date) WHERE approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED')`.
- **Task Assignment & Scoping:** Managers assign tasks with deadlines and completion criteria. Assignees record monotonic progress updates in `task_progress_updates` (0–100%) without overwriting historical logs.
- **Task Independence:** Linking a daily activity to a task never automatically completes the task; completion follows independent supervisor review.
- **Audit Logging:** Database triggers record all insert/update operations on `work_plans`, `assigned_tasks`, `task_progress_updates`, and `daily_activities` to `system_activity_logs`.

#### Module 11: HR Document Repository (FR-020, NFR-13, AC-09)
| Role | View | Create | Edit | Delete/Archive | Submit | Approve | Reject | Return for Corr. | Export | Manage Users | Config Perms |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`SUPER_ADMIN`** | Allowed [All Tiers] | Allowed [Upload Docs] | Allowed [Re-upload] | Allowed [Soft-archive] | Allowed | N/A | N/A | N/A | Allowed [Bulk zip] | Denied | Allowed [Storage RLS] |
| **`PROGRAMME_MANAGER`** | Conditional [Tier 1 & 2 in Scope] | Denied | Denied | Denied | Denied | N/A | N/A | N/A | Denied | Denied | Denied |
| **`STATE_MANAGER`** | Conditional [Tier 1 & 2 in Scope] | Denied | Denied | Denied | Denied | N/A | N/A | N/A | Denied | Denied | Denied |
| **`DISTRICT_MANAGER`** | Conditional [Tier 1 & 2 in Scope] | Denied | Denied | Denied | Denied | N/A | N/A | N/A | Denied | Denied | Denied |
| **`BLOCK_MANAGER`** | Conditional [Tier 1 & 2 in Scope] | Denied | Denied | Denied | Denied | N/A | N/A | N/A | Denied | Denied | Denied |
| **`MIS_MANAGER`** | Conditional [Tier 1 only] | Denied | Denied | Denied | Denied | N/A | N/A | N/A | Denied | Denied | Denied |
| **`EMPLOYEE`** | Conditional [Tier 1 & Own Tier 3] | Conditional [Upload KYC] | Denied | Denied | Conditional [Onboarding Docs] | N/A | N/A | N/A | Denied | Denied | Denied |

*Conditions*:
- Viewing an HR document in the UI generates an expiring signed URL (TTL: 60s). It does NOT grant permission to export or mass-download.
- Managers cannot view confidential Tier 3 documents (medical records, PAN, Aadhaar) of other employees.

---

#### Module 12: Onboarding & Exit Management (FR-021, FR-022)
| Role | View | Create | Edit | Delete/Archive | Submit | Approve | Reject | Return for Corr. | Export | Manage Users | Config Perms |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`SUPER_ADMIN`** | Allowed [Org-wide] | Allowed [Initiate] | Allowed | Denied | Allowed | Allowed [Final Activation/Exit] | Allowed | Denied | Allowed [Org-wide] | Allowed | Allowed |
| **`PROGRAMME_MANAGER`** | Conditional [Project Staff] | Denied | Denied | Denied | Denied | Conditional [Dept Clearance] | Conditional | Conditional | Conditional [Project Staff] | Denied | Denied |
| **`STATE_MANAGER`** | Conditional [State Staff] | Denied | Denied | Denied | Denied | Conditional [Dept Clearance] | Conditional | Conditional | Conditional [State Staff] | Denied | Denied |
| **`DISTRICT_MANAGER`** | Conditional [District Staff] | Denied | Denied | Denied | Denied | Conditional [Asset Clearance] | Conditional | Conditional | Conditional [District Staff] | Denied | Denied |
| **`BLOCK_MANAGER`** | Conditional [Block Staff] | Denied | Denied | Denied | Denied | Conditional [Handover signoff] | Conditional | Conditional | Conditional [Block Staff] | Denied | Denied |
| **`MIS_MANAGER`** | Allowed [Org-wide, Status only] | Denied | Denied | Denied | Denied | Denied | Denied | Denied | Allowed [Status reports] | Denied | Denied |
| **`EMPLOYEE`** | Conditional [Own Onboarding/Exit] | Denied | Conditional [Draft KYC] | Denied | Conditional [Resignation/Checklist] | Denied | Denied | Denied | Denied | Denied | Denied |

---

#### Module 13: Reports, Exports & Audit Trail (FR-024, FR-025, FR-026, AC-07, AC-10)
| Role | View Reports | Filter Scope | Export XLSX | Export PDF | Inspect Audit Trail | Clear Logs | Export Audit Logs |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **`SUPER_ADMIN`** | Allowed [Org-wide] | All Projects / All Districts | Allowed | Allowed | Allowed [Org-wide] | Denied [Immutable] | Allowed |
| **`PROGRAMME_MANAGER`** | Conditional [Assigned Project] | Assigned Project / All Districts | Allowed | Allowed | Denied | Denied | Denied |
| **`STATE_MANAGER`** | Conditional [Assigned State] | All Projects in State | Allowed | Allowed | Denied | Denied | Denied |
| **`DISTRICT_MANAGER`** | Conditional [Assigned District] | Assigned District / Blocks | Allowed | Allowed | Denied | Denied | Denied |
| **`BLOCK_MANAGER`** | Conditional [Assigned Block] | Assigned Block / Clusters | Allowed | Allowed | Denied | Denied | Denied |
| **`MIS_MANAGER`** | Allowed [Org-wide] | All Projects / All Districts | Allowed | Allowed | Allowed [Read-only inspection] | Denied [Immutable] | Allowed |
| **`EMPLOYEE`** | Conditional [Own Activity/Attendance] | Self Only | Denied | Denied | Denied | Denied | Denied |

---

### 2. Concrete Authorization Scenarios: Allowed vs. Denied

To provide unambiguous testable scenarios, concrete positive and negative authorization cases are specified below:

#### Scenario A: District Manager Access Boundary
- **Context**: Ramesh is `DISTRICT_MANAGER` for Dahod district. Priya is a Field Officer in Dahod district. Suresh is a Field Officer in Panchmahal district.
- **Allowed**:
  - Ramesh queries attendance records: Query automatically returns Priya's punches (same district).
  - Ramesh approves Priya's leave request: Permitted because Priya's `reporting_manager_id` matches Ramesh.
- **Denied**:
  - Ramesh attempts to query Suresh's field visits by passing Suresh's employee ID to the API: **PostgreSQL RLS rejects with empty set or 403 Forbidden**.
  - Ramesh attempts to approve Suresh's tour plan: **PostgreSQL RLS update policy rejects with 42501**.

#### Scenario B: Separation of Duties in Tour Approvals
- **Context**: Vikram is `BLOCK_MANAGER` for Limkheda block. Vikram reports to Ramesh (`DISTRICT_MANAGER`).
- **Allowed**:
  - Vikram submits a Tour Plan for his upcoming field monitoring visit: Status becomes `SUBMITTED`.
  - Ramesh logs in, reviews Vikram's tour plan, and marks it `APPROVED`.
- **Denied**:
  - Vikram attempts to approve his own Tour Plan: **Denied**. RLS policy `Tour plan update policy` checks `employee_id != get_auth_employee_id()`. The request fails with 403 Forbidden.

#### Scenario C: MIS Manager Read-Only Invariant
- **Context**: Ananya is `MIS_MANAGER`. She needs to audit attendance compliance for the Swayamshree Project.
- **Allowed**:
  - Ananya accesses Module 17 (HR Compliance) and views non-compliant staff across all districts.
  - Ananya exports the Monthly Attendance Summary report to Excel (XLSX).
- **Denied**:
  - Ananya attempts to regularize an employee's absent punch: **Denied**. The button is hidden in UI, and a direct API PATCH call is rejected by RLS.
  - Ananya attempts to create a new user account: **Denied**. Only `SUPER_ADMIN` has provisioning rights.

#### Scenario D: Employee Document Privacy
- **Context**: Priya is an Employee. Vikram is her Block Manager. Ramesh is her District Manager.
- **Allowed**:
  - Priya views her own appointment letter via signed URL generated from Supabase Storage.
  - Super Admin views Priya's appointment letter during annual HR compliance audit.
- **Denied**:
  - Vikram or Ramesh attempts to download Priya's Aadhaar or appointment letter: **Denied**. Supabase Storage RLS policy restricts `employee-docs` bucket to the document owner (`owner_id = get_auth_employee_id()`) and `is_super_admin()`.

---

### 3. Implementation Verification & Cross-References

This role-permission matrix is integrated with:
1. **[docs/functional-specification.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/functional-specification.md)**: Full module functional requirements.
2. **[docs/organisation-and-data-scope.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/organisation-and-data-scope.md)**: Geographic and project scoping rules.
3. **[docs/approval-rules.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/approval-rules.md)**: Formal state machines and approval hierarchies.
