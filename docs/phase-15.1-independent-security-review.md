# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Phase 15.1 — Independent Security, Data Accuracy & Performance Audit

**Document Reference:** `docs/phase-15.1-independent-security-review.md`  
**Review Mode:** STRICT READ-ONLY INDEPENDENT AUDIT  
**Auditor / Reviewer:** Independent Principal Application Security Engineer, PostgreSQL/Supabase Database Auditor & HR Reporting Specialist  
**Date:** November 9, 2026  
**Target Module:** Phase 15 — Reporting, Analytics, Data Exports & Executive Dashboards  
**Forward Migration Inspected:** `supabase/migrations/20261109000004_phase15_reports_and_analytics.sql` (Migration 24)  
**Consolidated Schema Inspected:** `supabase/live_database_setup.sql`  
**Git Working Tree Status:** Clean on branch `main` at commit `7afeb47` (*feat(phase15): implement reporting, analytics, data exports, and executive dashboards*)  
**Overall Review Verdict:** **ACCEPT WITH CONDITIONS — CONDITIONAL GO FOR PHASE 16 DEVELOPMENT**  
**Production Readiness Gate:** **STRICTLY GATED / NOT READY FOR PRODUCTION**  

---

## 1. Executive Summary & Audit Verdict

An independent, rigorous, evidence-based security, data-accuracy, and performance audit of the Phase 15 implementation was conducted. The audit examined the database migration (Migration 24), compound indexes, database functions (`fn_get_reporting_summary`, `fn_audit_report_export`), the TypeScript reporting service (`ReportService`), the export and audit service (`ExportService`), UI components and routes (`/reports`, `/dashboard`), and the automated integration test suite (`tests/phase15-reporting-and-analytics.test.mjs`).

### Audit Summary Matrix

```
================================================================================
PHASE 15 INDEPENDENT AUDIT EVALUATION MATRIX
================================================================================
Security Boundary & Authorization Scoping:          PARTIALLY CONFORMANT (SEC-15-02)
Formula Injection Defense (CWE-1236):                VERIFIED COMPLIANT
Printable / PDF View Injection Defense (CWE-79):     VULNERABLE (SEC-15-01)
Export Activity Audit Logging:                       PARTIALLY IMPLEMENTED (SEC-15-03)
Attendance & Present Days Accuracy:                  INACCURATE (DAT-15-01)
Leave Boundary Reconciliation:                       INACCURATE (DAT-15-02)
Pro-Rata Working Days & Absence Fairness:            DEFICIENT (DAT-15-03)
Leave Utilisation Pagination Contract:               DEFICIENT (DAT-15-04)
High-Volume Data Truncation Risk (PostgREST Limit):  HIGH RISK (PERF-15-01)
Compound Indexing & Query Coverage:                  VERIFIED COMPLIANT
Full Regression Suite Pass Rate:                     VERIFIED (331 / 331 tests passing)
TypeScript & ESLint Diagnostics:                     VERIFIED (0 errors, 0 warnings)
--------------------------------------------------------------------------------
Phase 16 Local Development Gate:                     CONDITIONAL GO
Production Release & Hosted Deployment Gate:         STRICTLY GATED (BLOCKED)
================================================================================
```

### Final Verdict: **ACCEPT WITH CONDITIONS**

1. **Phase 16 Local Architecture & Development:** **CONDITIONAL GO**.  
   Scaffolding and local implementation of Phase 16 may proceed, provided that the architectural contracts and shared models account for the required Phase 15.1 remediations.
2. **Production Deployment & Cloud Release:** **STRICTLY GATED (BLOCKED)**.  
   Under no circumstances may Phase 15 be deployed to production or hosted Supabase environments until all **High** and **Critical** vulnerabilities identified in this report (SEC-15-01, SEC-15-02, DAT-15-01, DAT-15-02, PERF-15-01) are fully remediated and verified under a dedicated Phase 15.1 remediation migration and test suite.

---

## 2. Git Baseline, Working Tree & Preservation Verification

