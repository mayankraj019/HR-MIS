# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Phase 15.1 — Readiness Gate & Security Remediation Specification

**Document Reference:** `docs/phase-15.1-readiness-gate.md`  
**Governing Review:** [`docs/phase-15.1-independent-security-review.md`](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/phase-15.1-independent-security-review.md)  
**Date:** November 9, 2026  
**Module:** Phase 15 — Reporting, Analytics, Data Exports & Executive Dashboards  
**Status:** SPECIFIED & MANDATED PRIOR TO PRODUCTION  

---

## 1. Executive Verdict & Gate Decisions

```
================================================================================
PHASE 15.1 READINESS GATE DECISION SUMMARY
================================================================================
Phase 16 Local Development Gate:                     CONDITIONAL GO
Phase 15 Production Deployment Gate:                 STRICTLY GATED (BLOCKED)
Cloud Hosted Deployment Gate (Supabase / Vercel):    STRICTLY GATED (BLOCKED)
External Notification Provider Enablement:           STRICTLY GATED (BLOCKED)
================================================================================
```

### 1.1 Decision Rationale
1. **Conditional GO for Phase 16:**  
   The core database architecture, multi-table schema, compound indexes, and authorization models implemented in Phase 15 provide a stable foundation. Local development, planning, and scaffolding of Phase 16 may commence in parallel.
2. **Production Release Blocked:**  
   Phase 15 cannot be deployed to hosted Supabase, Vercel, or physical devices until all **High** and **Critical** vulnerabilities (SEC-15-01, SEC-15-02, DAT-15-01, DAT-15-02, PERF-15-01) are remediated, verified, and re-audited under Phase 15.1.

---

## 2. Phase 15.1 Remediation Work Breakdown

Phase 15.1 constitutes a targeted hardening and remediation cycle. It preserves all historical migrations (Migrations 1–24) and introduces a forward-only migration (Migration 25) along with targeted service updates.

```
+-------------------------------------------------------------------------+
|                         Phase 15.1 Remediation Scope                    |
+-------------------------------------------------------------------------+
| 1. Forward Migration: 20261109000005_phase15_1_reporting_remediation.sql|
|    - Align RLS on daily_activities, attendance_records, tour_plans       |
|    - Update fn_get_reporting_summary (COUNT DISTINCT & Leave Clipping)   |
|    - Implement Server-Side Reporting RPCs to eliminate PostgREST limits |
| 2. Application Layer: src/lib/services/exportService.ts                 |
|    - HTML entity encoding (escapeHtml) on all printable views (CWE-79)  |
|    - Wire mandatory fn_audit_report_export on Print / PDF path (CWE-778) |
|    - Inject authenticated user role & employee ID into audit records    |
| 3. Application Layer: src/lib/services/reportService.ts                 |
|    - Distinct attendance date aggregation (no multi-punch inflation)    |
|    - Intersect and clip leave requests to reporting window bounds       |
|    - Pro-rata working days intersecting joining & exit dates            |
|    - Correct leave utilisation pagination contract                      |
| 4. Dedicated Test Suite: tests/phase15-1-remediation-integration.test.mjs|
|    - Verify all 8 audit findings independently                          |
+-------------------------------------------------------------------------+
```

---

## 3. Detailed Remediation Specifications

### 3.1 Migration 25 Specification: `20261109000005_phase15_1_reporting_remediation.sql`

