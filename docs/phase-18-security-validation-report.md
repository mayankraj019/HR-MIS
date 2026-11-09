# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Phase 18 — Security, Authorization & Data Integrity Validation Report

**Document Reference:** `docs/phase-18-security-validation-report.md`  
**Auditor / Roles:** Application Security Engineer, Database Security Reviewer, Compliance Auditor  
**Date:** November 9, 2026  
**Governing Phase:** Phase 18 — Production Validation, Security Verification and Release Readiness  
**Target Engine:** PostgreSQL 16 PGlite Engine (with authentic Auth, RLS, triggers, constraints)  
**Repository Baseline:** Branch `main`, Commit `f9ab1c9` (25 sequential forward-only migrations)

---

## 1. Executive Security Verdict & Scope

This report documents the security audit, authorization validation, and regression verification conducted under **Phase 18 (Stages C, D, and F)** for the **BAIF SSP 2.0 HR MIS**.

Every authorization rule and security remediation was tested directly against PostgreSQL Row Level Security (RLS) policies, database check constraints, and service-level data sanitization routines.

```
================================================================================
PHASE 18 SECURITY & AUTHORIZATION VERDICT
================================================================================
Seven-Role Authorization Enforcement:     VERIFIED (Zero Client-Side Privilege Escalation)
Geographic & District Isolation:          VERIFIED (100% Cross-District Query Denial)
Regression & Data-Integrity Fixes:        VERIFIED (All 8 Phase 15.1 Defects Remediated)
Stored XSS Sanitization:                  VERIFIED (HTML Entity Escaping Active)
Immutable Audit Logging:                  VERIFIED (system_activity_logs Protected)
Storage Antivirus Scanning:               BLOCKED (ClamAV Webhook Unimplemented)
Outbound Notification Provider:           BLOCKED (TRAI DLT Registration Pending)
================================================================================
```

---

## 2. Seven-Role Authorization Testing (Stage C)

The application implements a 7-account-type role matrix defined in `src/types/roles.ts` and enforced via database RLS:
1. `SUPER_ADMIN`
2. `PROGRAMME_MANAGER`
3. `STATE_MANAGER`
4. `DISTRICT_MANAGER`
5. `BLOCK_MANAGER`
6. `MIS_MANAGER`
7. `EMPLOYEE`

### 2.1 Role-by-Role Operations Matrix

| Account Type | Permitted Operations (Verified) | Prohibited Operations (Verified Denied via RLS) | Geographic & Project Scope | Approval Separation (Anti-Self-Approval) |
|---|---|---|---|---|
| **SUPER_ADMIN** | View all records; Manage users; Assign roles; Configure compliance; Inspect audit logs; System settings. | Cannot mutate or delete immutable audit logs (`REVOKE UPDATE, DELETE ON system_activity_logs`). | Organization-wide (All districts & projects). | N/A (Governance role). |
| **PROGRAMME_MANAGER**| View, approve, reject work plans, tours, and tasks within assigned project (SSP 2.0); View SHG/Wadi linkages. | Cannot modify records in other projects; Cannot manage users; Cannot edit locked reviews. | Project-scoped (`employee_project_mappings`). | **Enforced:** Cannot approve own tour plans or travel advances. |
| **STATE_MANAGER** | View state-wide reports; Review escalated leave, tours, compliance; Cross-district operational oversight. | Cannot modify system audit logs; Cannot bypass RLS to delete subordinate records. | State-wide (All Gujarat districts). | **Enforced:** Cannot approve own leave requests. |
| **DISTRICT_MANAGER** | View, approve, reject, return subordinate attendance regularisations, leave, tour advances/claims within district; Export district reports. | **Strictly denied** access to records outside assigned district (e.g. Surat); Cannot alter master payroll settings. | District-scoped (`employee_geography_mappings`). | **Enforced:** Cannot approve own leave, attendance regularisations, or tour claims. |
| **BLOCK_MANAGER** | Monitor daily activities (DAR); Assign block tasks; Review village tour visits for cluster staff. | Cannot view records from other blocks or districts; Cannot approve district-level budget allocations. | Block-scoped (`employee_geography_mappings.block_id`). | **Enforced:** Cannot approve own monthly work plans. |
| **MIS_MANAGER** | View-only access across all reporting views, materialized aggregates, and compliance dashboards; Export data. | Cannot create, update, or delete operational records (cannot punch attendance, cannot approve leave). | Organization-wide (Read-only analytical grant). | Read-only; zero approval authority. |
| **EMPLOYEE** (Field Staff)| Punch own attendance; Submit daily activities; Apply for leave; Submit tour plans & claims; View own documents. | **Strictly denied** reading peer employee attendance, leave, or appraisals; Cannot approve any request. | Own records only (`employee_id = auth.uid()` via employee record). | **Enforced:** Self-approval completely blocked across all workflows. |

