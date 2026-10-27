# HR MIS Audit Logging & Data Protection Policy

**Document Version:** 2.2.0  
**Status:** Approved & Implemented (Extended in Phase 7)  
**Target Environment:** PostgreSQL 15+ / Supabase Managed Engine  
**Compliance Standard:** India Digital Personal Data Protection Act (DPDP Act 2023) & ISO 27001  

---

## 1. Executive Summary

The BAIF Human Resource Management Information System (HR MIS) manages sensitive personal records, geographic tracking, organizational hierarchy, and financial travel disbursements. To ensure complete accountability, non-repudiation, and regulatory compliance, the platform implements a centralized, event-driven database audit architecture.

This policy defines the audit data structures, trigger coverage, redaction rules for sensitive personal data (PII), access control boundaries, least-privilege engine grants, and realistic immutability guarantees across database roles.

---

## 2. Audit Trail Data Architecture

All critical administrative, HR, financial, and access events are recorded in the central audit entity: `public.system_activity_logs`.

### 2.1 Table Schema
```sql
CREATE TABLE public.system_activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    performed_by_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    table_name TEXT NOT NULL,
    record_id UUID,
    action TEXT NOT NULL,           -- 'INSERT', 'UPDATE', 'DELETE'
    old_data JSONB,                 -- State before change (with sensitive fields redacted)
    new_data JSONB,                 -- State after change (with sensitive fields redacted)
    performed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

### 2.2 Captured Metadata Fields
* **`performed_by_user_id`**: The authenticated `auth.uid()` of the user initiating the transaction. Resolves to `NULL` only for unauthenticated background system tasks. User primary role and organizational scope are derived through `employees.primary_role` matching `employees.user_id = auth.uid()`.
* **`action`**: The operation performed (`INSERT`, `UPDATE`, `DELETE`).
* **`table_name` & `record_id`**: The exact entity and unique primary key impacted.
* **`old_data` & `new_data`**: Differential JSON snapshot before and after modification.
* **`performed_at`**: Non-negotiable UTC server time (`CURRENT_TIMESTAMP`).

---

## 3. Audit Trigger Coverage Matrix

The database audit trigger `trg_audit_<table_name>` calls the hardened function `public.fn_record_audit_log()` on the following critical operational tables:

| Domain | Table Name | Monitored Actions | Justification & Risk Mitigation |
| :--- | :--- | :--- | :--- |
| **Identity & Access** | `account_requests` | INSERT, UPDATE, DELETE | Audits account provisioning, email verification, and administrative approvals. |
| **Staff & Roles** | `employees` | INSERT, UPDATE, DELETE | Logs employee designation changes, role revisions (`primary_role`), reporting manager reassignments, and deactivations. |
| **Timekeeping** | `attendance_records` | UPDATE, DELETE | Captures manual punch overrides and post-facto time adjustments. |
| **Corrections** | `attendance_regularisations`| INSERT, UPDATE, DELETE | Records employee dispute claims and managerial approval decisions. |
| **Leave Management**| `leave_requests` | INSERT, UPDATE, DELETE | Monitors leave approvals, cancellations, and status progressions. |
| **Leave Financials** | `leave_ledger` | INSERT, UPDATE, DELETE | Audits leave quota credit, debit adjustments, and year-end carry-forwards. |
| **Movement/Travel** | `tour_plans` | INSERT, UPDATE, DELETE | Monitors tour approvals, itinerary modifications, and advance requests. |
| **Travel Claims** | `tour_reports` | INSERT, UPDATE, DELETE | Tracks financial reimbursement submissions and managerial verifications. |
| **Work Planning** | `work_plans` | INSERT, UPDATE, DELETE | Audits weekly/monthly work plan creation, submission, approval, return for correction, and resubmissions. |
| **Planned Activities**| `planned_activities` | INSERT, UPDATE, DELETE | Tracks granular activity milestones, targets, expected outputs, and associated task linkage. |
| **Task Management** | `assigned_tasks` | INSERT, UPDATE, DELETE | Audits task assignments, priority changes, completion submissions, and manager verification decisions. |
| **Task Progress** | `task_progress_updates`| INSERT, UPDATE, DELETE | Monitors historical progress logs, percentage increments, blockers, and output attachments. |
| **Daily Activities** | `daily_activities` | INSERT, UPDATE, DELETE | Audits daily activity reports (DAR), recorded durations, actual outputs, and linked entities. |
| **Document Registry**| `employee_documents` | INSERT, UPDATE, DELETE | Records document uploads, re-verifications, and archival actions. |
| **Configuration** | `system_configurations`| INSERT, UPDATE, DELETE | Tracks system-wide parameters (geofencing thresholds, SLA timers, notifications). |

---

## 4. Sensitive Data & PII Redaction Engine

Under the India Digital Personal Data Protection Act (DPDP Act 2023) and general security best practices, audit logs must never become a secondary vector for credential leaks or personal data exposure.

### 4.1 Automated Redaction Implementation
The trigger function `public.fn_record_audit_log()` sanitizes JSON payloads before writing to disk by replacing sensitive keys with `'[REDACTED]'`:

```sql
v_redacted_keys := ARRAY[
    'password', 
    'encrypted_password', 
    'auth_token', 
    'token', 
    'secret', 
    'aadhaar_number', 
    'pan_number', 
    'bank_account_number', 
    'ifsc_code', 
    'salary'
];
```

### 4.2 Redaction Verification
When an administrator updates an employee's bank details or an account request contains sensitive identity parameters:
* Original Payload: `{"bank_account_number": "123456789012", "ifsc_code": "SBIN0001234", "branch": "Dahod"}`
* Audited Payload: `{"bank_account_number": "[REDACTED]", "ifsc_code": "[REDACTED]", "branch": "Dahod"}`

---

## 5. Audit Record Immutability & Access Security

### 5.1 Least Privilege Engine Grants & Dual Trigger Protection
Immutability is enforced through defense-in-depth at the PostgreSQL engine level:
1. **Least-Privilege Privilege Revocation:**
   ```sql
   REVOKE TRUNCATE, UPDATE, DELETE ON public.system_activity_logs FROM PUBLIC, authenticated, anon;
   ```
   This ensures standard application database roles cannot execute table truncate or row modification queries regardless of RLS bypass attempts.
2. **Row-Level Immutability Trigger:**
   The trigger `trg_protect_system_activity_logs` fires `BEFORE UPDATE OR DELETE ON public.system_activity_logs FOR EACH ROW EXECUTE FUNCTION public.fn_protect_audit_logs()`, raising:
   `Security Invariant Violation: System activity logs are permanently immutable and cannot be updated, deleted, or truncated.`
3. **Statement-Level Truncate Protection Trigger (SEC-04):**
   The trigger `trg_protect_truncate_system_activity_logs` fires `BEFORE TRUNCATE ON public.system_activity_logs FOR EACH STATEMENT EXECUTE FUNCTION public.fn_protect_audit_logs()`. This prevents bulk truncation by any role executing within trigger constraints.
4. **Row Level Security (RLS):**
   * Only `SELECT` policies are defined.
   * `UPDATE`, `DELETE`, and `INSERT` policies are omitted for authenticated users (inserts are performed exclusively by `SECURITY DEFINER` audit triggers).
   * Only `SUPER_ADMIN`, `MIS_MANAGER`, or the originating user (`performed_by_user_id = auth.uid()`) can read log records.

### 5.2 Privileged Roles & Superuser Reality Check

> [!IMPORTANT]
> **Audit Immutability Realism:**
> In PostgreSQL, row-level and statement-level triggers together with least-privilege `REVOKE` statements guarantee immutability against ordinary application users (`authenticated`, `anon`) and unprivileged database roles. However, PostgreSQL superuser roles (`postgres`, `supabase_admin`) possess inherent engine capabilities that can alter catalog data or disable triggers:
> * Superusers can execute `ALTER TABLE system_activity_logs DISABLE TRIGGER ALL;`
> * Superusers can bypass grants.
> * Database administrators have direct disk/WAL file access.
> Therefore, true non-repudiation against superuser compromise requires infrastructure controls external to PostgreSQL.

### 5.3 Defense-in-Depth Measures for True Non-Repudiation
To defend against superuser tampering or database-level compromise:
1. **External Log Streaming (Log Drains):**
   Stream PostgreSQL Write-Ahead Logs (WAL) and audit events to an external, write-only syslog destination (e.g., Datadog, AWS CloudWatch, or Google Cloud Logging) where database administrators do not possess deletion credentials.
2. **Append-Only Bucket Archival:**
   Nightly exports of `system_activity_logs` are signed with an SHA-256 HMAC and archived into an S3/GCS bucket configured with Object Lock (WORM - Write Once Read Many) policy.
3. **Restricted Superuser Access:**
   Direct access to the `postgres` role is restricted to emergency break-glass procedures with dual-party authorization.

---

## 6. Audit Access Policy & Retention

### 6.1 Access Permissions Matrix

| Role | Read Own Logs | Read Organization Logs | Modify / Delete / Truncate Logs |
| :--- | :--- | :--- | :--- |
| **EMPLOYEE** | Yes (`performed_by_user_id = auth.uid()`) | No | Blocked by Trigger & Revoke |
| **BLOCK_MANAGER** | Yes (`performed_by_user_id = auth.uid()`) | No | Blocked by Trigger & Revoke |
| **DISTRICT_MANAGER** | Yes (`performed_by_user_id = auth.uid()`) | No | Blocked by Trigger & Revoke |
| **PROGRAMME_MANAGER**| Yes (`performed_by_user_id = auth.uid()`) | No | Blocked by Trigger & Revoke |
| **STATE_MANAGER** | Yes (`performed_by_user_id = auth.uid()`) | Subordinate Logs | Blocked by Trigger & Revoke |
| **MIS_MANAGER** | Yes | Full Organizational Logs | Blocked by Trigger & Revoke |
| **SUPER_ADMIN** | Yes | Full Organizational Logs | Blocked by Trigger & Revoke |

### 6.2 Retention Schedule
* **Operational Logs (General):** Retained online in PostgreSQL for **24 months**.
* **Financial & Attendance Audit Trail:** Retained for **7 years** (as required by Indian statutory labour regulations and financial audit standards).
* **Archival:** Partitioned or aged records older than 24 months are offloaded to cold, immutable cloud storage.

---

## 7. Verification & Integrity Test Results

The integrity of the audit logging framework is validated by the automated test suite `tests/database-integrity.test.mjs`, verifying:
1. Automated capture of `performed_by_user_id`, `action`, `table_name`, `record_id`, `old_data`, `new_data`, and `performed_at`.
2. Immutability trigger throwing exceptions on attempted `UPDATE` or `DELETE`.
3. Statement-level trigger and grant revocations throwing exceptions on attempted `TRUNCATE`.
4. PII redaction of Aadhaar, PAN, bank account numbers, passwords, and tokens.
5. RLS boundaries preventing ordinary users from reading foreign audit logs.
6. Automated Phase 7 trigger verification in `tests/work-planning-task-integration.test.mjs`, ensuring `INSERT` and `UPDATE` events on `work_plans`, `assigned_tasks`, and `daily_activities` produce immutable audit logs in `public.system_activity_logs`.