#### Requirement 1: Harmonize Table RLS Policies with Geographic Mappings (SEC-15-02)
* **Target Tables:** `public.daily_activities`, `public.attendance_records`, `public.tour_plans`.
* **Action:** Drop existing restrictive SELECT policies from Phase 1a and recreate them to include `employee_geography_mappings` for `DISTRICT_MANAGER` and `BLOCK_MANAGER`:
  ```sql
  -- Attendance Records SELECT Policy
  DROP POLICY IF EXISTS "Attendance select policy" ON public.attendance_records;
  CREATE POLICY "Attendance select policy" ON public.attendance_records
      FOR SELECT TO authenticated
      USING (
          employee_id = get_auth_employee_id()
          OR is_super_admin()
          OR is_mis_manager()
          OR get_auth_user_role() = 'STATE_MANAGER'
          OR (get_auth_user_role() = 'PROGRAMME_MANAGER' AND employee_id IN (
              SELECT ep.employee_id FROM employee_project_mappings ep
              WHERE ep.project_id = ANY(get_auth_user_project_ids())
          ))
          OR (get_auth_user_role() = 'DISTRICT_MANAGER' AND (
              employee_id IN (SELECT e.id FROM employees e WHERE e.home_district_id = ANY(get_auth_user_district_ids()))
              OR EXISTS (
                  SELECT 1 FROM employee_geography_mappings egm 
                  WHERE egm.employee_id = attendance_records.employee_id 
                    AND egm.district_id = ANY(get_auth_user_district_ids())
              )
          ))
          OR (get_auth_user_role() = 'BLOCK_MANAGER' AND (
              employee_id IN (SELECT e.id FROM employees e WHERE e.reporting_manager_id = get_auth_employee_id())
              OR EXISTS (
                  SELECT 1 FROM employee_geography_mappings egm 
                  WHERE egm.employee_id = attendance_records.employee_id 
                    AND egm.block_id = ANY(get_auth_user_block_ids())
              )
          ))
      );
  ```
  *(Repeat identical alignment for `daily_activities` and `tour_plans`).*

#### Requirement 2: Correct Summary Aggregation Metrics in `fn_get_reporting_summary` (DAT-15-01, DAT-15-02)
* **Present Days Correction:**
  ```sql
  -- Count unique employee-date combinations to eliminate multi-punch inflation
  SELECT COUNT(DISTINCT (ar.employee_id, ar.attendance_date))
  INTO v_total_present_days
  FROM public.attendance_records ar
  JOIN _tmp_scoped_emps se ON ar.employee_id = se.id
  WHERE ar.attendance_date BETWEEN p_start_date AND p_end_date
    AND ar.status IN ('PRESENT', 'LATE', 'HALF_DAY');
  ```
* **Leave Days Clipping Correction:**
  ```sql
  -- Clip multi-day leave requests to the intersection with [p_start_date, p_end_date]
  SELECT COALESCE(SUM(
      GREATEST(0, LEAST(lr.end_date, p_end_date) - GREATEST(lr.start_date, p_start_date) + 1)
  ), 0)
  INTO v_approved_leave_days
  FROM public.leave_requests lr
  JOIN _tmp_scoped_emps se ON lr.employee_id = se.id
  WHERE lr.approval_status = 'APPROVED'
    AND lr.start_date <= p_end_date
    AND lr.end_date >= p_start_date;
  ```

#### Requirement 3: Server-Side Aggregation RPC for High-Volume Reporting (PERF-15-01)
* Implement `public.fn_get_working_days_report(...)` and `public.fn_get_leave_ledger_report(...)` returning JSONB or table rows calculated inside PostgreSQL.
* This eliminates client-side N+1 loops and guarantees immunity against PostgREST default 1,000-row truncation limits.

---

### 3.2 Export Service Hardening: `src/lib/services/exportService.ts`

#### Requirement 1: Stored XSS Neutralization in Printable Views (SEC-15-01)
* Add a robust HTML entity sanitizer:
  ```typescript
  export function escapeHtml(str: unknown): string {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }
  ```
* Sanitize all interpolated table headers, table cells, report titles, generated-by names, and filter summaries in `openPrintableView()` prior to `document.write(html)`.

#### Requirement 2: Audit Logging on Print / PDF Path (SEC-15-03)
* Add `auditContext` parameter to `openPrintableView()`:
  ```typescript
  export async function openPrintableView<T>(
    data: T[],
    columns: ExportColumnDef<T>[],
    metadata: PdfReportMetadata,
    auditContext?: {
      category: string;
      filters: Record<string, unknown>;
      authorizedRole: string;
      requestorEmployeeId: string;
    }
  ): Promise<void>
  ```