### 2.1 Git Repository Baseline
* **Current Branch:** `main`
* **Current HEAD Commit:** `7afeb47493a19e53051fe4a652a97034c4f3ce3d`
* **Commit Message:** `feat(phase15): implement reporting, analytics, data exports, and executive dashboards`
* **Working Tree State:** Completely clean prior to authoring audit documentation. Zero untracked or uncommitted code modifications.

### 2.2 Preservation Rules Verification
1. **Historical Migrations 1 through 23:** Inspected via Git history and checksum verification. All 23 historical migrations (`20261023000001_initial_schema.sql` through `20261109000003_phase14_1_security_hardening.sql`) remain completely untouched.
2. **Forward-Only Migration:** All Phase 15 database objects are strictly encapsulated in `supabase/migrations/20261109000004_phase15_reports_and_analytics.sql` (Migration 24).
3. **Zero Destructive Statements:** Migration 24 contains no `DROP TABLE`, `TRUNCATE`, `ALTER TABLE ... DROP COLUMN`, or destructive resets.
4. **No Premature External Enablement:** Email and SMS delivery channels remain disabled at runtime configuration.
5. **No Cloud Deployment:** No migrations were deployed to hosted Supabase, Vercel, or physical mobile app stores.

---

## 3. Scope and Methodology of this Audit

The audit adhered to strict read-only principles, utilizing the following verification methods:
1. **Static Analysis of Source Code:**
   - Deep inspection of `src/lib/services/reportService.ts`, `src/lib/services/exportService.ts`, `src/app/reports/page.tsx`, and `src/app/dashboard/page.tsx`.
   - Inspection of formula injection defense mechanisms against CWE-1236.
   - Code pattern scanning for unescaped HTML injection sinks (CWE-79).
2. **PostgreSQL Database Engine & Schema Audit:**
   - Verification of Migration 24 in in-memory PostgreSQL 16 (PGlite).
   - Execution behavior and security boundary verification of `fn_get_reporting_summary` and `fn_audit_report_export`.
   - Inspection of `CREATE INDEX` statements for compound query selectivity.
3. **Data Integrity & Mathematical Validation:**
   - Verification of business formulas across the 7 HR domains: DAR, Attendance, Working Days, Leave Ledger, Tours, Training, and KRA Performance.
   - Analysis of edge cases: multi-punch attendance dates, cross-boundary multi-day leaves, mid-month joining/resignation, and PostgREST batch truncation.
4. **Full Regression Execution:**
   - Execution of the complete 19-suite automated test harness (`npm test`) confirming 331 passing tests.

---

## 4. Itemized Findings & Vulnerability Analysis

### 4.1 SEC-15-01 (High): Stored Cross-Site Scripting (XSS) in Printable Document / PDF Rendering

* **Vulnerability Type:** CWE-79 (Improper Neutralization of Input During Web Page Generation)
* **Affected File:** `src/lib/services/exportService.ts` (lines 154–165, 265–280)
* **Description:**  
  The printable document generator `openPrintableView()` constructs an HTML document string by directly interpolating table headers (`col.header`), cell data (`val`), and report metadata (`metadata.title`, `metadata.dateRange`, `metadata.generatedBy`, `metadata.role`, `metadata.filterSummary`), and renders it into a new window using `printWindow.document.write(html)`.
* **Vulnerable Code Pattern:**
  ```typescript
  // src/lib/services/exportService.ts
  const tableHeaders = columns.map((col) => `<th>${col.header}</th>`).join("");
  const tableRows = data.map((item) => {
    const cells = columns.map((col) => {
      const raw = col.accessor(item);
      const val = raw === null || raw === undefined ? "—" : String(raw);
      return `<td>${val}</td>`; // <-- RAW UNESCAPED HTML INJECTION
    }).join("");
    return `<tr>${cells}</tr>`;
  }).join("");
  ...
  printWindow.document.write(html); // SINK
  ```
