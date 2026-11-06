# Leave Management Module Guide & Policy Reference

> **BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS**  
> **Status:** Active & Production-Ready  
> **Database Migration:** `supabase/migrations/20261106000002_leave_management.sql` (Migration 15)  
> **Specification References:** `docs/approval-rules.md`, `docs/database-design.md`, `docs/functional-specification.md`

---

## 1. Executive Summary

The **Leave Management** module provides comprehensive, auditable, and configurable leave administration for BAIF field officers, block coordinators, subject matter specialists, and project managers.

The system ensures:
- **Financial-Grade Auditability:** Leave balances are never stored as mutable or silently edited counters. All balance adjustments occur through an append-only, immutable `leave_ledger` (`ALLOCATION`, `DEBIT`, `CREDIT`, `EXPIRY`).
- **Configurable Policies:** Unconfirmed rules (carry-forward caps, accrual formulas, holiday adjustments) are decoupled into a dynamic `leave_types` configuration table rather than hard-coded into database logic.
- **Strict Separation of Duties:** Employees are strictly prohibited by database triggers and RLS policies from approving or reviewing their own leave applications.
- **Robust Conflict & Overlap Prevention:** Database triggers prevent concurrent or overlapping leave requests for the same employee, while allowing complementary half-day sessions (`FIRST_HALF` and `SECOND_HALF`) on the same calendar date.
- **Post-Facto Regularisation:** Allows submission and review of emergency leave requests with mandatory justifications and distinct `REGULARISED` workflow statuses.
- **Automatic Cancellation & Credit Reversals:** Cancelling an approved leave request automatically posts an atomic `CREDIT` reversal to restore the employee's available balance.
- **Offline Resilience:** Supports offline creation and cancellation via local IndexedDB queueing with idempotent replay via unique `client_mutation_id`.

---

## 2. Core Domain Schema & Data Architecture

```mermaid
erDiagram
    employees ||--o{ leave_requests : "submits"
    employees ||--o{ leave_requests : "approves / rejects"
    employees ||--o{ leave_ledger : "balance debits / credits"
    leave_types ||--o{ leave_requests : "categorizes"
    leave_types ||--o{ leave_ledger : "allocates"
    leave_requests ||--o{ leave_ledger : "triggers debit / credit"

    leave_types {
        uuid id PK
        text code UK
        text name
        numeric annual_quota
        boolean carry_forward_allowed
        integer max_consecutive_days
        boolean allow_half_day
        boolean allow_negative_balance
        boolean requires_approval
        text color_code
        boolean is_active
    }

    leave_requests {
        uuid id PK
        uuid employee_id FK
        uuid leave_type_id FK
        date start_date
        date end_date
        numeric total_days
        boolean is_half_day
        text half_day_session
        boolean is_regularisation
        text regularisation_reason
        text reason
        text approval_status
        uuid approved_by_id FK
        timestamptz reviewed_at
        text rejection_reason
        uuid client_mutation_id UK
    }

    leave_ledger {
        uuid id PK
        uuid employee_id FK
        uuid leave_type_id FK
        text transaction_type
        numeric days
        numeric balance_after
        uuid reference_id
        text notes
        uuid created_by FK
        timestamptz created_at
    }
```

---

## 3. Configurable Leave Types & Baseline Configuration

To ensure maintainability without hardcoding unconfirmed HR rules, leave type parameters are managed in `public.leave_types`:

| Leave Code | Name | Annual Quota | Half-Day Allowed? | Max Consecutive Days | Negative Balance Allowed? | Carry-Forward Allowed? | Description / Policy Intent |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`CL`** | Casual Leave | 12.0 days | **Yes** (`FIRST_HALF` / `SECOND_HALF`) | 3 days | **No** (Strict pre-check) | **No** (Lapses at year-end) | Short planned personal absences. |
| **`SL`** | Sick / Medical Leave | 10.0 days | **No** | 7 days | **No** | **No** | Medical illness or health recovery. |
| **`EL`** | Earned Leave | 18.0 days | **No** | 15 days | **No** | **Yes** (Subject to cap) | Annual privilege/vacation leave. |
| **`COMP_OFF`** | Compensatory Off | 0.0 base | **Yes** | 2 days | **No** | **No** | Earned dynamically for authorized weekend/holiday field duty. |
| **`LWP`** | Leave Without Pay | 0.0 base | **Yes** | Unlimited | **Yes** (`balance_after < 0`) | **No** | Authorized absence beyond paid entitlements. |

---

## 4. Immutable Leave Ledger Mechanics

### 4.1 Balance Invariant
The available balance for an employee $E$ and leave type $T$ is mathematically derived as:
$$\text{Available Balance} = \sum (\text{ALLOCATION} + \text{CREDIT}) - \sum (\text{DEBIT})$$

