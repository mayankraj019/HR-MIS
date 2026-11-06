# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
## Phase 8.1 — Targeted Remediation and Security Hardening Report

**Document Date:** November 6, 2026  
**Baseline Commit Reviewed:** `870a27a`  
**Forward-Only Migration:** `supabase/migrations/20261106000001_phase8_1_remediation_and_security_hardening.sql`  
**Live DB Reconciled:** `supabase/live_database_setup.sql`  
**Status:** Verification Completed — All 148 Tests Passing Across 10 Test Suites (0 Failures, 0 Regressions)

---

## 1. Executive Summary

Phase 8.1 implements targeted remediation and security hardening addressing the findings identified in the Phase 8 Final Acceptance & Security Review. The objectives have been delivered strictly under the mandatory preservation invariants:
- **No Phase 9 work was initiated.**
- **No pre-existing migrations (Phases 1–8) were modified or deleted.**
- **A single, forward-only migration was created:** `20261106000001_phase8_1_remediation_and_security_hardening.sql`.
- **Zero regression:** 148 out of 148 tests pass across all 10 integration suites in authentic PostgreSQL 16 (`@electric-sql/pglite`), alongside clean TypeScript compilation (`tsc --noEmit`), zero ESLint errors, and clean Next.js web and mobile exports.
- **Production Supabase DB untouched:** Migrations are applied in local WASM PostgreSQL test engines and documented for migration pipelines without pushing unapproved DDL to hosted production.

---

## 2. Verified Remediation Details

### Finding A: Enforce High-Budget Tour Dual Approval (> ₹10,000)

**Problem Identified in Phase 8 Review:**
The database lacked separate approver attribution columns and allowed a single District Manager approval to transition a high-budget tour plan directly from `SUBMITTED` to `APPROVED`, failing the sequential dual-approval policy invariant.

**Remediation Implemented:**
1. **Schema Expansion:**
   Added dedicated dual-approval audit columns to `public.tour_plans`:
   - `district_approved_by_id UUID REFERENCES employees(id)`
   - `district_approved_at TIMESTAMPTZ`
   - `district_review_remarks TEXT`
   - `programme_approved_by_id UUID REFERENCES employees(id)`
   - `programme_approved_at TIMESTAMPTZ`
   - `programme_review_remarks TEXT`
2. **Intermediate Approval Status:**
   Updated `chk_tour_plans_approval_status` to support the intermediate status:
   `'PENDING_PROGRAMME_APPROVAL'`.
3. **Database-Enforced Sequential State Transition (`fn_validate_tour_plan_approval`):**
   - **Tours $\le$ ₹10,000:** Standard single manager approval path (`SUBMITTED` $\rightarrow$ `APPROVED`).
   - **Tours > ₹10,000 (Tier 1):** `SUBMITTED` $\rightarrow$ `PENDING_PROGRAMME_APPROVAL`. Only District Managers or State Managers can ratify Tier 1; Block Managers and submitting employees are rejected at the database level (`ERRCODE = 42501`).
   - **Tours > ₹10,000 (Tier 2):** `PENDING_PROGRAMME_APPROVAL` $\rightarrow$ `APPROVED`. Only Programme Managers or State Managers can ratify Tier 2. Direct jumps from `SUBMITTED` to `APPROVED` bypass attempts raise exception (`ERRCODE = 23514`).
   - **Separation of Duties / Distinct Approver Invariant:** Enforces `programme_approved_by_id != district_approved_by_id` at the database level, preventing the same person from providing both Tier 1 and Tier 2 sign-offs.
   - **Anti-Self-Approval:** Strictly prohibits `employee_id` from appearing as either Tier 1 or Tier 2 approver.
   - **Plan Resubmission / Budget Revision:** Resubmission after a return-for-correction resets all partial approvals to `NULL`.
