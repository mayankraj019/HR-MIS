# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
## Phase 14: HR Compliance Rule Catalog & Evaluation Specifications

**Date:** November 9, 2026  
**Module:** Compliance Monitoring Engine  
**Status:** ACTIVE  

---

### 1. Catalog Architecture & Governance

The compliance engine in BAIF SSP 2.0 HR MIS enforces operational discipline and transparency by continuously verifying operational deliverables against predefined rules.

Each rule defines:
1. **Target Deliverable**: Which operational module is checked (`ATTENDANCE`, `DAILY_ACTIVITY`, `WORK_PLAN`, `TOUR_REPORT`).
2. **Frequency & Periodicity**: Daily, weekly, monthly, or event-driven.
3. **Target Audience**: Applicable account role or organizational tier.
4. **Deadline & Grace Period**: Formal cutoff time plus grace window before flagging as overdue.
5. **Lifecycle State**: `DRAFT` → `APPROVED` → `ACTIVE` → `RETIRED`. Active rules cannot have structural parameters modified in-place; modifications create a new version.

---

### 2. Default Seed Compliance Rules

The database migration seeds four production-ready compliance rules:

```
+----------------------------------------------------------------------------------------------------+
| Rule Code         | Title                     | Module         | Freq. | Target   | Cutoff | Grace |
+----------------------------------------------------------------------------------------------------+
| RULE-ATT-DAILY    | Mandatory Daily Check-In  | ATTENDANCE     | DAILY | EMPLOYEE | 10:30  | 2h    |
| RULE-DAR-DAILY    | Daily Activity Report     | DAILY_ACTIVITY | DAILY | EMPLOYEE | 23:59  | 10h   |
| RULE-WP-WEEKLY    | Weekly Work Plan          | WORK_PLAN      | WEEK  | EMPLOYEE | 23:59  | 12h   |
| RULE-TOUR-REPORT  | Tour Report Post-Travel   | TOUR_REPORT    | EVENT | EMPLOYEE | 3 days | 24h   |
+----------------------------------------------------------------------------------------------------+
```

---

#### 2.1 Rule Details

#### Rule 1: `RULE-ATT-DAILY` — Mandatory Daily Morning Attendance Check-In
- **Rule ID:** `c0000000-0000-0000-0000-000000000001`
- **Submission Type:** `ATTENDANCE`
- **Frequency:** `DAILY`
- **Target Roles:** `EMPLOYEE`, `BLOCK_MANAGER`, `DISTRICT_MANAGER`
- **Cutoff Time:** 10:30 AM (IST)
- **Grace Period:** 2 hours (Grace window expires at 12:30 PM)
- **Underlying Database Entity:** `public.attendance_records`
- **Verification Query Logic:**
  ```sql
  SELECT 1 FROM public.attendance_records
  WHERE employee_id = $employee_id
    AND attendance_date = $period_date
    AND status IN ('PRESENT', 'LATE', 'HALF_DAY');
  ```
- **Classification Invariant:**
  - Submission before 10:30 AM → `COMPLIANT`
  - Submission between 10:30 AM and 12:30 PM → `COMPLIANT` (recorded as late check-in)
  - No check-in by 12:30 PM (and no active exemption) → `OVERDUE`
  - Approved leave or official tour exemption → `EXEMPT`
- **Remediation Action:** Submit attendance regularisation request via Attendance module with supervisor endorsement.

---

#### Rule 2: `RULE-DAR-DAILY` — Daily Activity Report (DAR) Submission
- **Rule ID:** `c0000000-0000-0000-0000-000000000002`
- **Submission Type:** `DAILY_ACTIVITY`
- **Frequency:** `DAILY`
- **Target Roles:** `EMPLOYEE`, `BLOCK_MANAGER`
- **Cutoff Time:** 11:59:59 PM on date of activity
- **Grace Period:** 10 hours (Grace window expires at 10:00 AM next morning)
- **Underlying Database Entity:** `public.daily_activities`
- **Verification Query Logic:**
  ```sql
  SELECT 1 FROM public.daily_activities
  WHERE employee_id = $employee_id
    AND activity_date = $period_date
    AND total_duration_minutes >= 120;
  ```
