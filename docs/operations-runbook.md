# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Operations Runbook, Incident Response & Access Governance

**Document Reference:** `docs/operations-runbook.md`  
**Author / Engineering Roles:** DevOps Engineer, Database Reliability Engineer, Application Security Engineer  
**Date:** November 9, 2026  
**Governing Phase:** Phase 17 — Production Deployment Preparation, Operations & Release Governance  
**Target Environments:** Hosted Staging (`staging-hrmis.baif.org`), Hosted Production (`hrmis.baif.org`)  
**Repository Baseline:** Branch `main`, Commit `b8c7577`

---

## 1. Scope & Operational Purpose

This Runbook defines the operational practices, system monitoring thresholds, incident response protocols, and identity governance workflows required to maintain the **BAIF SSP 2.0 HR MIS** in a secure, performant, and reliable state throughout its operational lifecycle.

It provides actionable, step-by-step guidance for operations staff, database administrators, and security responders supporting field operations across Gujarat tribal project areas.

---

## 2. Multi-Tier System Monitoring Architecture

The system employs a four-tiered monitoring strategy covering Application, Database, Storage, and Security events.

```
+----------------------------------------------------------------------------------------------------+
|                                MULTI-TIER SYSTEM MONITORING MATRIX                                 |
+-------------------+--------------------+--------------------+--------------------------------------+
| APPLICATION TIER  |   DATABASE TIER    |    STORAGE TIER    |            SECURITY TIER             |
| - Vercel Logs     | - Supabase Metrics | - Bucket Quotas    | - Brute-Force Auth Detection         |
| - SSR Exceptions  | - Supavisor Pools  | - Upload Latency   | - RLS Permission Violations          |
| - Client Crashes  | - Slow Query Logs  | - Error Rates      | - Bulk Data Export Anomalies         |
| - Auth Latency    | - Lock Contention  | - Payload Sizing   | - Geographic Privilege Escalation   |
+-------------------+--------------------+--------------------+--------------------------------------+
```

### 2.1 Application Tier Monitoring
* **Hosting Platform:** Vercel Runtime Telemetry & Edge Analytics.
* **Key Metrics:**
  - HTTP 5xx Server Error Rate: Monitored continuously. Any breach exceeding 1.0% of total requests triggers an immediate P2 alert.
  - Route Latency: 95th percentile (P95) response time for SSR page rendering must remain under 800ms.
  - Client-Side Error Reporting: Unhandled JavaScript exceptions captured via client-side error boundaries and reported with user context, route path, and device metadata.
  - Export Service Telemetry: Success and failure rates of PDF/CSV export jobs generated from `src/lib/services/exportService.ts`.

### 2.2 Database Tier Monitoring
* **Platform:** Supabase Cloud Infrastructure Metrics & PostgreSQL Statistics.
* **Connection Pooling:** Monitored via Supavisor on Port 6543 (transaction pooling) and Port 5432 (direct session pooling).
* **Pool Utilization Thresholds:**
  - Standard operating pool size: 50 connections.
  - Peak morning attendance window (08:30 – 09:30 AM IST): Connection pool utilization monitored. Warning alert if active clients exceed 70% of pool capacity.
* **Slow Query Logging:**
  - Configured threshold: Queries taking longer than `500ms` are logged to `pg_stat_statements`.
  - Target analysis queries: Materialized views, leave balance aggregations (`fn_get_leave_ledger_summary`), and multi-table attendance join queries.
* **Lock Contention:** Alert triggers if any transactional lock wait duration exceeds `5,000ms`.

### 2.3 Storage Tier Monitoring
* **Platform:** Supabase Storage Engine (S3-compatible API).
* **Bucket Capacity & Quota:**
  - `hr_documents`: Monitored against project storage quota (alert at 80% capacity).
  - `attendance_photos`: Daily ingestion volume tracked to forecast disk growth.
  - `training_certificates`: Monitored for file count and storage trends.
* **Upload Health:** Monitored for HTTP 4xx (client validation failures) and HTTP 5xx (storage node timeouts).

### 2.4 Security Tier Monitoring
* **Audit Source:** Canonical `public.system_activity_logs` table (enforced via database triggers).
* **Automated Threat Indicators:**
  - **Authentication Failures:** More than 5 failed login attempts for a single email within 10 minutes.
  - **RLS Access Denials:** PostgREST HTTP 403 / 401 spikes indicating potential horizontal privilege escalation attempts.
  - **Export Volume Spikes:** A single user generating more than 5 bulk CSV/PDF exports within 15 minutes.
  - **Administrative Role Changes:** Any modification to `user_roles` or employee designations flagged and dispatched via real-time alert to the Lead Security Officer.

---

## 3. Alerting Thresholds & Operational Response Matrix