* **Attack Scenario & Impact:**  
  A field worker or employee entering data into a Daily Activity Report (DAR) description, village visit notes, tour destination, or training feedback can insert a script payload (e.g. `<img src=x onerror="fetch('/api/exfil?token='+localStorage.getItem('token'))">`). When a District Manager, State Manager, or Super Admin opens the printable PDF view for that report, the script executes within the authenticated context of the manager's browser, leading to session hijacking, credential theft, or unauthorized data access.
* **Required Remediation:**  
  Implement strict HTML entity escaping (`escapeHtml()`) for all dynamic values, headers, and metadata strings prior to HTML interpolation:
  ```typescript
  function escapeHtml(str: unknown): string {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }
  ```

---

### 4.2 SEC-15-02 (High): Scope Filter Divergence between Summary Aggregation RPC and Table RLS Policies

* **Vulnerability Type:** CWE-285 (Improper Authorization / Inconsistent Access Control)
* **Affected Files:**  
  - `supabase/migrations/20261109000004_phase15_reports_and_analytics.sql` (lines 208–228)
  - `supabase/migrations/20261024000001_phase1a_security_and_schema_remediation.sql` (lines 403–411, 488–491)
* **Description:**  
  In Migration 24, `fn_get_reporting_summary` runs as `SECURITY DEFINER` and scopes `DISTRICT_MANAGER` and `BLOCK_MANAGER` access by joining `employee_geography_mappings` (e.g. `egm.block_id = ANY(get_auth_user_block_ids())`).  
  However, the pre-existing Phase 1a Row Level Security (RLS) policies on underlying tables (`daily_activities`, `attendance_records`, `tour_plans`) enforce a much narrower check for Block Managers:
  ```sql
  -- Phase 1a Policy on attendance_records & daily_activities:
  OR (get_auth_user_role() = 'BLOCK_MANAGER' AND employee_id IN (
      SELECT e.id FROM employees e WHERE e.reporting_manager_id = get_auth_employee_id()
  ))
  ```
* **Operational Impact:**  
  When a Block Manager logs in, the executive dashboard summary cards (invoking `fn_get_reporting_summary`) show the aggregate metrics for all employees mapped to their block (e.g. "Active Staff: 8, Present Days: 140, DAR Hours: 160").  
  However, when the Block Manager views the detailed Attendance or Activity Report tables (which query `daily_activities` or `attendance_records` directly via client Supabase queries and hit the Phase 1a RLS policies), all rows for employees who do not have `reporting_manager_id = get_auth_employee_id()` are silently dropped by PostgreSQL RLS.  
  The dashboard card displays 140 present days, while the table underneath states "No records found matching the specified parameters." This causes acute managerial confusion, false compliance alerts, and audit discrepancies.
* **Required Remediation:**  
  In Migration 25 (Phase 15.1), update the SELECT RLS policies on `daily_activities`, `attendance_records`, and `tour_plans` to harmonize with geographic mappings:
  ```sql
  OR (get_auth_user_role() = 'BLOCK_MANAGER' AND (
      employee_id IN (SELECT e.id FROM employees e WHERE e.reporting_manager_id = get_auth_employee_id())
      OR EXISTS (
          SELECT 1 FROM employee_geography_mappings egm 
          WHERE egm.employee_id = daily_activities.employee_id 
            AND egm.block_id = ANY(get_auth_user_block_ids())
      )
  ))
  ```

---

### 4.3 SEC-15-03 (Medium): Export Audit Logging Bypass on Print / PDF View Path

* **Vulnerability Type:** CWE-778 (Insufficient Logging)
* **Affected Files:**  
  - `src/lib/services/exportService.ts` (lines 103–124, 139–292)
  - `src/app/reports/page.tsx` (lines 292–397)
* **Description:**  
  `ExportService.exportToCsv()` calls `logExportAudit()` which writes an immutable audit record to `system_activity_logs` via the database function `fn_audit_report_export`.  
  However, `ExportService.openPrintableView()` (triggered by the user clicking "Print / PDF View") **never calls `logExportAudit()`**. Furthermore, `exportToCsv` passes hardcoded dummy values (`authorizedRole: "EMPLOYEE"`, `requestorEmployeeId: ""`) into its internal audit context.