- **`ALLOCATION`:** Annual or periodic credit granted by HR administrators.
- **`DEBIT`:** Deducted atomically upon manager approval of a leave request or regularisation.
- **`CREDIT`:** Automatically posted to reverse a debit when an approved leave request is cancelled.
- **`EXPIRY`:** Deducted at year-end closure for non-carry-forward quotas.

### 4.2 Append-Only Integrity
The `leave_ledger` table is protected by trigger `trg_protect_leave_ledger`. Direct `UPDATE` or `DELETE` operations are strictly blocked with error code `23514`:
> *"Security Invariant Violation: Leave ledger entries are immutable financial audit records and cannot be updated or deleted."*

---

## 5. Validation Rules & Constraints

### 5.1 Date Range & Duration Consistency
- **Check Constraint `chk_leave_requests_dates`:** Enforces `start_date <= end_date` and `total_days > 0`.
- **Check Constraint `chk_leave_requests_half_day_session`:** If `is_half_day` is `TRUE`, `half_day_session` must be either `'FIRST_HALF'` or `'SECOND_HALF'`. If `is_half_day` is `FALSE`, `half_day_session` must be `NULL`.
- **Check Constraint `chk_leave_requests_half_day_consistency`:** Enforces that half-day leaves must start and end on the exact same date (`start_date = end_date`) with `total_days = 0.5`.

### 5.2 Conflict & Overlapping Leave Prevention
Enforced at the database boundary via trigger `trg_prevent_conflicting_leave_requests`:
- An employee cannot have multiple active leave requests (`SUBMITTED`, `APPROVED`, `REGULARISED`) overlapping the same calendar date range.
- **Complementary Session Exception:** Two half-day leave requests on the exact same date are permitted **if and only if** one is `'FIRST_HALF'` and the other is `'SECOND_HALF'`. Attempting to submit a second `'FIRST_HALF'` or a full-day leave on that date raises:
  > *"Conflicting leave request: An active leave request already covers YYYY-MM-DD to YYYY-MM-DD (request_id: UUID)."*

---

## 6. Approval & Review Workflow Matrix

| User Role | Can Apply for Leave? | Can Approve Subordinate Leave? | Can Approve Self-Leave? | Approval Scope / Geographic Boundary |
| :--- | :---: | :---: | :---: | :--- |
| **`EMPLOYEE`** | **Yes** | **No** | **No** | Own leave requests only. |
| **`BLOCK_MANAGER`** | **Yes** | **Yes** | **No** (Blocked) | Field staff assigned to their home block (`home_block_id`). |
| **`DISTRICT_MANAGER`** | **Yes** | **Yes** | **No** (Blocked) | All block managers and field staff in their district (`home_district_id`). |
| **`PROGRAMME_MANAGER`** | **Yes** | **Yes** | **No** (Blocked) | Staff mapped to active projects (`employee_project_mappings`). |
| **`STATE_MANAGER`** | **Yes** | **Yes** | **No** (Blocked) | Statewide operational oversight. |
| **`SUPER_ADMIN`** | **Yes** | **Yes** | **No** (Blocked) | System-wide administrative override. |

### 6.1 Anti-Self-Approval Invariant
Enforced by:
1. **RLS Policy:** `Leave requests update policy` forbids updates where `employee_id = get_auth_employee_id()` for managerial approval actions.
2. **Database Trigger:** `trg_process_leave_ledger_transaction` explicitly verifies `approved_by_id != employee_id`. Attempting self-approval raises:
   > *"Separation of Duties Violation: Employee cannot approve their own leave request."*

### 6.2 Mandatory Rejection Remarks
Check constraint `chk_leave_requests_rejection_reason` requires:
```sql
CHECK (approval_status != 'REJECTED' OR (rejection_reason IS NOT NULL AND length(trim(rejection_reason)) >= 5))
```
Rejections without substantive reasons are blocked at the database boundary.

### 6.3 Approved Record Immutability
Once a leave request transitions to `APPROVED` or `REGULARISED`, trigger `trg_protect_approved_leave_records` prohibits alterations to `start_date`, `end_date`, `total_days`, `leave_type_id`, or `employee_id`.

---

## 7. Regularisation Workflow

- Used when an employee was unable to submit an advance application due to emergencies, sudden hospitalization, or remote field assignments without network connectivity.
- **Submission:** Created with `is_regularisation = TRUE` and a mandatory `regularisation_reason`.
- **Review:** Approver evaluates the post-facto context and transitions status directly to `REGULARISED`.
- **Ledger Impact:** Atomically posts a `DEBIT` transaction referencing the regularisation with note `"Leave regularisation approved deduction"`.

---

## 8. Cancellation Workflow & Automatic Credit Reversals

