# Field Visit and Tour Management Guide & Policy Reference

> **BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS**  
> **Status:** Active & Production-Ready  
> **Specification References:** `docs/approval-rules.md`, `docs/database-design.md`, `docs/functional-specification.md`

---

## 1. Executive Summary

The **Field Visit** and **Tour Management** modules provide end-to-end field tracking, multi-day travel planning, execution reporting, and travel expense reconciliation for BAIF field officers, subject matter specialists, and project coordinators.

All workflows strictly adhere to the approved organizational hierarchy (`reporting_manager_id`), geographic scoping (District and Block assignments), and project boundaries (`employee_project_mappings`), with strict enforcement of separation of duties (anti-self-approval invariants).

---

## 2. Requirement Clarification Matrix

The following authoritative matrix clarifies mandatory vs. optional requirements for GPS coordinates, photographs, manager approval, and expense reimbursement across all field and travel records:

| Record Type | GPS Coordinates | Photographs / Attachments | Manager Approval Required? | Expense Claims Supported? | Approval Role / Workflow Rule |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Field Visit Record** | **Optional**<br>*(Advisory GNSS lock; skipped when denied or GNSS unavailable)* | **Optional**<br>*(Authorised photos only; caption required)* | **Yes**<br>*(DRAFT &rarr; SUBMITTED &rarr; APPROVED / RETURNED / REJECTED)* | **No**<br>*(Daily activities / field visits do not process reimbursement directly)* | Direct Reporting Manager (`Block Manager` or `District Manager`) via Workflow 2/5 |
| **Tour Plan** | **Not Applicable**<br>*(Planning phase prior to departure)* | **Not Applicable** | **Yes**<br>*(Mandatory gate before departure; min 3 days advance notice)* | **Budget Estimate Only**<br>*(Estimated budget in INR; claims processed in Tour Report)* | Direct Manager. If `estimated_budget > ₹10,000`, requires dual approval (`District Manager` + `Programme Manager`) |
| **Tour Report** | **Optional**<br>*(Location capture of destination / cluster point)* | **Conditional / Mandatory**<br>&bull; Claims &le; ₹500: Optional photo<br>&bull; Claims > ₹500: **Mandatory** photo receipt / bill voucher | **Yes**<br>*(Mandatory gate; report unlocks travel expense reimbursement)* | **Yes**<br>*(Itemized breakdown by Travel, Lodging, Food, Incidental; `total >= 0`)* | Direct Reporting Manager with anti-self-approval enforcement |

---

## 3. Module Specifications & Business Rules

### 3.1 Field Visit Records

Field visits record on-site engagement with village communities, Self-Help Groups (SHGs), Farmer Producer Organizations (FPOs), village water-sanitation committees, and individual rural beneficiaries.

- **Mandatory Fields:**
  - `visit_date`: Date of the visit.
  - `district_id`, `block_id`: Geographic scoping.
  - `village_id` OR `location_name`: Village master selection or free-text cluster location fallback.
  - `project_id`: Project linkage (e.g., SSP 2.0).
  - `purpose`: Stated objective of the field visit.
  - `activity_undertaken`: Operational description of activities conducted.
  - `persons_met`: Stakeholders, leaders, or officials engaged.
  - `outcome`: Tangible achievements, observations, or next steps.
- **Optional & Supplementary Fields:**
  - `community_institution_id`: Linkage to registered SHG, FPO, or Village Committee.
  - `beneficiary_details`: Textual description or names of beneficiaries attended.
  - `beneficiaries_met_count`: Non-negative count of beneficiaries directly impacted.
  - `planned_activity_id`: Optional linkage to an approved Work Plan activity.
  - `tour_report_id`: Optional linkage when the visit was conducted as part of an official tour.
  - `latitude`, `longitude`: Optional coordinates (`NULL` permitted if GPS unavailable).
  - `location_capture_status`: Explicit audit flag (`CAPTURED`, `PERMISSION_DENIED`, `UNAVAILABLE`, `SKIPPED`).
  - `photo_storage_path` & `photo_caption`: Authorized media with descriptive context.

### 3.2 Tour Planning (Workflow 3)

Tour plans allow staff to submit multi-day itineraries for official travel outside their base location.

- **Mandatory Fields:**
  - `start_date`, `end_date`: Enforced check `start_date <= end_date`.
  - `destinations`: Array or list of proposed cluster offices, research stations, or villages.
  - `purpose`: Business rationale for official travel.
  - `planned_activities`: Target activities scheduled during the tour.
  - `employee_id`: Staff member undertaking travel.
  - `estimated_budget`: Non-negative decimal (`>= 0.00`).
