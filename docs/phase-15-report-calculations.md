# Phase 15 — Report Calculations, Metric Specifications & Formulas

**Project:** BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS  
**Module:** Phase 15 — Reporting, Analytics, Data Exports & Executive Dashboards  
**Date:** November 2026  
**Status:** IMPLEMENTED & EMPIRICALLY VERIFIED  

---

## 1. Overview & Core Mathematical Principles

Phase 15 provides an authoritative, role-scoped reporting and analytics subsystem across seven distinct operational and human resource domains:
1. **Daily Activities & DAR** (`daily_activities`, `projects`, `employees`)
2. **Attendance & Punctuality** (`attendance_records`, `attendance_regularisations`)
3. **Working Days & Absence Reconciliation** (`attendance_records`, `leave_requests`, `tour_plans`)
4. **Leave Utilisation & Balances** (`leave_ledger`, `leave_requests`, `leave_types`)
5. **Tours & Field Movement** (`tour_plans`, `tour_reports`)
6. **Capacity Building & Training** (`trainings`, `training_nominations`, `training_participations`)
7. **Performance & KRA Reviews** (`employee_kras`, `performance_periods`, `performance_reviews`, `kra_review_items`)

All calculations adhere to the following core tenets:
- **Zero Double-Counting:** Aggregations across entities (e.g. DAR hours or field visits) are strictly de-duplicated at the row and primary key level.
- **Authoritative Ledger Accounting:** Leave balances are never derived from transient client states; they are calculated exclusively from signed transaction entries in `leave_ledger`.
- **Bounded Result Sets & Determinisim:** Pagination defaults to 25 items per page and is hard-capped at 100 items per page with deterministic sorting (`created_at DESC` or primary date field).
- **Formula Injection Neutralization:** Cell values starting with dangerous spreadsheet prefix characters (`=`, `+`, `-`, `@`, `\t`, `\r`) are automatically escaped with a leading single quote (`'`) to protect exported CSV and spreadsheet consumers.

---

## 2. Domain-by-Domain Calculation Specifications

### 2.1 Daily Activities & DAR Reporting

* **Source Tables:** `public.daily_activities` (primary), `public.projects`, `public.employees`.
* **Primary Metric Formulas:**
  * **Total DAR Hours:** $\sum_{i=1}^{n} \text{duration\_hours}_i$ for activities where $\text{activity\_date} \in [\text{startDate}, \text{endDate}]$.
  * **Total DAR Entries:** $\text{COUNT}(\text{daily\_activities.id})$.
  * **Average Hours per Entry:** $\frac{\text{Total DAR Hours}}{\text{Total DAR Entries}}$.
* **Inclusion / Exclusion Rules:**
  * Only records belonging to active employees within the caller's geographic and project scope are included.
  * Invariant: $\text{duration\_hours} \in (0, 24]$.
* **Double-Counting Defense:**
  * Daily activities associated with meetings or field visits are treated as discrete activity logs. Queries perform direct table scans without multi-table cross-joins that could multiply row counts.

---

### 2.2 Attendance & Punctuality Reporting

* **Source Tables:** `public.attendance_records` (primary), `public.attendance_regularisations`, `public.employees`.
* **Primary Metric Formulas:**
  * **Present Day Count:** $\text{COUNT}(\text{attendance\_records.id})$ where $\text{status} \in (\text{'PRESENT'}, \text{'LATE'}, \text{'HALF\_DAY'})$.
  * **Late Punch Count:** $\text{COUNT}(\text{attendance\_records.id})$ where $\text{status} = \text{'LATE'}$.
  * **Regularised Count:** $\text{COUNT}(\text{attendance\_records.id})$ where $\text{is\_regularised} = \text{TRUE}$.
  * **Geofence Compliance Rate (%):**  
    $$\text{GeofenceRate} = \left(\frac{\text{COUNT}(\text{is\_within\_geofence} = \text{TRUE})}{\text{Total Attendance Punches}}\right) \times 100$$
* **Regularisation Reconciliation:**
  * Regularisations are reconciled against attendance records via `attendance_record_id` and employee-date linkage.
  * If an attendance regularisation is in `SUBMITTED` state, the report indicates `Pending Manager Approval`. When transitioned to `APPROVED`, the underlying attendance status reflects `PRESENT` with `is_regularised = TRUE`.

---

### 2.3 Working Days & Absence Reconciliation