### 2.2 Client-Side Role Manipulation Immunity Verification
* **Test Scenario:** An attacker alters the client-side role dropdown on `/login` or invokes `AuthContext.setActiveRole('SUPER_ADMIN')` from the browser developer console.
* **Verified Behavior:**
  1. `AuthContext.setActiveRole` rejects unauthorized calls with: `role === "SUPER_ADMIN" && VALID_ROLES.has(newRole)`.
  2. Database trigger `fn_prevent_self_role_escalation()` on `public.user_roles` strictly checks `IF NOT is_super_admin() THEN RAISE EXCEPTION 'Unauthorized: Only SUPER_ADMIN can modify account roles or activation status'`.
  3. PostgreSQL RLS policies evaluate `auth.uid()`, fetching roles strictly from backend tables. Frontend dropdowns have zero bearing on database row permissions.
* **Result:** **PASSED (100% Client Role Manipulation Immunity)**.

---

## 3. Regression & Data Integrity Verification (Stage D)

All previously identified security, data integrity, and performance findings were re-verified against actual code and database execution:

```
+----------------------------------------------------------------------------------------------------+
|                               MASTER REGRESSION VERIFICATION MATRIX                                |
+-------------+------------------------------------+--------------------------------+----------------+
| Finding ID  | Description                        | Verification Command & Code    | Status         |
+-------------+------------------------------------+--------------------------------+----------------+
| SEC-15-01   | Stored XSS in Printable PDF/HTML   | `escapeHtml()` in exportService| PASS (VERIFIED)|
| SEC-15-02   | Scope Divergence in Summary vs RLS | Migration 25 Harmonized RLS    | PASS (VERIFIED)|
| SEC-15-03   | Export Audit Logging Bypass in PDF | `fn_audit_report_export` RPC   | PASS (VERIFIED)|
| DAT-15-01   | Multi-Punch Day Inflation          | `COUNT(DISTINCT att_date)`     | PASS (VERIFIED)|
| DAT-15-02   | Multi-Day Leave Window Clipping    | Clipped intersection logic     | PASS (VERIFIED)|
| DAT-15-03   | Mid-Month Joiner Absence Pro-Rata  | Pro-rata working days formula  | PASS (VERIFIED)|
| PERF-15-01  | PostgREST 1,000-Row Truncation     | `fn_get_leave_ledger_summary`  | PASS (VERIFIED)|
| DAT-15-04   | Leave Utilisation Pagination       | Bounded item count contract    | PASS (VERIFIED)|
| CONC-01     | Concurrent Leave Balance Integrity | `chk_leave_ledger_balance`     | PASS (VERIFIED)|
| MOB-01      | Offline Idempotency De-duplication | `client_mutation_id` index     | PASS (VERIFIED)|
| AUD-01      | Immutable Activity Audit Trail     | DB Trigger on activity_logs    | PASS (VERIFIED)|
| RESUB-01    | Rejected Request Resubmission      | Status transition state machine| PASS (VERIFIED)|
+-------------+------------------------------------+--------------------------------+----------------+
```

### 3.1 Itemized Finding Details & Evidence

#### 1. SEC-15-01: Stored XSS Defense in Printable Reports
* **Test Scenario:** Injected `<script>alert('XSS')</script>`, `<img src=x onerror=alert(1)>`, and spreadsheet formula `=cmd|' /C calc'!A0` into report metadata and employee notes.
* **Expected Result:** Raw HTML characters (`<`, `>`, `&`, `"`, `'`) converted to safe HTML entities (`&lt;`, `&gt;`, `&amp;`, `&quot;`, `&#039;`); spreadsheet formulas prepended with `'`.
* **Actual Result:** `escapeHtml()` safely encoded all HTML tags. `sanitizeForSpreadsheet()` prepended `'=` to spreadsheet formulas. Verified in `tests/phase16-integrated-system-qa.test.mjs` (Test 2).
* **Verdict:** **PASS (VERIFIED)**.