* **Operational Impact:**  
  A rogue user or compromised managerial account can exfiltrate entire employee rosters, salary-grade KRA metrics, and confidential attendance histories via the printable PDF view without generating a single audit trail log entry. This violates statutory data privacy standards and internal BAIF audit policy.
* **Required Remediation:**  
  1. Add audit logging invocation to `openPrintableView()`:
     ```typescript
     await logExportAudit({
       category: metadata.category,
       format: "PDF",
       filters: { dateRange: metadata.dateRange, filterSummary: metadata.filterSummary },
       authorizedRole: metadata.role,
       requestorEmployeeId: "",
     }, data.length);
     ```
  2. Dynamically pass the authenticated user's actual role and employee ID into the audit context.

---

### 4.4 DAT-15-01 (High): Row Count vs Distinct Date Inflation in Present Days Aggregation

* **Vulnerability Type:** Data Calculation / Metric Corruption
* **Affected Files:**  
  - `src/lib/services/reportService.ts` (lines 301–303)
  - `supabase/migrations/20261109000004_phase15_reports_and_analytics.sql` (lines 251–256)
* **Description:**  
  In the BAIF SSP 2.0 schema (`20261023000001_initial_schema.sql`), table `attendance_records` defines the unique key as:
  ```sql
  CONSTRAINT uq_attendance_emp_date_type UNIQUE (employee_id, attendance_date, attendance_type)
  ```
  Consequently, an employee can have multiple attendance records on a single calendar day (e.g. `MORNING_CHECKIN` and `EVENING_CHECKOUT`, or an additional `FIELD_LOCATION` punch).  
  In `reportService.ts`, present days are calculated as:
  ```typescript
  const presentDays = empAtt.filter((a: any) =>
    ["PRESENT", "LATE", "HALF_DAY"].includes(a.status)
  ).length; // <-- COUNTS ROWS, NOT DATES
  ```
  Similarly, in `fn_get_reporting_summary`:
  ```sql
  SELECT COUNT(*) INTO v_total_present_days
  FROM public.attendance_records ar
  JOIN _tmp_scoped_emps se ON ar.employee_id = se.id
  WHERE ar.attendance_date BETWEEN p_start_date AND p_end_date
    AND ar.status IN ('PRESENT', 'LATE', 'HALF_DAY'); -- <-- COUNTS ROWS
  ```
* **Operational Impact:**  
  An employee who works 20 calendar days and punches both check-in and check-out is credited with **40 present days** against a standard working-day denominator of 26 days. This inflates the attendance rate above 100% and mathematically masks genuine unexcused absences.
* **Required Remediation:**  
  1. In SQL: Count distinct employee-date combinations:
     ```sql
     SELECT COUNT(DISTINCT (ar.employee_id, ar.attendance_date)) INTO v_total_present_days ...
     ```
  2. In TypeScript: Use a Set of attendance dates:
     ```typescript
     const presentDates = new Set(
       empAtt.filter(a => ["PRESENT", "LATE", "HALF_DAY"].includes(a.status)).map(a => a.attendance_date)
     );
     const presentDays = presentDates.size;
     ```

---

### 4.5 DAT-15-02 (High): Unclipped Multi-Day Leave Request Summation across Period Boundaries

* **Vulnerability Type:** Data Calculation / Boundary Error
* **Affected Files:**  
  - `src/lib/services/reportService.ts` (lines 310–314)
  - `supabase/migrations/20261109000004_phase15_reports_and_analytics.sql` (lines 277–284)