4. **Service & UI Integration:**
   - [`tourService.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/lib/services/tourService.ts) enforces the two-stage approval logic in `reviewTourPlan()`.
   - [`src/app/activities/tours/page.tsx`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/app/activities/tours/page.tsx) renders distinct badges (`PENDING PROG MGR (TIER 2)`), exposes Tier 1 sign-off remarks, and enables context-aware actions for District Managers (Tier 1) and Programme Managers (Tier 2).

---

### Finding B: Validate Itemized Expense Totals & Receipt Evidence

**Problem Identified in Phase 8 Review:**
The receipt requirement was evaluated against an untrusted client-supplied total rather than the verified itemized breakdown sum, and arbitrary line items without category/numeric guards could be submitted.

**Remediation Implemented:**
1. **Database Validation Trigger (`fn_validate_tour_report_expenses`):**
   - Enforces `total_expenses_claimed >= 0` and non-null numeric format.
   - Iterates through `expense_breakdown` JSONB array:
     - Validates category against strict whitelist: `TRAVEL`, `LODGING`, `FOOD`, `INCIDENTAL`, `OTHER`.
     - Validates non-negative, finite numeric amount for each item.
     - Computes verified itemized sum rounded to 2 decimal places.
   - **Reconciliation Invariant:** Mandates `ROUND(total_expenses_claimed, 2) = ROUND(v_sum, 2)`. Rejects client-supplied mismatches (`ERRCODE = 23514`).
   - **Non-Zero Itemization Rule:** Rejects any claim with `total_expenses_claimed > 0` that has an empty line-item breakdown.
2. **Receipt Evidence Policy Guard:**
   - Enforces `expense_receipt_storage_path IS NOT NULL` whenever verified `total_expenses_claimed > 500.00`.
   - **Boundary Tests Verified:**
     - ₹0.00 (Zero items, no receipt): **Allowed**.
     - ₹500.00 (Itemized ₹500.00, no receipt): **Allowed**.
     - ₹500.01 (Itemized ₹500.01, missing receipt): **Rejected**.
     - ₹500.01 (Itemized ₹500.01, receipt attached): **Allowed**.
     - ₹1,000.00 (Itemized ₹1,000.00, receipt attached): **Allowed**.
3. **Service Layer Validation:**
   - Pre-validates breakdown and rounded totals in [`tourService.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/lib/services/tourService.ts#L355-L425) before attempting DB mutation.

---

### Finding C: Secure Storage Buckets & Object-Level Row Level Security (RLS)

**Problem Identified in Phase 8 Review:**
Storage buckets were assumed public in previous setup scripts, risking unauthorized retrieval or replacement of receipts and field evidence photographs.

**Remediation Implemented:**
1. **Private Storage Buckets:**
   - Configured `receipts` and `evidence_photos` buckets as `public = false` with a 10MB file limit and mime-type whitelists (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`).
2. **Granular Object RLS Policies on `storage.objects`:**
   - **Select Policy:** An authenticated user can only view objects where:
     - The object path contains their own `employee_id`;
     - OR the user is a `DISTRICT_MANAGER` scoped to the employee's district;
     - OR the user is a `BLOCK_MANAGER` scoped to the employee's block / reporting line;
     - OR the user is a `PROGRAMME_MANAGER` scoped to the employee's project;
     - OR the user is a `STATE_MANAGER` or `SUPER_ADMIN`.
   - **Insert Policy:** Mandates that the uploaded object name contains the authenticated user's `employee_id`, preventing account spoofing.
   - **Update / Delete Policy:** Only the owner before record approval or Super Admin may mutate or remove uploaded evidence.

---

### Finding D: Database-Level Permanent Immutability on Approved Records

**Problem Identified in Phase 8 Review:**
Records in `field_visits`, `tour_plans`, and `tour_reports` relied primarily on application-layer guards against post-approval tampering.

**Remediation Implemented:**
1. **Immutability Trigger (`fn_protect_approved_tour_records`):**
   - Attached `BEFORE UPDATE` on `public.field_visits`, `public.tour_plans`, and `public.tour_reports`.
   - Raises exception (`ERRCODE = 23514`) on any update attempt when `OLD.approval_status = 'APPROVED'`.
   - Prevents resurrection of `REJECTED` or `CANCELLED` records back to active states.
2. **Verified via Tests:** Direct SQL update attempts by Super Admin or employees on approved records fail deterministically with security invariant exceptions.

---

### Finding E: Duplicate Field Visit Hardening & Tour-Linked Visits

**Problem Identified in Phase 8 Review:**
1. Community institution deduplication lacked index backing.
2. Free-text location names could be duplicated through minor case/whitespace differences.
3. Legitimate field visits conducted during an approved tour were blocked by the cross-workflow tour date conflict check.

**Remediation Implemented:**
1. **Index-Backed Deduplication:**
   - Added partial unique index `uq_field_visit_emp_date_institution` on `(employee_id, visit_date, community_institution_id)` where `approval_status IN ('SUBMITTED', 'APPROVED')`.
   - Added partial unique index `uq_field_visit_emp_date_freetext` on `(employee_id, visit_date, lower(trim(location_name)))` for visits without formal village IDs.
2. **Authorized Tour-Linked Visit Support (`tour_report_id`):**
   - Updated `fn_prevent_duplicate_field_visit()`:
     - When `tour_report_id` is supplied: validates that the tour report exists, belongs to the same employee, is in `APPROVED` status, and that `visit_date` falls between `actual_start_date` and `actual_end_date`.
     - Validated tour-linked visits are explicitly exempted from the cross-workflow conflict check.
     - Standalone visits without `tour_report_id` remain blocked if they overlap with an approved tour report covering the same date.
   - Updated [`fieldVisitService.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/lib/services/fieldVisitService.ts#L27-L115) to perform identical client-side validation and graceful offline fallback.

---

### Finding F: Decision DEC-06 3-Calendar-Day Advance Notice Policy

**Status:**
As directed by stakeholder working assumptions, the 3-calendar-day advance notice rule remains **advisory**:
- The UI highlights Decision DEC-06 prominently.
- Submissions within 3 days are flagged with clear advisory feedback without blocking critical emergency field operations.
- Stored as an organizational governance decision for formal stakeholder review.

---

## 3. Files Modified and Created

| File Path | Description of Changes |
| :--- | :--- |
| [`supabase/migrations/20261106000001_phase8_1_remediation_and_security_hardening.sql`](file:///Users/MAYANKRAJ/Desktop/HRMIS/supabase/migrations/20261106000001_phase8_1_remediation_and_security_hardening.sql) | Forward-only migration containing dual approval schema, status constraints, sequential approval trigger, expense validation trigger, immutability trigger, normalized duplicate indexes, tour-linked validation, and private storage RLS policies. |
| [`supabase/live_database_setup.sql`](file:///Users/MAYANKRAJ/Desktop/HRMIS/supabase/live_database_setup.sql) | Reconciled complete setup script reflecting Phase 8.1 triggers, functions, and storage grants. |
| [`src/types/database.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/types/database.ts) | Added `PENDING_PROGRAMME_APPROVAL` to `ApprovalStatus` enum; added dual approval columns to `tour_plans` table definitions. |
| [`src/types/tours.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/types/tours.ts) | Added dual approval audit fields, reviewer relationship types, and standardized expense item categories. |
| [`src/lib/services/tourService.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/lib/services/tourService.ts) | Implemented two-tier approval workflow in `reviewTourPlan()`, itemized breakdown validation and receipt enforcement in `createTourReport()`. |
| [`src/lib/services/fieldVisitService.ts`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/lib/services/fieldVisitService.ts) | Added normalized free-text deduplication and authorized tour report linkage verification in `checkDuplicateVisit()` and `recordFieldVisit()`. |
| [`src/app/activities/tours/page.tsx`](file:///Users/MAYANKRAJ/Desktop/HRMIS/src/app/activities/tours/page.tsx) | Added status badge for `PENDING_PROGRAMME_APPROVAL`, two-tier review modal controls, and separation of duties indicator. |
| [`tests/field-visits-and-tours-integration.test.mjs`](file:///Users/MAYANKRAJ/Desktop/HRMIS/tests/field-visits-and-tours-integration.test.mjs) | Expanded from 19 to 23 tests: added Programme Manager fixture, dual sequential approval tests, expense boundary tests (₹0, ₹500, ₹500.01, ₹1000), storage RLS tests, permanent immutability tests, and tour-linked visit tests. |
| [`tests/staging-database-integration.test.mjs`](file:///Users/MAYANKRAJ/Desktop/HRMIS/tests/staging-database-integration.test.mjs) | Registered Phase 8.1 migration file and aligned negative expense assertion with DB validation trigger. |

---

## 4. Verification Test Evidence

### Test Suite Execution Output
```
> hrmis@1.0.0 test
> tsx --test tests/architecture.test.mjs tests/security.test.mjs tests/auth.test.mjs tests/offline-sync.test.mjs tests/database-integrity.test.mjs tests/staging-database-integration.test.mjs tests/employee-master-integration.test.mjs tests/attendance-module-integration.test.mjs tests/work-planning-task-integration.test.mjs tests/field-visits-and-tours-integration.test.mjs

ℹ tests 148
ℹ suites 0
ℹ pass 148
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 11959.793334
```

### Static Type Checking & Code Quality
- **TypeScript:** `npm run type-check` (`tsc --noEmit`) $\rightarrow$ Exit code 0 (Zero errors).
- **ESLint:** `npm run lint` (`next lint`) $\rightarrow$ Exit code 0 ("No ESLint warnings or errors").
- **Web Export:** `npm run build:web` $\rightarrow$ Exit code 0 (All 17 pages prerendered/SSG).
- **Mobile Export:** `npm run build:mobile` $\rightarrow$ Exit code 0 (All 17 pages prerendered/SSG).

---

## 5. Stakeholder Confirmation Checklist

The following items are operationalized as working policy assumptions and flagged for stakeholder governance review:
- [x] **Dual Approval Budget Threshold:** ₹10,000 threshold strictly enforced: $\le$ ₹10,000 requires 1 manager approval; > ₹10,000 requires District Manager Tier 1 followed by Programme Manager Tier 2.
- [x] **Distinct Approver Governance:** Database enforces that District Manager and Programme Manager must be separate employee accounts.
- [x] **Receipt Policy Threshold:** Claims $\le$ ₹500.00 require no bill/receipt; claims > ₹500.00 strictly require receipt photograph.
- [x] **Advance Notice Policy:** Decision DEC-06 (3 calendar days notice) remains advisory.
- [x] **Tour-Linked Field Visits:** Legitimate field visits conducted during an approved tour period are permitted when linked via `tour_report_id`.