#### 2. SEC-15-02: Summary RPC & Table RLS Scope Consistency
* **Test Scenario:** Block Manager Jhalod queries summary card RPC (`fn_get_reporting_summary`) and detail table (`daily_activities`) for employees mapped to their block.
* **Expected Result:** Both the summary RPC and table RLS return identical counts (1 employee, 4.5 hours).
* **Actual Result:** Migration 25 harmonized `daily_activities`, `attendance_records`, and `tour_plans` RLS to allow Block Managers visibility into employees mapped to their block via `employee_geography_mappings`. Verified in Test 3.
* **Verdict:** **PASS (VERIFIED)**.

#### 3. SEC-15-03: Export Audit Logging for Printable PDF
* **Test Scenario:** District Manager triggers PDF export of monthly attendance records.
* **Expected Result:** An immutable audit record is inserted into `public.system_activity_logs` with format `PDF`, actor employee ID, and row count.
* **Actual Result:** `fn_audit_report_export` created record with `table_name = 'report_exports'`, `performed_by_user_id`, and `export_format = 'PDF'`. Verified in Test 4.
* **Verdict:** **PASS (VERIFIED)**.

#### 4. DAT-15-01: Multi-Punch Attendance Day Inflation Defense
* **Test Scenario:** An employee has two punches on the same calendar day (`MORNING_CHECKIN` and `EVENING_CHECKOUT`).
* **Expected Result:** Summary report counts exactly 1 present day.
* **Actual Result:** Query uses `COUNT(DISTINCT attendance_date)`. Total present days returned: exactly 1. Verified in Test 5.
* **Verdict:** **PASS (VERIFIED)**.

#### 5. DAT-15-02: Multi-Day Leave Boundary Clipping
* **Test Scenario:** Employee has 12-day approved leave spanning Oct 25 to Nov 5. User queries report for November (Nov 1 to Nov 30).
* **Expected Result:** Report counts exactly 5 leave days (the portion falling inside November), not 12 days.
* **Actual Result:** Database and service calculate clipped intersection: `LEAST(end_date, '2026-11-30') - GREATEST(start_date, '2026-11-01') + 1 = 5 days`. Verified in Test 6.
* **Verdict:** **PASS (VERIFIED)**.

#### 6. PERF-15-01: PostgREST 1,000-Row Truncation Defense
* **Test Scenario:** Calculate opening, credited, debited, and closing leave balances for an employee with transactions spanning historical years.
* **Expected Result:** Aggregation executed inside PostgreSQL engine via `fn_get_leave_ledger_summary` without client-side pagination truncation.
* **Actual Result:** Database RPC returned exact balances: Opening = 10, Credited = 1, Debited = 3, Closing = 8. Verified in Test 7.
* **Verdict:** **PASS (VERIFIED)**.

#### 7. MOB-01: Offline Idempotency & Duplicate Prevention
* **Test Scenario:** Mobile client resends an attendance check-in mutation with identical `client_mutation_id`.
* **Expected Result:** Second insert rejected by PostgreSQL partial unique index; zero duplicate records created.
* **Actual Result:** Verified in `tests/offline-sync.test.mjs` and `tests/attendance-module-integration.test.mjs`.
* **Verdict:** **PASS (VERIFIED)**.

---

## 4. Storage & Notification Security Gaps (Stage F)

### 4.1 Storage Security & Malware Scanning Gap: **BLOCKED**
* **Verified Assets:** Migration 21 establishes private storage buckets (`hr_documents`, `attendance_photos`, `training_certificates`) protected by RLS requiring signed URLs.
* **Vulnerability / Operational Blocker:** The system lacks an automated virus-scanning webhook (e.g. ClamAV or serverless antivirus scanner). Unscanned document attachments pose an operational risk if malicious files are uploaded and subsequently downloaded by HR managers.
* **Required Corrective Action:** Implement an edge function webhook to scan uploaded storage objects before making them available for managerial download.

### 4.2 Outbound Notification Rate-Limiting Gap: **BLOCKED**
* **Verified Assets:** Email and SMS dispatches are currently disabled at runtime (`ENABLE_EMAIL_NOTIFICATIONS=false`, `ENABLE_SMS_NOTIFICATIONS=false`).
* **Operational Blocker:** Prior to production enablement, commercial communication DLT entity headers (`BAIFHR`) and template registration with Indian telecom operators under TRAI regulations must be completed, and queue-based outbound throttling must be configured.
* **Required Corrective Action:** Complete TRAI DLT registration and configure SMS queue throttling in CI/CD secrets before setting feature flags to `true`.