- **Classification Invariant:**
  - Cumulative activities logged ≥ 120 minutes by 10:00 AM next day → `COMPLIANT`
  - Activities logged < 120 minutes → `INCOMPLETE`
  - No activity logged after grace period → `OVERDUE`
  - Approved leave or weekly rest day → `EXEMPT`
- **Remediation Action:** Complete missing activity log entry for the reporting date with location and beneficiary quantifications.

---

#### Rule 3: `RULE-WP-WEEKLY` — Weekly Advance Work Plan Submission
- **Rule ID:** `c0000000-0000-0000-0000-000000000003`
- **Submission Type:** `WORK_PLAN`
- **Frequency:** `WEEKLY`
- **Target Roles:** `EMPLOYEE`, `BLOCK_MANAGER`
- **Cutoff Time:** 11:59:59 PM Sunday preceding the work week
- **Grace Period:** 12 hours (Grace window expires at 12:00 PM Monday)
- **Underlying Database Entity:** `public.work_plans`
- **Verification Query Logic:**
  ```sql
  SELECT 1 FROM public.work_plans
  WHERE employee_id = $employee_id
    AND plan_type = 'WEEKLY'
    AND start_date = $week_monday
    AND status IN ('SUBMITTED', 'APPROVED');
  ```
- **Classification Invariant:**
  - Work plan created and submitted prior to Monday 12:00 PM → `COMPLIANT`
  - Work plan still in `DRAFT` status after cutoff → `INCOMPLETE`
  - No work plan record found → `OVERDUE`
  - Long leave covering full week → `EXEMPT`
- **Remediation Action:** Submit draft weekly plan to reporting coordinator for formal approval.

---

#### Rule 4: `RULE-TOUR-REPORT` — Event-Driven Post-Tour Report Submission
- **Rule ID:** `c0000000-0000-0000-0000-000000000004`
- **Submission Type:** `TOUR_REPORT`
- **Frequency:** `EVENT_DRIVEN`
- **Target Roles:** `EMPLOYEE`, `BLOCK_MANAGER`, `DISTRICT_MANAGER`
- **Cutoff Time:** 3 calendar days post-tour end date (`end_date + INTERVAL '3 days'`)
- **Grace Period:** 24 hours
- **Underlying Database Entity:** `public.tour_reports` and `public.tour_claims`
- **Verification Query Logic:**
  ```sql
  SELECT 1 FROM public.tour_reports
  WHERE tour_proposal_id = $tour_proposal_id
    AND submission_date <= $tour_end_date + INTERVAL '4 days';
  ```
- **Classification Invariant:**
  - Completed tour report and claim submitted within 4 days of tour conclusion → `COMPLIANT`
  - Tour completed but no report filed after 4 days → `OVERDUE`
  - Medical emergency post-travel exemption approved → `EXEMPT`
- **Remediation Action:** File formal tour report with visit evidence and expense vouchers.

---

### 3. Exemption Framework & Anti-Circumvention Controls

Exemptions shield employees from non-compliance violations during legitimate operational or personal absences.

#### 3.1 Exemption Types
1. `APPROVED_LEAVE`: Automatic or manual exemption based on sanctioned casual, earned, or compensatory leave.
2. `OFFICIAL_TOUR`: Out-of-station official travel, training participation, or donor delegation meetings.
3. `MEDICAL_EMERGENCY`: Sudden hospitalization or illness supported by medical certificate.
4. `ADMINISTRATIVE_EXEMPTION`: Connectivity outages, extreme natural calamities, or government election duties.
5. `OTHER`: Special managerial dispensations documented with mandatory justification.

#### 3.2 Anti-Self-Exemption Security Invariant
To prevent conflicts of interest and unauthorized waivers, the database enforces the following trigger:
```sql
CREATE OR REPLACE FUNCTION fn_enforce_compliance_exemption_guard()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.employee_id = public.get_auth_employee_id() THEN
        RAISE EXCEPTION 'Security Invariant Violation: Employees cannot grant compliance exemptions to themselves'
            USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```
Any attempt by a manager or employee to grant themselves an exemption is rejected at the database level (`SQLSTATE 42501`).

---

### 4. Classification Hierarchy & Explainability

Every compliance evaluation produces an audit-ready classification:

```
[ Evaluation Input ]
        │
        ▼
Is there an ACTIVE Exemption covering period? ──► YES ──► [ EXEMPT ] (Linked to exemption_id)
        │
        NO
        ▼
Is the submission found and complete?
        ├─► YES (Before deadline + grace) ──────────────► [ COMPLIANT ]
        ├─► PARTIAL (In draft or duration < threshold) ──► [ INCOMPLETE ]
        └─► NO (Zero submission found)
                │
                ├─► Grace period has NOT expired ───────► [ MISSING ]
                └─► Grace period HAS elapsed ───────────► [ OVERDUE ]
```

Every record in `public.compliance_evaluations` contains an `explanation_reason` field, providing full transparency on why the classification was determined (e.g., *"No morning check-in detected after grace period expiring at 2026-11-03 12:30:00+05:30"*).

---

### 5. Idempotent Late-Submission Reconciliation

When an employee submits a late report (e.g., attendance regularisation or late DAR) after being classified as `OVERDUE`:
1. The unique constraint `(rule_id, employee_id, reporting_period_start, reporting_period_end)` prevents duplicate rows.
2. The re-evaluation executes an idempotent upsert:
   ```sql
   INSERT INTO public.compliance_evaluations (...)
   VALUES (...)
   ON CONFLICT (rule_id, employee_id, reporting_period_start, reporting_period_end)
   DO UPDATE SET
       classification = EXCLUDED.classification,
       explanation_reason = EXCLUDED.explanation_reason,
       evaluated_at = CURRENT_TIMESTAMP;
   ```
3. The evaluation smoothly updates to `COMPLIANT`, preserving historical audit integrity without creating orphan records.

---

### 6. Phase 14.1 Security Hardening & Versioning Specifications

Following the Phase 14 independent security audit, the compliance engine was hardened with the following database-level integrity controls in Migration 23 (`20261109000003_phase14_1_security_hardening.sql`):

#### 6.1 Composite Versioning & Single Active Version Invariant (SEC-14-03)
- The single-column `UNIQUE (rule_code)` constraint was replaced with composite uniqueness: `UNIQUE (rule_code, version)`.
- Multiple historical or draft versions of a rule can coexist under the same `rule_code`.
- Partial unique index `uq_compliance_rules_active_version` enforces that at most **one** version of any `rule_code` can be `ACTIVE` simultaneously.
- When a new rule version is activated, the trigger `fn_protect_compliance_rules` automatically retires the previous active version.

#### 6.2 Extended Active Rule Immutability (SEC-14-04)
- Trigger `fn_protect_compliance_rules` prevents modifying any evaluation-affecting parameters on `APPROVED` or `ACTIVE` rules:
  - Structural: `rule_code`, `submission_type`, `frequency`, `version`
  - Deadlines: `deadline_time`, `grace_period_hours`, `deadline_days_after_period`
  - Scoping: `target_role`, `target_project_id`, `target_district_id`, `target_block_id`
- Reverting `ACTIVE` or `APPROVED` rules back to `DRAFT` is prohibited.
- Directly reactivating `RETIRED` rules is prohibited; managers must create a new version.

#### 6.3 Programme Manager Rule Scoping (SEC-14-05)
- Programme Managers are strictly prohibited from creating universal rules (`target_project_id IS NULL`).
- Programme Managers can only author or update rules targeting projects within their assigned scope (`target_project_id = ANY(get_auth_user_project_ids())`).

#### 6.4 Multi-Tour Reporting Stability (SEC-14-06)
- The evaluation logic for `TOUR_REPORT` aggregates all completed tours within the reporting period without single-row `.maybeSingle()` crashes.
- If zero approved tours exist, the classification evaluates as `NOT_APPLICABLE`.
- If multiple tours exist, compliance requires reports for all completed tours.

#### 6.5 Authoritative Server Evaluation & Anti-Forgery (SEC-14-07)
- Authoritative evaluation decisions are executed via trusted server-side RPC `public.fn_evaluate_compliance(p_rule_id, p_employee_id, p_period_start, p_period_end)`.
- Anti-forgery trigger `fn_compliance_evaluation_guard` strictly rejects direct client inserts of `COMPLIANT` unless backed by an authoritative `source_record_id` or approved `exemption_id`.