| Telemetry Metric | Severity | Threshold | Notification Channel | Response SLA | Primary Responder |
|---|---|---|---|---|---|
| **API Availability** | **P1 (Critical)** | HTTP 5xx > 5% for 3 mins | PagerDuty / Ops Phone Call | 15 minutes | DevOps On-Call |
| **Database Pool Saturation** | **P1 (Critical)** | Active connections > 90% | PagerDuty / Slack Alert | 15 minutes | Database Reliability Eng |
| **Database Slow Query** | **P3 (Minor)** | Query execution > 1,500ms | Slack `#devops-alerts` | 4 hours | Backend Lead |
| **Client Error Spike** | **P2 (Major)** | Unhandled JS > 50 errors/hr | Slack `#devops-alerts` | 1 hour | Web Release Engineer |
| **Storage Upload Failure** | **P2 (Major)** | Failed uploads > 5% for 10 mins| Slack `#devops-alerts` | 1 hour | DevOps On-Call |
| **Brute-Force Login Attempt** | **P2 (Major)** | > 5 failed logins / 10 mins | Security SIEM / Ops SMS | 30 minutes | Application Security Eng |
| **Bulk Export Anomaly** | **P2 (Major)** | > 5 bulk exports in 15 mins | Security Alert Email | 30 minutes | Privacy Reviewer |
| **Unauthorized Role Mutation**| **P1 (Critical)** | Direct role change outside admin| PagerDuty / Security Alert | 15 minutes | Lead Security Officer |

---

## 4. Incident Response Protocols

### 4.1 Incident Classification Framework

```
+---------------------------------------------------------------------------------------------------+
|                               INCIDENT SEVERITY CLASSIFICATION                                    |
+----------+---------------------------------------------------------------------+------------------+
| Severity | Description & Impact                                                | Resolution Target|
+----------+---------------------------------------------------------------------+------------------+
| P1       | Total service outage, database unavailability, confirmed data breach| < 2 Hours        |
| P2       | Core module down (e.g. attendance failure), severe performance deg  | < 4 Hours        |
| P3       | Non-critical module defect, localized reporting inconsistency       | < 24 Hours       |
| P4       | Minor UI cosmetic defect, typo, low-priority feature enhancement    | Next Release     |
+----------+---------------------------------------------------------------------+------------------+
```

### 4.2 Triage & Escalation Workflow
1. **Detection & Triage (T0 to T+15m):**
   - On-call engineer acknowledges alert.
   - Initial severity assigned based on user impact and security implications.
   - Incident command channel initialized (`#incident-2026-xxxx`).
2. **Containment & Mitigation (T+15m to T+45m):**
   - For database saturation: Terminate runaway queries; scale compute pool if necessary.
   - For application failure: Rollback web build via Vercel instant rollback.
   - For security breach: Execute immediate credential revocation and IP block.
3. **Investigation & Root Cause Analysis (T+45m to T+2h):**
   - Analyze immutable `system_activity_logs` and Vercel edge access logs.
   - Trace exact SQL statements and affected user identifiers.
4. **Post-Mortem & Remediation (Within 48 Hours):**
   - Author formal Blameless Post-Mortem Report.
   - Define engineering remediation tickets in issue tracker.

### 4.3 Compromised Credential Protocol
If an employee, manager, or administrator credential is suspected of compromise:
1. **Immediate Session Invalidation:** Terminate all active GoTrue refresh tokens for the affected user via the Supabase admin API or SQL:
   ```sql
   -- Force invalidate user session in auth schema
   DELETE FROM auth.refresh_tokens WHERE user_id = '<compromised_user_uuid>';
   UPDATE auth.users SET raw_app_meta_data = raw_app_meta_data || '{"banned": true}'::jsonb WHERE id = '<compromised_user_uuid>';
   ```
2. **Revoke HR MIS System Access:**
   ```sql
   -- Disable active employee login requests and roles
   UPDATE public.employees SET status = 'suspended' WHERE user_id = '<compromised_user_uuid>';
   DELETE FROM public.user_roles WHERE user_id = '<compromised_user_uuid>';
   ```
3. **Forensic Audit:**
   ```sql
   -- Audit all actions performed by user within the last 48 hours
   SELECT * FROM public.system_activity_logs 
   WHERE actor_user_id = '<compromised_user_uuid>' 
     AND created_at >= NOW() - INTERVAL '48 hours'
   ORDER BY created_at DESC;
   ```
4. **Credential Reset:** Issue a mandatory password reset and require MFA re-enrollment before reinstating access.

### 4.4 Data Leakage & Statutory Incident Protocol (DPDPA 2023)
In the event of suspected or confirmed personal data exposure (e.g., unauthorized access to employee Aadhaar hashes, bank accounts, or performance appraisals):
1. **Immediate Technical Containment:** Restrict access to affected endpoints or disable PostgREST public access if necessary.
2. **Statutory Incident Notification:** Under India's **Digital Personal Data Protection Act (DPDPA) 2023** and **CERT-In Cyber Security Directions (2022)**:
   - Formally notify the Data Protection Board of India and CERT-In within the statutory timeframe (6 hours for CERT-In prescribed cybersecurity incidents).
   - Prepare a detailed breach notification report specifying: nature of data compromised, number of affected data principals (employees), potential risks, and remedial actions undertaken.
3. **Employee Notification:** Dispatch clear, non-technical communications to affected employees detailing the incident and protective measures provided by BAIF.

---

## 5. Account Provisioning & Identity Governance