* **Description:**  
  `ReportService.getWorkingDaysReport()` and `fn_get_reporting_summary()` query approved leave requests overlapping the reporting window using `start_date <= endDate AND end_date >= startDate`. However, they both sum `lr.total_days` directly without clipping to the window boundaries:
  ```sql
  -- Migration 24:
  SELECT COALESCE(SUM(lr.total_days), 0) INTO v_approved_leave_days
  FROM public.leave_requests lr
  JOIN _tmp_scoped_emps se ON lr.employee_id = se.id
  WHERE lr.approval_status = 'APPROVED'
    AND lr.start_date <= p_end_date
    AND lr.end_date >= p_start_date; -- Sums full multi-day request!
  ```
* **Operational Impact:**  
  If an employee took a 14-day medical leave spanning October 25 to November 7, a report generated for the period November 1 to November 30 credits the employee with the full 14 days of leave in November, rather than the 7 days that fell within November. In short reporting windows (e.g. 7-day weekly review), an overlapping 14-day leave immediately drives excused days above standard working days, distorting working-day balances.
* **Required Remediation:**  
  Clip overlapping leave requests to the reporting window intersection:
  ```sql
  SELECT COALESCE(SUM(
      GREATEST(0, LEAST(lr.end_date, p_end_date) - GREATEST(lr.start_date, p_start_date) + 1)
  ), 0) INTO v_approved_leave_days ...
  ```

---

### 4.6 DAT-15-03 (Medium): Pro-Rata Employment Period Omission in Working Days & Absence

* **Vulnerability Type:** Business Logic / Fairness Flaw
* **Affected File:** `src/lib/services/reportService.ts` (lines 255–270)
* **Description:**  
  `standardWorkingDays` is calculated as a uniform scalar across the entire employee batch by counting calendar days minus Sundays between `startDate` and `endDate`.  
  It fails to inspect employee `joining_date` or `resignation_date/exit_date`.
* **Operational Impact:**  
  If a new employee joins on November 20 in a 30-day month with 26 working days, the employee is expected to have worked 26 days. If they attend all 8 working days from Nov 20 to Nov 30, the algorithm calculates:
  $$\text{Unexcused Absence} = 26 - 8 = 18 \text{ days}$$
  The new joiner is penalized with 18 days of "unexcused absence" for dates prior to their employment. Similarly, employees who resigned mid-month are penalized for days after their exit.
* **Required Remediation:**  
  For each employee, compute effective start and end dates by intersecting `[startDate, endDate]` with `[emp.joining_date, emp.exit_date ?? endDate]` before evaluating working days and absence.

---

### 4.7 PERF-15-01 (High): PostgREST 1,000-Row Default Batch Truncation Risk on Unpaginated Subqueries

* **Vulnerability Type:** CWE-770 (Allocation of Resources Without Limits / Silent Truncation)
* **Affected File:** `src/lib/services/reportService.ts` (lines 273–296, 405–418)
* **Description:**  
  In `getWorkingDaysReport()` and `getLeaveUtilisationReport()`, after fetching a paginated batch of employees, child tables are queried using `.in("employee_id", empIds)` without pagination:
  ```typescript
  // src/lib/services/reportService.ts (line 405)
  const { data: ledgerEntries } = await (supabase as any)
    .from("leave_ledger")
    .select("employee_id, leave_type_id, transaction_type, days, created_at")
    .in("employee_id", empIds);
  ```
* **Operational Impact:**  
  Supabase PostgREST instances enforce a server-side maximum limit of **1,000 rows** (`max_rows = 1000`) per request by default.  
  In an active organization where 25 employees have monthly allocations, leaves, adjustments, and carry-forwards across 12–24 months, the total ledger rows for 25 employees easily exceed 1,000 rows (e.g. 25 employees $\times$ 4 leave types $\times$ 15 transactions = 1,500 rows).  
  PostgREST silently truncates the query at row 1,000 without returning an error. Consequently, older `ALLOCATION` entries are dropped, causing `openingBalance` to calculate incorrectly, leading to corrupted closing balances in executive reports.
* **Required Remediation:**  
  Move multi-row aggregations from client-side memory into dedicated server-side PostgreSQL RPC functions (`fn_get_working_days_report` and `fn_get_leave_utilisation_report`) where calculations execute natively inside the database engine without PostgREST row limits.