* **Source Tables:** `public.employees`, `public.attendance_records`, `public.leave_requests`, `public.tour_plans`.
* **Primary Metric Formulas:**
  * **Calendar Days ($C$):** $\text{endDate} - \text{startDate} + 1$.
  * **Sundays / Weekly Offs ($S$):** $\text{COUNT}(\text{calendar date is Sunday})$ within $[\text{startDate}, \text{endDate}]$.
  * **Standard Working Days ($W$):** $\max(1, C - S)$.
  * **Present Days ($P$):** Count of attendance punches with $\text{status} \in (\text{'PRESENT'}, \text{'LATE'}, \text{'HALF\_DAY'})$.
  * **Approved Leave Days ($L$):** Sum of `total_days` from `leave_requests` where $\text{approval\_status} = \text{'APPROVED'}$ overlapping the reporting window.
  * **Approved Tour Days ($T$):** Sum of duration days from `tour_plans` where $\text{approval\_status} = \text{'APPROVED'}$ overlapping the reporting window.
  * **Excused Days ($E$):** $P + L + T$.
  * **Unexcused Absence Days ($A$):** $\max(0, W - E)$.
  * **Attendance Rate (%):**
    $$\text{AttendanceRatePercent} = \min\left(100.0, \text{ROUND}\left(\frac{P}{W} \times 100, 1\right)\right)$$
* **Example Calculation:**
  * Reporting Window: November 2, 2026 (Mon) to November 7, 2026 (Sat) = 6 calendar days.
  * Sundays: 0. Standard Working Days: 6.
  * Present: 2 days. Approved Leave: 1 day. Approved Tour: 1 day.
  * Excused Days: $2 + 1 + 1 = 4$.
  * Unexcused Absence: $6 - 4 = 2$ days.
  * Attendance Rate: $\frac{2}{6} \times 100 = 33.3\%$.

---

### 2.4 Leave Utilisation & Balances (Authoritative Ledger)

* **Source Tables:** `public.leave_ledger` (authoritative), `public.leave_types`, `public.leave_requests`, `public.employees`.
* **Primary Metric Formulas:**
  * **Opening Balance:**
    $$\text{Opening} = \sum_{\substack{\text{txn} < \text{startDate} \\ \text{type} \in (\text{ALLOCATION}, \text{CREDIT})}} \text{days} - \sum_{\substack{\text{txn} < \text{startDate} \\ \text{type} = \text{DEBIT}}} \text{days}$$
  * **Credited Days:**
    $$\text{Credited} = \sum_{\substack{\text{startDate} \le \text{txn} \le \text{endDate} \\ \text{type} \in (\text{ALLOCATION}, \text{CREDIT})}} \text{days}$$
  * **Debited Days:**
    $$\text{Debited} = \sum_{\substack{\text{startDate} \le \text{txn} \le \text{endDate} \\ \text{type} = \text{DEBIT}}} \text{days}$$
  * **Pending Requests:**
    $$\text{Pending} = \sum_{\substack{\text{requests overlapping window} \\ \text{approval\_status} = \text{'SUBMITTED'}}} \text{total\_days}$$
  * **Closing Balance:**
    $$\text{Closing} = \text{Opening} + \text{Credited} - \text{Debited}$$
* **Mathematical Invariant:**
  $$\text{Closing Balance} \equiv \text{Opening Balance} + \text{Credited Days} - \text{Debited Days}$$
  * Invariant is verified in integration tests down to single-decimal precision.

---

### 2.5 Tours & Field Movement Reporting

* **Source Tables:** `public.tour_plans` (planned movement), `public.tour_reports` (actual movement & expenses), `public.employees`.
* **Primary Metric Formulas:**
  * **Planned Duration (Days):** $\text{endDate} - \text{startDate} + 1$.
  * **Execution Rate (%):** $\frac{\text{Approved Tours with Tour Reports}}{\text{Total Approved Tour Plans}} \times 100$.
  * **Total Claimed Expenses (INR):** $\sum \text{total\_expenses\_claimed}$.
* **Reconciliation Rules:**
  * Distinguishes planned destination and itinerary from actual places visited and activities summary.
  * Enforces Workflow 4 rule: claims exceeding ₹500 require receipt photo evidence and itemized category breakdown (`TRAVEL`, `LODGING`, `FOOD`, `INCIDENTAL`, `OTHER`).

---

### 2.6 Capacity Building & Training Reporting