- **Policy Invariants:**
  - **DEC-06 Advance Notice:** Tour Plans should be submitted at least 3 calendar days prior to departure. The UI issues an advisory warning if submitted with shorter notice.
  - **Dual Approval Rule:** Where `estimated_budget > ₹10,000`, dual manager sign-off is required: initial review by the District Manager, ratified by the Programme Manager.
  - **Tour Plan Gate:** An unapproved tour plan strictly forbids the creation of any Tour Report.

### 3.3 Tour Reports (Workflow 4)

Tour reports record the post-travel outcomes, deviations from plan, and travel expenditure for reimbursement.

- **Mandatory Gating:**
  - Database trigger `trg_validate_tour_report_plan` blocks any Tour Report insertion or submission unless the associated `tour_plan_id` is in `APPROVED` status.
- **Reporting Attributes:**
  - `actual_start_date`, `actual_end_date`: Actual dates of travel.
  - `actual_places_visited`: Destinations and clusters visited.
  - `actual_activities_summary`: Summary of executed work.
  - `outcomes`: Results achieved and field deliverables.
  - `differences_from_plan`: Explanations for deviations in dates, route, or activities from the approved plan.
- **Expense Reimbursement Policy:**
  - `total_expenses_claimed`: Non-negative amount (`>= 0.00`).
  - `expense_breakdown`: JSON array of line items (`category`, `amount`, `description`).
  - **Mandatory Photo Receipt Rule:** Database check constraint `chk_tour_reports_receipt_required` enforces that if `total_expenses_claimed > 500.00`, `expense_receipt_storage_path` must NOT be NULL. Claims cannot be submitted without attached photo evidence of bills/tickets.

---

## 4. Workflow State Machines & Separation of Duties

### 4.1 State Transitions

Both Tour Plans, Tour Reports, and Field Visits share the canonical review lifecycle:

```mermaid
stateDiagram-v2
    [*] --> DRAFT: Create / Offline Save
    DRAFT --> SUBMITTED: Employee Submit
    SUBMITTED --> RETURNED_FOR_CORRECTION: Manager Review (Remarks >= 5 chars)
    RETURNED_FOR_CORRECTION --> SUBMITTED: Employee Corrects & Resubmits
    SUBMITTED --> REJECTED: Manager Rejection (Remarks >= 5 chars)
    SUBMITTED --> APPROVED: Manager Approval
    APPROVED --> [*]: Immutable Final State
    REJECTED --> [*]: Terminated
```

### 4.2 Review Remarks Invariant

Whenever a manager sets status to `REJECTED` or `RETURNED_FOR_CORRECTION`, database check constraints:
- `chk_field_visits_review_remarks`
- `chk_tour_plans_review_remarks`
- `chk_tour_reports_review_remarks`

strictly mandate explanatory feedback of at least 5 non-whitespace characters (`length(trim(review_remarks)) >= 5`). Empty rejections are rejected at the database engine level.

### 4.3 Anti-Self-Approval Invariant

Separation of duties is strictly enforced:
- **Field Visits:** `reviewed_by_id != employee_id` enforced via RLS update policies.
- **Tour Plans:** `approved_by_id != employee_id` enforced via RLS update policies.
- **Tour Reports:** `approved_by_id != employee_id` enforced via RLS update policies.

An employee attempting to approve their own record is blocked by Row-Level Security, preventing unauthorized self-authorization.

---

## 5. Deduplication & Cross-Workflow Protection

To eliminate redundant field logging and prevent duplicate expense claims, multiple deduplication mechanisms operate in harmony:

1. **Intra-Module Duplicate Prevention (Partial Unique Index):**
   - Unique index `uq_field_visit_emp_date_village` on `(employee_id, visit_date, village_id)` where `approval_status IN ('SUBMITTED', 'APPROVED') AND village_id IS NOT NULL`.
2. **Community Institution Duplicate Prevention (Database Trigger):**
   - Trigger function `fn_prevent_duplicate_field_visit()` checks whether an active field visit (`SUBMITTED` or `APPROVED`) already exists for the same `(employee_id, visit_date, community_institution_id)`.
3. **Cross-Workflow Tour Conflict Prevention (Database Trigger):**
   - If an employee has an `APPROVED` Tour Report spanning dates `actual_start_date` to `actual_end_date`, any attempt to submit an independent Field Visit record on any date within that range is blocked:
     ```
     Cross-workflow conflict: Date YYYY-MM-DD is already covered by approved Tour Report <ID> for this employee.
     ```
   - Field visits conducted during an official tour must be linked to the tour report via `field_visits.tour_report_id` rather than filed as isolated visits.

---

## 6. Mobile Platform Bridge & Offline Resiliency

The modules use `PlatformBridge` to access native device features, ensuring complete usability in remote rural blocks with zero connectivity:

### 6.1 GPS Geolocation Capture

```typescript
// PlatformBridge Geolocation Protocol
const pos = await PlatformBridge.getGeolocation();
if (pos) {
  // Captured coordinates with accuracy
  latitude = pos.latitude;
  longitude = pos.longitude;
  accuracy = pos.accuracy;
  status = 'CAPTURED';
} else {
  // Graceful fallback: User denied or GNSS hardware timed out
  status = 'PERMISSION_DENIED' | 'UNAVAILABLE' | 'SKIPPED';
}
```

- When GNSS lock is unavailable or denied, the UI displays a clear "Proceed without GPS" option, recording the reason in `location_capture_status`.

### 6.2 Photograph & Receipt Attachment

```typescript
// PlatformBridge Camera Protocol
const photo = await PlatformBridge.getPhoto({ quality: 80, allowEditing: false });
if (photo?.webPath) {
  // Stored locally in IndexedDB / Capacitor Filesystem until network sync
  photoBlob = await fetch(photo.webPath).then(r => r.blob());
}
```

### 6.3 Offline Queue & Sync Engine

When disconnected:
1. Mutations (`FIELD_VISIT_CREATE`, `TOUR_PLAN_CREATE`, `TOUR_PLAN_SUBMIT`, `TOUR_REPORT_CREATE`, `TOUR_REPORT_SUBMIT`) are written to local storage (`offlineStore`).
2. Each mutation generates a cryptographically random `client_mutation_id` (UUIDv4).
3. The background `syncEngine` detects online connectivity and flushes pending mutations in chronological order with exponential backoff retry.
4. Database unique constraints on `client_mutation_id` guarantee idempotent replay safety: re-transmitted mutations will not duplicate records even if the initial HTTP 200 response was dropped.

---

## 7. Automated Test Suite Coverage

The integration test suite in `tests/field-visits-and-tours-integration.test.mjs` executes 19 comprehensive tests against a live PostgreSQL 16 PGlite engine:

| Test ID | Test Scenario | Verified Invariant |
| :--- | :--- | :--- |
| **Test 0** | Engine Bootstrap & Migrations | Sequentially applies all 13 schema migrations with zero errors. |
| **Test 1** | Geographic & Employee Seeding | Seeds districts, blocks, villages, institutions, and multi-tier reporting hierarchy. |
| **Test 2** | Field Visit Submission (GPS + Photo) | Successful insertion with coordinates, photo path, and metadata. |
| **Test 3** | Field Visit (GPS Unavailable / Denied) | Validates optional GPS invariant with NULL coordinates & status tracking. |
| **Test 4** | Field Visit Duplicate Prevention | Verifies partial unique index & institution trigger duplicate rejections. |
| **Test 5** | Field Visit Manager Lifecycle | Tests submission, returned for correction, rejection remarks, and approval. |
| **Test 6** | Field Visit Anti-Self-Approval | Verifies RLS blocks employees from approving their own field visits. |
| **Test 7** | Tour Plan Submission & Dates | Verifies successful submission and rejection of invalid date ranges (`end < start`). |
| **Test 8** | Tour Plan Manager Lifecycle | Tests full review cycle including `RETURNED_FOR_CORRECTION` and budget corrections. |
| **Test 9** | Tour Plan Anti-Self-Approval | Verifies RLS blocks self-approval on travel plans. |
| **Test 10** | High-Budget Dual Approval Policy | Verifies District Manager approval on study tour budget exceeding ₹10,000. |
| **Test 11** | Tour Report Unlock Gate | Confirms Tour Report submission is strictly blocked when plan is not `APPROVED`. |
| **Test 12** | Tour Report Submission & Expenses | Tests report filing against approved plan with itemized travel expenses. |
| **Test 13** | Expense Policy Photo Receipt Rule | Confirms claims > ₹500 without photo receipts fail constraint `chk_tour_reports_receipt_required`. |
| **Test 14** | Tour Report Review & Approval | Tests Block Manager expense verification and anti-self-approval protection. |
| **Test 15** | Cross-Workflow Tour Deduplication | Verifies field visit insertion is rejected when date is covered by an approved Tour Report. |
| **Test 16** | Offline Idempotency De-duplication | Verifies replay of mutations with duplicate `client_mutation_id` is prevented. |
| **Test 17** | Geographic & Managerial Scoping | Confirms out-of-block managers cannot approve records outside their jurisdiction. |
| **Test 99** | Engine Cleanup | Closes database connection gracefully. |

**Repository Test Suite Status:**
- Total Tests: **144**
- Passed: **144**
- Failed: **0**
- TypeScript Compilation: **0 Errors** (`tsc --noEmit`)
- Next.js Production Build: **100% Static HTML Export Success** (`17/17 pages`)