---

### 4.8 DAT-15-04 (Low/Medium): Leave Utilisation Pagination Item Count Discrepancy

* **Vulnerability Type:** UI / Pagination Contract Violation
* **Affected File:** `src/lib/services/reportService.ts` (lines 374–382, 475–482)
* **Description:**  
  `ReportService.getLeaveUtilisationReport()` applies pagination bounds `range(from, to)` to the `employees` query (retrieving 25 employees). It then iterates through all leave types ($N \approx 4$) for each employee, creating $25 \times 4 = 100$ items.  
  The function returns `{ items: [100 items], totalCount: empCount * 4, pageSize: 25 }`.
* **Operational Impact:**  
  The calling UI component (`ReportsPage`) receives 100 items on a page configured for a page size of 25. The table displays 100 rows, but page controls show page 1 of $X$, breaking UI layout predictability.
* **Required Remediation:**  
  Either paginate the flattened employee-leave-type pairs directly in SQL or format the UI output to display one row per employee with nested leave columns.

---

## 5. Multi-Role Authorization & Scoping Audit

The 7 application account types were audited against Phase 15 reporting and export paths:

| Account Role | Executive Summary (`fn_get_reporting_summary`) | Detail Reports (`ReportService`) | Export / Print Security | Audit Verdict |
|---|---|---|---|---|
| **SUPER_ADMIN** | Organization-wide; all districts and projects. | Unrestricted access across all 7 domains. | Full CSV/Print access; audit logged. | **CONFORMANT** |
| **MIS_MANAGER** | Organization-wide; all districts and projects. | Unrestricted read across all 7 domains. | Full CSV/Print access; audit logged. | **CONFORMANT** |
| **PROGRAMME_MANAGER** | Scoped strictly to assigned `project_id` via `employee_project_mappings`. | Table queries filter by project. | Scoped to assigned project data. | **CONFORMANT** |
| **STATE_MANAGER** | Scoped to all districts within Gujarat state. | Table queries cover state districts. | State-wide data access. | **CONFORMANT** |
| **DISTRICT_MANAGER** | Scoped to assigned district(s) via `home_district_id` and `employee_geography_mappings`. | Divergence: Table RLS omits mapping join for attendance/activities. | Summary and detail row mismatch. | **DEFICIENT (SEC-15-02)** |
| **BLOCK_MANAGER** | Scoped to assigned block(s) via `employee_geography_mappings`. | Divergence: Table RLS strictly requires `reporting_manager_id`. | Summary displays rows table hides. | **DEFICIENT (SEC-15-02)** |
| **EMPLOYEE** | Strictly clamped to self (`v_effective_emp_id := v_caller_emp_id`). | Queries restricted to `employee_id = get_auth_employee_id()`. | Can only export self records. | **CONFORMANT** |

---

## 6. Export Security & Formula Injection Defense Audit

### 6.1 Formula Injection (CWE-1236) Defense
`ExportService.sanitizeForSpreadsheet` was inspected:
- **Trigger Characters Covered:** `=`, `+`, `-`, `@`, `\t`, `\r`.
- **Leading Whitespace Trimming:** The implementation uses `.trimStart()` to detect formulas preceded by spaces (e.g. `"   =1+1"` is correctly neutralized to `"   '=1+1"`).
- **RFC 4180 CSV Formatting:** Quotes, commas, and line breaks are wrapped in double quotes and escaped (`""`).
- **UTF-8 BOM:** Emits `\uFEFF` as the leading byte sequence, ensuring proper character rendering in Microsoft Excel for Indic names and characters.
- **Verdict:** **CONFORMANT & SECURE**.

### 6.2 Data Minimization & PII Protection
Exported files and printable views exclude internal technical identifiers:
- Internal database UUIDs (`id`, `user_id`, foreign keys) are omitted from export headers and columns.
- Only official business identifiers (`employee_code`, `ticket_no`, project codes) are displayed.
- Password hashes, session tokens, and biometric payloads are completely absent from export schemas.
- **Verdict:** **CONFORMANT**.