* **Source Tables:** `public.trainings`, `public.training_nominations`, `public.training_participations`, `public.employees`.
* **Primary Metric Formulas:**
  * **Total Nominations:** $\text{COUNT}(\text{training\_nominations.id})$.
  * **Nomination Conversion Rate (%):** $\frac{\text{Nominations with status 'ATTENDED'}}{\text{Total Nominations}} \times 100$.
  * **Participation Attendance Rate (%):** $\frac{\text{Participations with attendance 'PRESENT'}}{\text{Total Participations}} \times 100$.
  * **Certification Rate (%):** $\frac{\text{Participations with non-null certificate\_storage\_path}}{\text{Total Participations with 'PRESENT'}} \times 100$.
* **Separation of Duties:**
  * Nominations are managed by supervisors/managers (`training_nominations`).
  * Attendance verification, grading, and certificate uploads are independently recorded (`training_participations`).

---

### 2.7 Performance & KRA Reviews Reporting

* **Source Tables:** `public.employee_kras`, `public.performance_periods`, `public.performance_reviews`, `public.kra_review_items`, `public.employees`.
* **Primary Metric Formulas:**
  * **Total KRA Weightage (%):** $\sum \text{weightage}$ (must equal 100% per employee per period).
  * **Achievement vs Target:** Ratio of actual quantifiable delivery vs target metric.
  * **Separation of Duties Invariant:** Employee self-assessment (`employee_achievement`) is distinct from manager score and manager review remarks (`manager_assessment`, `manager_rating`).

---

## 3. Executive Dashboard Aggregation Summary (`fn_get_reporting_summary`)

The PostgreSQL server-side function `fn_get_reporting_summary(p_start_date, p_end_date, p_project_id, p_district_id, p_block_id, p_employee_id)` computes high-performance bounded aggregates:

| Metric Key | Definition | Source Expression |
|---|---|---|
| `activeStaffCount` | Count of active staff in caller's scope | `COUNT(DISTINCT e.id) FROM _tmp_scoped_emps` |
| `attendanceRatePercent` | Overall staff attendance rate | `(Present Days / Total Attendance Punches) * 100` |
| `totalPresentDays` | Attendance punches with PRESENT/LATE | `COUNT(*) FROM attendance_records WHERE status IN ('PRESENT', 'LATE')` |
| `totalFieldVisits` | Distinct field visits conducted | `COUNT(*) FROM field_visits` |
| `totalDarHours` | Cumulative hours logged in DAR | `COALESCE(SUM(duration_hours), 0) FROM daily_activities` |
| `totalDarEntries` | Total DAR logs submitted | `COUNT(*) FROM daily_activities` |
| `approvedLeaveDays` | Approved leaves overlapping window | `COALESCE(SUM(total_days), 0) FROM leave_requests WHERE status = 'APPROVED'` |
| `completedToursCount` | Approved tour plans overlapping window | `COUNT(*) FROM tour_plans WHERE status = 'APPROVED'` |
| `pendingRegularisationsCount` | Regularisations requiring review | `COUNT(*) FROM attendance_regularisations WHERE status = 'SUBMITTED'` |
| `pendingLeavesCount` | Leave applications requiring review | `COUNT(*) FROM leave_requests WHERE status = 'SUBMITTED'` |
| `activeComplianceRatePercent` | Ratio of compliant evaluations | `(Compliant Evals / Total Active Current Evals) * 100` |

---

## 4. Export Formula Injection Defense (CWE-1236)

To protect spreadsheets opening exported CSV / Excel files from executing arbitrary macros or commands via DDE (Dynamic Data Exchange):
* **Dangerous Prefix Characters:** `=`, `+`, `-`, `@`, `\t`, `\r`
* **Rule:** If `value.trimStart()` begins with any of these characters, the export service prepends a single apostrophe (`'`):
  ```
  "=cmd|'/C calc'!A0"    =>    "'=cmd|'/C calc'!A0"
  "+12345678"            =>    "'+12345678"
  "@SUM(A1:A10)"         =>    "'@SUM(A1:A10)"
  "   =2*3"              =>    "'   =2*3"
  ```
* **RFC 4180 Escaping:** Cells containing quotes (`"`), commas (`,`), or newlines (`\n`) are enclosed in double quotes, with internal quotes doubled (`""`).
* **UTF-8 Byte Order Mark:** The CSV string is prefixed with `\uFEFF` to instruct Microsoft Excel and LibreOffice Calc to parse text as UTF-8 Unicode, preventing character corruption.