* Immediately record the export event via `logExportAudit()` with format `"PDF"`.

---

### 3.3 Reporting Service Hardening: `src/lib/services/reportService.ts`

#### Requirement 1: Distinct Present Dates (DAT-15-01)
* In `getWorkingDaysReport()`, calculate present days as:
  ```typescript
  const presentDates = new Set(
    empAtt
      .filter((a: any) => ["PRESENT", "LATE", "HALF_DAY"].includes(a.status))
      .map((a: any) => a.attendance_date)
  );
  const presentDays = presentDates.size;
  ```

#### Requirement 2: Leave Request Date Clipping (DAT-15-02)
* In `getWorkingDaysReport()`, clip each approved leave request to the reporting period:
  ```typescript
  let approvedLeaveDays = 0;
  for (const l of empLeaves) {
    const lStart = Math.max(new Date(l.start_date).getTime(), start.getTime());
    const lEnd = Math.min(new Date(l.end_date).getTime(), end.getTime());
    if (lStart <= lEnd) {
      approvedLeaveDays += Math.round((lEnd - lStart) / (1000 * 3600 * 24)) + 1;
    }
  }
  ```

#### Requirement 3: Pro-Rata Employment Period (DAT-15-03)
* Determine effective start and end dates based on employee joining date and resignation/exit date before computing standard working days and unexcused absence:
  ```typescript
  const empJoinDate = emp.joining_date ? new Date(emp.joining_date) : start;
  const empExitDate = emp.resignation_date ? new Date(emp.resignation_date) : end;
  const effectiveStart = new Date(Math.max(start.getTime(), empJoinDate.getTime()));
  const effectiveEnd = new Date(Math.min(end.getTime(), empExitDate.getTime()));
  ```

#### Requirement 4: Leave Utilisation Pagination (DAT-15-04)
* Return flat leave-balance items matching the requested `pageSize`, or structure items grouped per employee so the item count matches the requested page bounds.

---

## 4. Verification & Testing Gate Checklist

Before Phase 15 can be considered cleared for production deployment, the following verification milestones must be achieved:

| # | Verification Milestone | Target Standard | Status |
|---|---|---|---|
| 1 | Migration 25 Execution | Applies cleanly forward-only over Migration 24. | PENDING REMEDIATION |
| 2 | SEC-15-01 Verification | Script payloads in DAR/tours render as plain text in printable PDF without execution. | PENDING REMEDIATION |
| 3 | SEC-15-02 Verification | Block Manager sees identical row counts in summary cards and detail tables. | PENDING REMEDIATION |
| 4 | SEC-15-03 Verification | Print / PDF exports generate immutable rows in `system_activity_logs`. | PENDING REMEDIATION |
| 5 | DAT-15-01 Verification | Multi-punch attendance dates counted as exactly 1 present day. | PENDING REMEDIATION |
| 6 | DAT-15-02 Verification | Overlapping multi-day leaves clipped strictly to reporting window boundaries. | PENDING REMEDIATION |
| 7 | DAT-15-03 Verification | Mid-month joiners receive pro-rata working days without false absence penalties. | PENDING REMEDIATION |
| 8 | PERF-15-01 Verification | 25+ staff with 1,500+ ledger entries compute complete opening/closing balances without truncation. | PENDING REMEDIATION |
| 9 | Full Regression Pass | All pre-existing test suites + Phase 15.1 tests pass (340+ tests). | PENDING REMEDIATION |
| 10 | Static Typing & Lint | `npm run type-check` (0 errors) and `npm run lint` (0 errors/warnings). | PENDING REMEDIATION |
| 11 | Mobile Sync & Web Build | `npm run build:web`, `npm run build:mobile`, `npm run cap:sync:android` pass cleanly. | PENDING REMEDIATION |