---

## 7. Performance & Database Scalability Evaluation

### 7.1 Compound & Covering Indexes
Migration 24 introduced compound indexes across all major reporting tables:
- `idx_attendance_records_emp_date ON attendance_records(employee_id, attendance_date DESC)`
- `idx_attendance_records_date_status ON attendance_records(attendance_date, status)`
- `idx_daily_activities_emp_date ON daily_activities(employee_id, activity_date DESC)`
- `idx_daily_activities_project_date ON daily_activities(project_id, activity_date)`
- `idx_leave_requests_emp_dates ON leave_requests(employee_id, start_date, end_date, approval_status)`
- `idx_leave_ledger_emp_type_date ON leave_ledger(employee_id, leave_type_id, created_at DESC)`
- `idx_tour_plans_emp_dates ON tour_plans(employee_id, start_date, end_date, approval_status)`

These indexes provide full index-scan coverage for date-range and employee-scoped queries, preventing table scans.

### 7.2 Database Summary RPC (`fn_get_reporting_summary`)
The summary function utilizes a session-bounded temporary table (`_tmp_scoped_emps ON COMMIT DROP`) to isolate the authorized employee list before aggregating metrics. This ensures predictable $O(N)$ execution time where $N$ is the number of scoped employees.

---

## 8. Summary of Identified Findings

| ID | Severity | Category | Description | Target Remediation |
|---|---|---|---|---|
| **SEC-15-01** | **High** | Injection (CWE-79) | Stored XSS in printable report / PDF view via unescaped string interpolation into `document.write`. | Escape all HTML entities in `openPrintableView`. |
| **SEC-15-02** | **High** | Authorization (CWE-285) | RLS policies on `daily_activities`, `attendance_records`, and `tour_plans` diverge from `fn_get_reporting_summary` for Block/District Managers. | Align table RLS policies with `employee_geography_mappings`. |
| **SEC-15-03** | **Medium** | Auditing (CWE-778) | Printable / PDF view exports bypass `fn_audit_report_export` logging; dummy role passed in CSV export. | Add audit logging to `openPrintableView` with dynamic context. |
| **DAT-15-01** | **High** | Data Accuracy | Present days counts attendance rows rather than distinct dates, causing multi-punch day inflation. | Use `COUNT(DISTINCT attendance_date)` in SQL and Set in TypeScript. |
| **DAT-15-02** | **High** | Data Accuracy | Overlapping multi-day leaves are summed without clipping to reporting window start/end dates. | Intersect and clip leave dates to period bounds. |
| **DAT-15-03** | **Medium** | Business Logic | Working days calculation omits joining/exit dates, unfairly penalizing mid-period joiners with absence. | Intersect reporting window with employee active dates. |
| **PERF-15-01** | **High** | Scalability / Truncation | Unpaginated `.in("employee_id", empIds)` queries hit PostgREST 1,000-row ceiling, silently corrupting balances. | Implement server-side aggregation RPCs for working days and leave ledger. |
| **DAT-15-04** | **Low/Med** | UI Contract | Leave utilisation endpoint emits $25 \times 4 = 100$ items for a requested page size of 25. | Align pagination bounds to output item rows. |

---

## 9. Formal Acceptance Decision & Phase 16 Gate

### 9.1 Phase 16 Development Gate: **CONDITIONAL GO**
* Scaffolding, architecture design, and local implementation of Phase 16 may proceed locally.
* Development of Phase 16 must not alter or bypass the reporting models established in Phase 15.

### 9.2 Production Deployment Gate: **STRICTLY GATED (BLOCKED)**
* Deployment of Phase 15 to production or cloud-hosted environments is **strictly blocked** until Phase 15.1 remediation is completed and independently re-audited.
* The required remediation roadmap is codified in [`docs/phase-15.1-readiness-gate.md`](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/phase-15.1-readiness-gate.md).