The application enforces a **Zero-Trust Role-Based Access Control (RBAC)** architecture governing 11 distinct operational roles.

### 5.1 Role Hierarchy & Geographic Boundaries

```
+----------------------------------------------------------------------------------------------------+
|                                    ACCESS CONTROL HIERARCHY                                        |
+------------------------------------+---------------------------------------------------------------+
| System Super Admin                 | Global system configuration, role grants, audit inspection.   |
| State Admin (Gujarat)              | State-wide employee management, cross-district oversight.     |
| HR Manager                         | Master personnel lifecycle, leave policies, payroll exports.  |
| Programme Manager                  | State-wide programme links (Wadi, Livestock, SHG linkage).    |
| Finance Manager                    | Tour advance approvals, expense claim verification.           |
| Training Coordinator               | Training calendar, participant nominations, appraisals.       |
| Monitoring & Evaluation (M&E)      | Cross-project analytics, compliance monitoring, KPI exports.  |
| Regional Manager                   | Multi-district regional oversight (e.g. Central Gujarat).     |
| District Manager (Dahod/Panchmahal)| District-scoped attendance, task approval, leave reviews.     |
| Block Coordinator                  | Block-scoped field monitoring and tour verifications.         |
| Field Coordinator / Staff          | Self-service attendance punching, tour claims, leave requests. |
+------------------------------------+---------------------------------------------------------------+
```

### 5.2 Super Admin Bootstrapping & Break-Glass Protocol
1. **Initial Provisioning:**
   - The primary Super Admin account is provisioned via direct server-side execution during deployment setup using the consolidated setup script.
   - The account requires multi-factor authentication (TOTP/SMS) and a dedicated hardware token where possible.
2. **Emergency Break-Glass Account:**
   - A secondary break-glass administrative account (`breakglass-admin@baif.org`) is maintained.
   - The secret credentials (high-entropy 32-character passphrase) are split into two encrypted halves and stored in physically separated BAIF executive vaults (Project Director and Head of IT).
   - Any login by the break-glass account triggers an automated, high-priority alert to the Executive Committee.

### 5.3 User Onboarding & Approval Workflow
To prevent unauthorized access, **self-registration does not grant immediate application access**:
1. **Login Request Submission:** An employee registers via the web or mobile login screen. The request is recorded in `public.login_requests` with status `pending`.
2. **Zero-Role Enforcement:** Prior to explicit approval, the user has **zero assigned roles** in `public.user_roles`. Under database RLS, users with zero roles receive empty query results across all business tables.
3. **Managerial Review & Approval:**
   - The District Manager or HR Manager reviews the pending request in `/admin/users`.
   - The manager validates the employee's official BAIF identity and attaches the user record to the corresponding `public.employees` profile.
   - The manager assigns the appropriate role and geographic district/block scope.
4. **Activation:** The system updates `login_requests.status = 'approved'`. The user can now access their authorized dashboard.

### 5.4 Transfer, Suspension & Termination Workflows
* **District / Block Transfer:**
  - HR Manager updates `district_id` and `block_id` in `public.employees` and `public.user_roles`.
  - Prior geographic access is immediately revoked by RLS policies; the employee immediately gains access to the new jurisdiction.
* **Employee Resignation / Termination:**
  - HR records exit status in `public.employees` (`status = 'resigned'` or `'terminated'`).
  - Database trigger automatically invalidates active sessions and deletes all entries from `public.user_roles`.
  - All historical records created by the employee (e.g., past attendance punches, field tour logs) are permanently preserved for audit and compliance integrity.

### 5.5 Periodic Access Governance Review
* **Cadence:** Quarterly (every 90 days).
* **Procedure:** The Head of HR and IT Lead review the complete dump of `public.user_roles` against current active payroll records.
* **Audit Rule:** Any user account inactive for more than 45 days is automatically flagged for suspension review.

---

## 6. Dependency Maintenance & Vulnerability Management

### 6.1 Vulnerability Scanning Cadence
* **Automated CI/CD Scans:** Every commit and pull request triggers automated dependency vulnerability auditing via `npm audit --audit-level=high`.
* **Static Analysis:** ESLint and TypeScript strict checking (`tsc --noEmit`) enforce clean code standards.
* **Secret Scanning:** Repository commits are scanned for accidentally committed API tokens, private keys, or passwords.

### 6.2 Emergency Patching Protocol (Zero-Day Vulnerabilities)
When a Critical severity Common Vulnerabilities and Exposures (CVE) advisory is published affecting Next.js, React, Supabase, or Capacitor:
1. **Within 4 Hours:** Application Security Engineer reproduces the advisory, determines applicability to HR MIS, and logs an emergency ticket.
2. **Within 24 Hours:** Dependency version bumped in `package.json`, tested against the full 20-suite regression harness (`npm test`), and validated in Hosted Staging.
3. **Within 48 Hours:** Forward-only security patch deployed to production following the 12-Step Deployment Procedure.

### 6.3 Lockfile Integrity & Reproducibility
* `package-lock.json` must be strictly preserved and committed.
* Production builds on Vercel and CI runners must execute `npm ci` (never `npm install`) to guarantee 100% reproducible builds matching local SHA checksums.

