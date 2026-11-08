# Phase 15 — Policy Decisions & Operational Dependencies

**Project:** BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS  
**Module:** Phase 15 — Reporting, Analytics, Data Exports & Executive Dashboards  
**Date:** November 2026  
**Status:** APPROVED & CODIFIED  

---

## 1. Purpose & Scope

This document details the policy decisions, operational definitions, boundary rules, and administrative contracts established for Phase 15 Reporting, Analytics, and Data Exports within the BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS.

These decisions balance statutory HR compliance, BAIF foundation field practices in Gujarat tribal blocks (e.g. Dahod), performance tracking rigor, and software system determinism.

---

## 2. Policy Decisions Matrix

### 2.1 Calendar Days vs. Standard Working Days

* **Context:** Field operations run on a standard 6-day work week (Monday through Saturday). Sundays are designated as weekly rest days.
* **Policy Decision:**
  * **Total Calendar Days ($C$):** Measured as the inclusive difference between end date and start date:
    $$C = \text{endDate} - \text{startDate} + 1$$
  * **Weekly Offs ($S$):** Calculated strictly as the count of Sundays within the reporting window.
  * **Standard Working Days ($W$):** Defined as $W = \max(1, C - S)$.
  * **Statutory / Gazetted Holidays:** In the absence of an active organizational holiday master table, gazetted holidays are currently counted within standard working days unless explicitly regularised or booked under institutional off. Once Phase 16 or administrative holiday calendars are configured, holidays will be deducted from $W$.
* **Rationale:** Provides consistent and deterministic working-day denominators across all monthly and quarterly reporting windows without unpredictable variance between project districts.

---

### 2.2 Unexcused Absence vs. Approved Leave & Tours

* **Context:** Field staff frequently travel to remote villages, conduct community visits, or attend state-level training programs where standard office biometric/GPS check-ins are not feasible.
* **Policy Decision:**
  * An employee day is classified as **Excused** if ANY of the following conditions are met:
    1. Valid attendance record with status `PRESENT`, `LATE`, or `HALF_DAY`.
    2. Approved attendance regularisation (`status = 'APPROVED'`).
    3. Approved leave request (`approval_status = 'APPROVED'`).
    4. Approved tour plan (`approval_status = 'APPROVED'`).
  * **Unexcused Absence:** Calculated as:
    $$\text{UnexcusedAbsence} = \max(0, \text{StandardWorkingDays} - (\text{PresentDays} + \text{ApprovedLeaveDays} + \text{ApprovedTourDays}))$$
* **Boundary Invariant:** Excused days are capped at standard working days so that employees cannot generate negative absence or artificial attendance rates exceeding 100%.

---

### 2.3 Leave Utilisation Ledger as Authoritative Single Source of Truth

* **Context:** Leave balances can become corrupted if updated concurrently via client-side counter increments or cached balance fields.
* **Policy Decision:**
  * **Invariant:** `public.leave_ledger` is the exclusive, authoritative source of truth for all leave accounting.
  * **Transaction Types:**
    * `ALLOCATION`: Annual or periodic quota credited at the beginning of the year/period (positive).
    * `CREDIT`: Manual or earned adjustments granted by HR/Super Admin (positive).
    * `DEBIT`: Consumed leave days deducted upon manager approval of `leave_requests` (negative).
    * `EXPIRY`: Unused leave lapsed at period end (negative).
  * **Balance Equation:**
    $$\text{Closing Balance} = \text{Opening Balance} + \text{Credited Days} - \text{Debited Days}$$
* **Audit Trail:** Every ledger mutation is backed by foreign-key references to employee, leave type, and audit attribution.

---

### 2.4 Separation of Duties in Performance & KRA Reviews

* **Context:** Multi-tier appraisal systems require clear segregation between employee self-assessments and managerial performance ratings.
* **Policy Decision:**
  * **Employee Role:** Responsible solely for submitting self-assessments and quantifiable deliverables (`employee_achievement`, `self_achievements_summary`, `self_rating`).
  * **Manager Role:** Responsible for scoring achievements, recording manager remarks (`manager_assessment`, `manager_rating`, `manager_review_comments`), and advancing the review status to `MANAGER_REVIEWED` or `COMPLETED`.
  * **Database Guard:** Database triggers prohibit employees from modifying manager score fields and prevent managers from mutating employee self-assessment narratives. Reviews in `LOCKED` status are permanently immutable.

---

### 2.5 Multi-Level Role Scoping & Cross-Tenant Isolation

* **Context:** The application serves 7 distinct roles across multiple projects (e.g. SSP 2.0, Watershed) and administrative districts (Dahod, Surat).
* **Policy Decision:**
  * **`SUPER_ADMIN` & `MIS_MANAGER`:** Unrestricted system-wide visibility across all geographies and projects.
  * **`PROGRAMME_MANAGER`:** Strictly scoped to employees and operational data within assigned project(s). Cannot inspect records from projects outside their mandate.
  * **`STATE_MANAGER`:** State-wide operational authority over all districts within Gujarat.
  * **`DISTRICT_MANAGER`:** Scoped strictly to employees mapped to their assigned district(s). Denied access to other districts.
  * **`BLOCK_MANAGER`:** Scoped strictly to employees and village operations within their assigned block(s).
  * **`EMPLOYEE`:** Self-service boundary. Employees can ONLY view their own records (attendance, DAR, leaves, tours, KRAs). All queries are clamped to `caller_id = get_auth_employee_id()`.
* **Enforcement:** Enforced at the PostgreSQL query and database function level (`fn_get_reporting_summary`) with `SECURITY DEFINER` and verified session context.

---

### 2.6 Data Export Safety & Formula Injection (CWE-1236) Protection

* **Context:** Reports exported to CSV or Excel are commonly ingested by management using desktop software (Microsoft Excel, LibreOffice Calc, Apple Numbers). Attackers or malicious actors may insert formulas into fields like names, village descriptions, or task notes to execute local commands.
* **Policy Decision:**
  * All cell exports pass through `sanitizeForSpreadsheet()`.
  * If any trimmed string begins with `=`, `+`, `-`, `@`, `\t`, or `\r`, a single quote (`'`) is prepended to neutralize formula execution.
  * CSV files are encoded in UTF-8 with an explicit Byte Order Mark (`\uFEFF`) to preserve Gujarati regional script and special characters.
  * Raw internal database UUIDs (e.g. primary keys) are stripped from exported reports and printable PDF views; only business identifiers (`employee_code`, `ticket_no`, project codes) are surfaced.

---

### 2.7 Mandatory Export Audit Trail

* **Context:** Bulk export of employee operational data, attendance, and performance logs represents a sensitive data transfer event under ISO 27001 / SOC 2 guidelines.
* **Policy Decision:**
  * Every export generation event (CSV, Excel, PDF) calls `fn_audit_report_export`.
  * An entry is inserted into `public.system_activity_logs` recording:
    * `table_name = 'report_exports'`
    * `action = 'INSERT'`
    * `performed_by_user_id = auth.uid()`
    * `new_data = jsonb_build_object('report_type', ..., 'export_format', ..., 'filter_params', ..., 'row_count', ...)`
  * System activity logs are protected by database trigger `trg_protect_system_activity_logs` which renders all entries permanently immutable (UPDATE and DELETE prohibited).