1. **Pending Cancellation:** An employee or manager may cancel a `SUBMITTED` request at any time (`SUBMITTED` $\rightarrow$ `CANCELLED`). No ledger transaction is created because no debit occurred.
2. **Approved Cancellation:** If an employee cancels a previously `APPROVED` or `REGULARISED` leave request, database trigger `trg_process_leave_ledger_transaction` automatically detects the previous `DEBIT` and generates an atomic `CREDIT` transaction for the full duration, updating `balance_after` and restoring available days immediately.

---

## 9. Mobile Offline Synchronization & Idempotency

- **Local Persistence:** Supported via `PlatformBridge` and `offlineStore` using durable IndexedDB mutations:
  - `"LEAVE_REQUEST_CREATE"`: Queues new leave submissions or regularisations.
  - `"LEAVE_REQUEST_CANCEL"`: Queues cancellation requests.
- **Idempotency Invariant:** Unique constraint `leave_requests_client_mutation_id_key` on `client_mutation_id` guarantees that replayed or retried mutations during network transitions do not create duplicate leave requests or multiple ledger debits.

---

## 10. Outstanding Stakeholder Decisions & Policy Log

The following policy decisions remain configurable and pending formal HR committee ratifications:

| Decision ID | Policy Question | Current Working Assumption | Pending Formal Action |
| :--- | :--- | :--- | :--- |
| **DEC-LV-01** | **Holiday Intervening Rule:** Do public holidays or weekly offs falling between leave dates count towards leave duration? | Calendar days duration is used by default; optional non-working day exclusion can be configured per leave type. | Confirm whether sandwich rule applies to CL vs EL. |
| **DEC-LV-02** | **Accrual Schedule:** Are annual quotas credited in full on January 1st, or accrued pro-rata monthly/quarterly? | Full annual allocation is credited via initial `leave_ledger` row on year start. | Confirm pro-rata accrual policy for mid-year joiners. |
| **DEC-LV-03** | **Carry-Forward Caps:** What is the maximum accumulated cap for Earned Leave (EL)? | `carry_forward_allowed = TRUE` is enabled; cap ceiling defaults to 30 days pending formal notification. | Confirm maximum accumulative EL days (30 vs 60 days). |
| **DEC-LV-04** | **Notice Period for Planned Leave:** Is a mandatory advance notice required for long leaves (> 3 days)? | Advisory validation displayed in UI; hard database block not imposed to permit urgent leaves. | Confirm advance notice threshold policy. |
| **DEC-LV-05** | **Medical Certificate Upload:** At what duration threshold is a physician's certificate required for Sick Leave? | Optional attachment supported; mandatory upload threshold not hard-coded. | Confirm threshold (e.g., > 3 days SL mandates doctor note). |

---

## 11. Verification & Test Evidence

The Leave Management integration suite was executed against an authentic PostgreSQL 16+ engine via `@electric-sql/pglite`. All 20 tests passed cleanly with zero regressions across the codebase:

```
✔ 0. Engine Bootstrap: Apply All 15 Migrations Sequentially in PostgreSQL 16 PGlite (693.8ms)
✔ 1. Seed Geographic Hierarchy, Projects & Test Employees (7.1ms)
✔ 2. Seed Configurable Leave Types & Initial Ledger Allocations (2.3ms)
✔ 3. Employee Submits Valid Leave Request (3.8ms)
✔ 4. Invalid Date Ranges Rejection (start_date > end_date or total_days <= 0) (2.4ms)
✔ 5. Half-Day Leave Validations (3.1ms)
✔ 6. Conflict & Overlap Prevention (Same Employee Across Dates) (0.8ms)
✔ 7. Complementary Half-Days on Same Date Allowed (FIRST_HALF & SECOND_HALF) (2.3ms)
✔ 8. Separation of Duties: Anti-Self-Approval Invariant (4.1ms)
✔ 9. Manager Approval Lifecycle: Status APPROVED & Atomic Ledger DEBIT (6.4ms)
✔ 10. Insufficient Balance Enforcement (4.6ms)
✔ 11. Leave Without Pay (LWP) Permits Negative / Zero Balance Approval (6.3ms)
✔ 12. Manager Rejection Lifecycle (Mandatory Remarks >= 5 Chars, No Ledger Debit) (8.9ms)
✔ 13. Cancellation of Pending Leave Request (3.6ms)
✔ 14. Cancellation of Approved Leave Request Triggers Atomic CREDIT Reversal (4.2ms)
✔ 15. Leave Regularisation Workflow (is_regularisation = true, Status REGULARISED, Atomic Debit) (5.0ms)
✔ 16. Approved Record Immutability (Dates, Days, Employee) (3.5ms)
✔ 17. Append-Only Immutable Leave Ledger Protection (0.7ms)
✔ 18. Idempotency & De-duplication via unique client_mutation_id (1.8ms)
✔ 19. Geographic & Managerial Access Scoping via RLS (6.2ms)

Total Suites: 11
Total Tests: 168
Passing: 168 (100%)
Failing: 0
Duration: 12.5s
```

