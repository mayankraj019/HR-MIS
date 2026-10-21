# Enterprise HR MIS: Comprehensive Requirements Inventory

**Document Version:** 1.0.0  
**Project:** Human Resources Management Information System (HR MIS) — Swayamshree Project (SSP 2.0)  
**Organization:** BAIF Livelihoods (Gujarat) / BAIF Development Research Foundation  
**Status:** Baseline Established from Source Documents  
**Date:** October 2026  

---

## 1. Executive Summary & Document Authority

This document represents the complete, authoritative Requirements Inventory for the HR MIS. It consolidates and cross-references all primary source documents found within the organizational repository:
1. **Annexure–I**: *HR MIS Technical Specifications & Feature Scope Matrix* (from official ToR and company specifications).
2. **HR MIS SRS Draft v1.0**: *Software Requirements Specification* (Dated 14 October 2026).
3. **HR MIS Application Blueprint Draft v1.0**: *Complete Application Blueprint* (Dated 14 October 2026).
4. **Terms of Reference (ToR)**: *Development of HR MIS Mobile Application – Swayamshree Project – BAIF* (October 2026).

---

## 2. Feature-Scope Matrix Inventory (Annexure–I)

The source matrix specifies **16 primary page/functional areas** comprising **32 specific sub-modules and forms**. Every single form was analyzed against seven explicit capability parameters:
- **Conditional Logic (Cond. Logic)**: Form fields dynamically appear, lock, or validate based on previous field entries or workflow states.
- **Dependent Dropdown (Dep. Dropdown)**: Field selection lists are dynamically filtered by parent selections (e.g., State → District → Block → Village; Project → Activity; Department → Designation).
- **GPS Capture (GPS)**: Hardware GNSS coordinate capture (Latitude, Longitude, Accuracy, Altitude, Timestamp).
- **Photo Evidence (Photo)**: Camera/gallery capture for identity, verification, receipt, or activity evidence.
- **Offline Capability (Offline)**: Capability to capture, persist locally, and queue submissions when disconnected from network coverage.
- **Reporting Feed (Report)**: Transactional data directly feeds management reports without secondary re-entry.
- **Complexity Rating**: Operational and technical complexity rating established in the company matrix.

| Sr | Page / Area | Module | Sub-Module / Form | Key Logic / Workflow Summary | Cond. Logic | Dep. Dropdown | GPS | Photo | Offline | Report | Complexity |
|:---|:---|:---|:---|:---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **1** | Profile Entry | Employee Master | Employee Profile Form | Creates master record: Employee ID, Name, Designation, Department, Project/Programme, District, Block, Joining Date, Employment Type, Qualification, Contacts, Reporting Manager. Links to all HR forms. | **Yes** | **Yes** | No | **Yes** | No | **Yes** | Moderate |
| **2** | Attendance | Attendance Management | GPS-based Check-in / Check-out | Records attendance date/time, type (office/field), and GNSS coordinates to distinguish office and field presence. | **Yes** | **Yes** | **Yes** | No | **Yes** | **Yes** | High |
| **3.1** | Activities | Field Visit | Field Visit Form | Captures visit date, location, village, purpose, activity undertaken, beneficiary/institution visited, persons met, and outcome. | **Yes** | **Yes** | **Yes** | **Yes** | **Yes** | **Yes** | High |
| **3.2** | Activities | Daily Activity | Daily Activity Reporting (DAR) Form | Records daily activities, type, date, duration, location, project/programme, and output. Automatically linked to employee for date-wise activity reports. | **Yes** | **Yes** | **Yes** | **Yes** | **Yes** | **Yes** | High |
| **3.3** | Activities | Tour Management | Tour Plan Form | Enables employees to submit advance tour plans with purpose, destination, dates, duration, and planned activities for reporting manager approval/rejection. | **Yes** | **Yes** | No | No | **Yes** | **Yes** | Moderate |
| **3.4** | Activities | Tour Management | Tour Report Form | Records actual tour activities, locations visited, outcomes, and applicable expenses against the previously approved tour plan. | **Yes** | **Yes** | **Yes** | **Yes** | **Yes** | **Yes** | High |
| **4.1** | Leave | Leave Management | Leave Application Form | Captures leave type, start/end dates, duration (full/half day), and reason. Enforces approval workflow and updates leave balance ledger upon approval. | **Yes** | **Yes** | No | No | **Yes** | **Yes** | Moderate |
| **4.2** | Leave | Leave Management | Leave Balance Regularisation / Cancellation | Enables employees to request regularisation or cancellation of leave records. Approved changes update balances and maintain transaction history. | **Yes** | **Yes** | No | No | **Yes** | **Yes** | Moderate |
| **5.1** | Training | Training Management | Training Need / Nomination Form | Records employee training needs and nominations based on role, competency gaps, programme requirements, or manager recommendations. | **Yes** | **Yes** | No | **Yes** | **Yes** | **Yes** | Moderate |
| **5.2** | Training | Training Management | Training Participation / Record | Maintains employee training records: title, organiser, date, duration, location, attendance, completion status, and certificate upload. | **Yes** | **Yes** | No | **Yes** | **Yes** | **Yes** | Moderate |
| **6.1** | Performance | KRA / Performance | KRA Setting Form | Assigns employee Key Result Areas (KRAs) linked to role, project/programme, measurable targets, and review period, subject to manager confirmation. | **Yes** | **Yes** | No | No | **Yes** | **Yes** | High |
| **6.2** | Performance | KRA / Performance | KRA Achievement / Review Form | Enables employees to submit periodic achievements against assigned KRAs; allows reporting managers to review achievements and record comments/scores. | **Yes** | **Yes** | No | **Yes** | **Yes** | **Yes** | High |
| **7.1** | Work Planning | Work Plan | Weekly / Monthly Work Plan | Enables employees to prepare periodic plans with activities, targets, locations, timelines, and expected outputs for manager review and approval. | **Yes** | **Yes** | No | No | **Yes** | **Yes** | Moderate |
| **7.2** | Work Planning | Task Management | Task Assignment / Tracking | Authorised managers assign tasks with descriptions, priorities, due dates, and expected outputs. Employees update progress; managers monitor overdue tasks. | **Yes** | **Yes** | No | **Yes** | **Yes** | **Yes** | High |
| **8.1** | Programme Linkage | Employee Programme Mapping | Employee–Project / Programme Mapping | Maps employees to assigned projects/programmes and geographical areas (district, block). Links activity records to applicable project and geography. | **Yes** | **Yes** | No | No | No | **Yes** | Moderate |
| **8.2** | Programme Linkage | Beneficiary / Institution Linkage | Beneficiary / SHG / FPO Mapping | Enables employees to link programme activities with relevant beneficiaries, Self-Help Groups (SHGs), Farmer Producer Organisations (FPOs), and institutions. | **Yes** | **Yes** | No | No | **Yes** | **Yes** | High |
| **9.1** | Meetings | Stakeholder Meeting | External / Convergence Meeting Form | Captures meetings with government departments, CSR partners, NGOs, financial institutions, and stakeholders: date, location, participants, purpose, and outcomes. | **Yes** | **Yes** | **Yes** | **Yes** | **Yes** | **Yes** | Moderate |
| **9.2** | Meetings | Internal Meeting | Meeting & Action Point Form | Records internal meeting agenda, participants, decisions, action points, assigned owners, due dates, and closure status. | **Yes** | **Yes** | No | **Yes** | **Yes** | **Yes** | Moderate |
| **10** | Employee HR | Employee Self-Assessment | Self-Assessment Form | Enables employees to submit periodic self-evaluations against assigned KRAs, activities, and achievements, including self-rating and qualitative comments. | **Yes** | **Yes** | No | **Yes** | **Yes** | **Yes** | High |
| **11** | HR Documents | Document Management | Employee Document Upload | Supports uploading and maintaining appointment letters, contracts, qualification certificates, appraisal letters, etc., with permission-based access. | **Yes** | **Yes** | No | **Yes** | **Yes** | **Yes** | Moderate |
| **12** | Joining / Onboarding | Employee Onboarding | Joining Checklist Form | Captures joining details, required KYC documents, induction completion, role assignment, project mapping, and manager allocation prior to activation. | **Yes** | **Yes** | No | **Yes** | **Yes** | **Yes** | Moderate |
| **13** | Exit Management | Employee Exit | Resignation / Exit Form | Records resignation date, notice period, handover notes, asset return checklist, departmental/financial/admin clearances, exit interview, and final closure. | **Yes** | **Yes** | No | **Yes** | **Yes** | **Yes** | Moderate |
| **14** | HR Compliance | Submission Compliance | HR MIS Compliance Entry | Tracks mandatory submissions: attendance, DAR, work plans, tour reports. Automatically flags missing/overdue submissions and issues reminders. | **Yes** | **Yes** | No | No | **Yes** | **Yes** | High |
| **15.1** | Reports | Employee Activity Report | Employee-wise Activity Report | Automatically derives employee-wise and date-wise reports from DAR, Field Visit, Tour, and other entries with multi-filter downloads. Zero manual re-entry. | **Yes** | **Yes** | No | No | No | **Yes** | High |
| **15.2** | Reports | Attendance Report | Attendance & Working Days Report | Generates working days, present/absent count, late arrivals, field attendance, and regularisation status across teams and date ranges. | **Yes** | **Yes** | No | No | No | **Yes** | High |
| **15.3** | Reports | Leave Report | Leave Utilisation Report | Generates employee-, project-, and period-wise reports based on approved leave records, leave utilisation, and available ledger balances. | **Yes** | **Yes** | No | No | No | **Yes** | Moderate |
| **15.4** | Reports | Tour Report | Tour & Field Movement Report | Generates reports reconciling approved tour plans against submitted tour reports, detailing visits, locations, activities, expenses, and outcomes. | **Yes** | **Yes** | No | No | No | **Yes** | High |
| **15.5** | Reports | Training Report | Employee Training Report | Generates employee training history: topics, organisers, duration, attendance, and completion status, filterable by project and period. | **Yes** | **Yes** | No | No | No | **Yes** | Moderate |
| **15.6** | Reports | KRA / Performance Report | Performance Report | Generates employee KRA performance summaries based on assigned targets, submitted achievements, review periods, and manager ratings. | **Yes** | **Yes** | No | No | No | **Yes** | High |
| **15.7** | Reports | HR MIS Export | Data Export / Download | Authorised users filter data across modules, projects, geographies, employees, and date ranges, exporting structured data in Excel (XLSX) and PDF. | **Yes** | **Yes** | No | No | No | **Yes** | Moderate |
| **16.1** | User Management | Role & Access | User Role / Permission Form | Granular role-based access for Employees, Managers, HR, State/District/Block teams, and Senior Management, scoped by module, project, and geography. | **Yes** | **Yes** | No | No | No | **Yes** | Moderate |
| **16.2** | User Management | Audit Trail | System Activity Log | Automatically records critical system events (create, update, approve, reject, delete) with User ID, Timestamp, Action, IP, and Entity ID. | **Yes** | **Yes** | No | No | No | **Yes** | Moderate |

---

## 3. Functional Requirements Inventory (FR-001 to FR-034)

| Requirement ID | Priority | Category | Requirement Title | Detailed Specification |
|:---|:---:|:---|:---|:---|
| **`FR-001`** | **Must** | IAM & Security | Authentication & Account Status | The system shall authenticate users via secure credentials (email/employee ID + password) and deny access to disabled, expired, locked, or unauthorised accounts. |
| **`FR-002`** | **Must** | IAM & Security | Role & Scope Permissions | The system shall enforce role-based access control (RBAC) and attribute-based scoping (ABAC) restricting records by assigned employee, project/programme, and geographic boundaries (district, block). |
| **`FR-003`** | **Must** | Employee Master | Master Employee Profile | Authorised HR administrators shall create, view, update, and manage employee profiles with unique Employee ID, demographic data, designations, departments, contact info, and manager mappings. |
| **`FR-004`** | **Must** | Core Architecture | Linked Employee Context | All transactional forms across all modules shall automatically resolve and link to the authenticated employee's master record without manual re-keying of employee identity or reporting hierarchy. |
| **`FR-005`** | **Must** | UI/UX & Forms | Dependent Dropdowns | The system shall dynamically filter child selection dropdowns based on parent field values (State → District → Block → Village; Project → Activity/Budget Head; Department → Designation; Manager → Subordinates). |
| **`FR-006`** | **Must** | Operations | Attendance Management | The system shall capture check-in and check-out timestamps, attendance type (office vs. field), and hardware GNSS coordinates (lat, long, accuracy), with geofencing validation where configured. |
| **`FR-007`** | **Must** | Operations | Field Visit Reporting | The system shall capture field visit records including visit date, village/location, purpose, activity undertaken, beneficiary/institution met, persons met, narrative outcome, GPS, and photo evidence. |
| **`FR-008`** | **Must** | Operations | Daily Activity Reporting (DAR) | The system shall record daily activities: date, activity type, duration (hours), location, project/programme, quantifiable output, GPS, and photo evidence, automatically aggregating into employee activity logs. |
| **`FR-009`** | **Must** | Workflows | Tour Plan Submission & Approval | The system shall enable employees to submit advance tour plans (purpose, destination, start/end dates, duration, planned tasks) and route them to reporting managers for formal approval or rejection. |
| **`FR-010`** | **Must** | Operations | Tour Report Submission | The system shall capture actual tour execution records (places visited, activities performed, outcomes, expenses incurred, photos, and GPS) linked to an approved Tour Plan. |
| **`FR-011`** | **Must** | Workflows | Leave Application & Routing | The system shall capture leave applications (leave type, start/end dates, duration, session, reason) and route them through the approval hierarchy, validating against real-time available leave balances. |
| **`FR-012`** | **Must** | Operations | Leave Ledger & Regularisation | The system shall maintain an immutable transactional leave ledger, updating balances upon approval, and support employee regularisation or cancellation requests with complete audit history. |
| **`FR-013`** | **Must** | Talent | Training Management | The system shall record training needs, nominations, participation records, organiser, dates, venue, completion status, and certificate uploads for each employee. |
| **`FR-014`** | **Must** | Talent | KRA Assignment & Review | The system shall support assigning Key Result Areas (KRAs) with measurable targets and review cycles, allowing employees to log achievements and managers to submit evaluation comments and scores. |
| **`FR-015`** | **Must** | Work Planning | Work Plans & Task Management | The system shall support weekly and monthly work plan submissions, managerial task assignment with priorities, due dates, deliverables, employee progress updates, and automated overdue tracking. |
| **`FR-016`** | **Must** | Programme Linkage | Employee–Programme Mapping | The system shall map employees to one or multiple projects/programmes and geographic operational areas, ensuring operational data reflects project ownership. |
| **`FR-017`** | **Must** | Programme Linkage | Beneficiary & Institutional Linkage | The system shall allow field activities, visits, and meetings to reference master data of community beneficiaries, Self-Help Groups (SHGs), and Farmer Producer Organisations (FPOs). |
| **`FR-018`** | **Must** | Operations | Stakeholder & Internal Meetings | The system shall record external convergence meetings (stakeholder, agenda, GPS, photo, outcomes) and internal meetings (agenda, attendees, decisions, action points, owners, due dates, status). |
| **`FR-019`** | **Must** | Talent | Employee Self-Assessment | The system shall provide periodic self-assessment forms for employees to submit ratings, qualitative achievements, and developmental feedback against assigned KRAs for manager review. |
| **`FR-020`** | **Must** | Compliance | HR Document Management | Authorised users shall upload, categorize, and maintain digital HR documents (appointment letters, contracts, certifications, appraisal records) with private access control. |
| **`FR-021`** | **Must** | Lifecycle | Employee Onboarding | The system shall provide a structured joining checklist covering document verification, KYC, induction completion, role assignment, project mapping, and manager allocation prior to activation. |
| **`FR-022`** | **Must** | Lifecycle | Exit Management | The system shall track employee resignations, notice periods, handover notes, asset return tracking, departmental/financial/admin clearances, exit interview documentation, and final system deactivation. |
| **`FR-023`** | **Must** | Governance | Submission Compliance Monitoring | The system shall track mandatory submission compliance (attendance, DAR, weekly plans, tour reports), flag missing or overdue submissions, and issue automated reminders. |
| **`FR-024`** | **Must** | Reporting | Automated Derived Reports | The system shall dynamically generate consolidated employee activity, attendance, leave utilisation, tour movement, training, and performance reports directly from transactional records without duplicate entry. |
| **`FR-025`** | **Must** | Reporting | Filtered Data Exports | Authorised users shall filter operational data by module, project, geography, employee, and date range, and export reports in Excel (XLSX) and PDF formats. |
| **`FR-026`** | **Must** | Security | Immutable Audit Logging | The system shall automatically log every creation, update, approval, rejection, and soft deletion of critical business records with User ID, Timestamp, Action, IP address, and Entity UUID. |
| **`FR-027`** | **Must** | Mobile/Field | Photo Evidence Capture | The system shall support camera photo capture and gallery upload for forms requiring empirical verification, enforcing file size limits and image compression. |
| **`FR-028`** | **Must** | Mobile/Field | Offline Data Persistence & Sync | The system shall support offline entry, local secure storage, and deterministic background/manual synchronization for all 18 field-critical forms designated in Annexure–I. |
| **`FR-029`** | **Should** | Communication | Automated Notifications | The system should issue timely notifications (in-app, push, email) for pending approvals, workflow rejections with reasons, approaching due dates, overdue tasks, and compliance alerts. |
| **`FR-030`** | **Should** | UI/UX | Draft Saving & Validation Feedback | The system should allow users to save multi-step forms as local drafts without losing data and provide clear, field-level validation feedback before submission. |
| **`FR-031`** | **Should** | UI/UX | Search, Sorting & Server Pagination | All administrative and operational lists shall support search indexing, multi-column sorting, filter facets, and server-side cursor/offset pagination. |
| **`FR-032`** | **Confirm** | Management | Role-Specific Executive Dashboards | The system should provide role-tailored dashboards summarizing pending approvals, attendance compliance, open tasks, and operational KPIs, subject to stakeholder approval of metrics. |
| **`FR-033`** | **Confirm** | Migration | Master Data Bulk Import | The system should provide CSV/Excel bulk import utilities for employee profiles, historical leave balances, and geography masters with schema validation and error reporting. |
| **`FR-034`** | **Confirm** | Workflows | Dynamic Workflow Configuration | The system should support configurable multi-level approval hierarchies, delegation rules, and escalation timeouts, subject to final organizational policy sign-off. |

---

## 4. Non-Functional Requirements Inventory (NFR-01 to NFR-14)

| Requirement ID | Category | Target / Specification Threshold | Technical Enforcement Mechanism |
|:---|:---|:---|:---|
| **`NFR-01`** | **Performance** | 95% of interactive API requests complete in < 300ms; page loads < 1.5s on 4G/WiFi. | Edge caching, PostgreSQL B-tree indexing, optimized Next.js server components, minimal bundle size. |
| **`NFR-02`** | **Availability** | Target 99.5% monthly uptime (excluding planned maintenance). | Vercel Multi-Region Edge Network + Supabase High Availability Managed PostgreSQL. |
| **`NFR-03`** | **Scalability** | Support 5,000+ active field staff, 50,000+ monthly attendance/activity records without degradation. | PostgreSQL partition strategies for logs/attendance, connection pooling via Supabase Supavisor, indexed foreign keys. |
| **`NFR-04`** | **Security** | Zero-trust architecture, TLS 1.3 in transit, AES-256 at rest, strict Row Level Security (RLS). | Supabase Auth with JWT, cryptographic signature validation, PostgreSQL RLS on all tables, HTTPS-only enforcement. |
| **`NFR-05`** | **Privacy & PII** | Strict compliance with Digital Personal Data Protection (DPDP) standards. Minimization of personal data. | Encrypted storage, private storage buckets, role-based field masking for salary/contact info. |
| **`NFR-06`** | **Reliability & ACID** | Strict transactional integrity; zero orphaned financial/leave records; duplicate submission prevention. | PostgreSQL ACID transactions, unique composite constraints, client-side UUIDv7 idempotency keys. |
| **`NFR-07`** | **Offline Resilience** | Local persistence of offline forms; survives device reboots and app crashes; deterministic retry. | Local SQLite database via `@capacitor-community/sqlite` + Outbox sync pattern with exponential backoff. |
| **`NFR-08`** | **Auditability** | Complete, tamper-evident audit history of all state changes and approvals. | Append-only `system_activity_logs` table driven by PostgreSQL database triggers (`SECURITY DEFINER`). |
| **`NFR-09`** | **Usability & UX** | Field-friendly responsive UI; WCAG 2.1 AA accessibility; touch targets >= 48px; high contrast. | Tailwind CSS design tokens, Radix UI primitives, native mobile haptic and feedback cues. |
| **`NFR-10`** | **Compatibility** | Web: Modern evergreen browsers (Chrome, Edge, Safari, Firefox). Mobile: Android 10+ and iOS 15+. | Next.js responsive layouts + Capacitor native runtime container tested across target device viewports. |
| **`NFR-11`** | **Backup & Disaster Recovery** | Recovery Point Objective (RPO) < 24 hours (PITR < 5 mins); Recovery Time Objective (RTO) < 2 hours. | Supabase automated daily backups + Point-In-Time Recovery (PITR) + automated offsite logical backup dumps. |
| **`NFR-12`** | **Maintainability** | Clean modular codebase, strictly typed TypeScript schemas, automated linting, modular migrations. | Shared TypeScript interfaces between Next.js and Supabase, declarative Prisma/PostgreSQL migration scripts. |
| **`NFR-13`** | **File & Document Security** | MIME type validation, file size enforcement (max 10MB), restricted file extensions, virus scanning. | Supabase Storage bucket policies, presigned time-limited download URLs (signed URL TTL = 60 seconds). |
| **`NFR-14`** | **Localization & Time** | All timestamps stored in UTC (`TIMESTAMPTZ`); displayed in Indian Standard Time (`Asia/Kolkata` / UTC+05:30). | PostgreSQL `TIMESTAMPTZ` standard + client-side formatting using `date-fns` with `en-IN` locale. |

---

## 5. Business Rules Inventory (BR-01 to BR-14)

| Rule ID | Domain | Business Rule Specification |
|:---|:---|:---|
| **`BR-01`** | Employee Identity | Each employee shall possess exactly one unique employee code/identifier (`employee_id`). Duplicate IDs must be rejected at the database schema level (`UNIQUE`). |
| **`BR-02`** | Master Data Dependency | All dependent dropdowns (State → District → Block → Village; Project → Activity) must strictly validate parent-child referential integrity. Tampered invalid combinations must be rejected by server validation. |
| **`BR-03`** | Approval State Machine | All workflow entities must adhere to explicit state transitions: `DRAFT` → `SUBMITTED` → `APPROVED` / `REJECTED` → `CANCELLED` / `CLOSED`. Direct state alteration without an audit event is prohibited. |
| **`BR-04`** | Rejection Accountability | Any workflow rejection must mandate a non-empty textual rejection reason (`rejection_reason`). The original submitted record version must remain preserved in historical audit tables. |
| **`BR-05`** | Non-Destructive Corrections | Approved operational records (attendance, approved leave, tour reports) cannot be silently overwritten or modified. Amendments must occur through explicit regularisation requests. |
| **`BR-06`** | Leave Ledger Integrity | Approved leave must execute an atomic transaction against the employee's `leave_ledger`. Negative balances are strictly forbidden unless negative entitlement is explicitly configured for that leave category. |
| **`BR-07`** | Attendance Integrity | Multiple check-ins on the same day for the same session must be flagged or rejected. A check-out cannot occur without a corresponding prior check-in. Time overlaps must trigger regularisation workflows. |
| **`BR-08`** | GPS Evidence Standards | GPS coordinates must be captured with accuracy metadata (`accuracy_meters`) and timestamp. If accuracy exceeds the threshold (e.g., > 100m) or GPS is mocked, the record must be flagged for supervisor review. |
| **`BR-09`** | Photo Evidence Handling | Photos must only be captured for specified forms (visits, DAR, tour reports, certificates). Photos must be compressed client-side (< 1MB) and uploaded to secure private storage with verified MIME types. |
| **`BR-10`** | Deterministic Offline Sync | Offline records must generate a client-side UUIDv7. The server must check for idempotency keys to prevent duplicate records. In case of conflicting edits, server business rules prevail over client stale data. |
| **`BR-11`** | Reporting Source of Truth | Management reports must aggregate exclusively from approved transactional records. Draft and rejected records must never inflate operational achievement metrics. |
| **`BR-12`** | Submission Compliance | Compliance deadlines (e.g., daily DAR submission by 8:00 PM; monthly plan by 1st of month) must be evaluated against configured organizational rules and calendar working days. |
| **`BR-13`** | Geographic & Project Scope | A user cannot view or act upon records outside their assigned project, state, district, or block, regardless of their role privileges. Scope filtering must be enforced at the database RLS layer. |
| **`BR-14`** | Audit Log Immutability | Audit trail records in `system_activity_logs` are strictly append-only. `UPDATE` and `DELETE` operations on this table are revoked from all database users, including service administrators. |

---

## 6. Acceptance Criteria Inventory (AC-01 to AC-10)

| Criteria ID | Test Scenario | Acceptance Pass Condition |
|:---|:---|:---|
| **`AC-01`** | Employee Master Creation | HR Admin creates profile with required fields; duplicate ID is rejected with 409 Conflict; employee is successfully linked to assigned projects and districts. |
| **`AC-02`** | Dependent Dropdown Hierarchy | Changing State clears District/Block/Village; selecting Project displays only assigned activities; tampered POST payloads with mismatched parent-child keys fail server validation with 422 Unprocessable Entity. |
| **`AC-03`** | Attendance Check-In / Check-Out | Employee performs GPS check-in; coordinates and timestamp are persisted; subsequent duplicate check-in is blocked; check-out updates session duration and marks attendance complete. |
| **`AC-04`** | Offline Activity Synchronization | Employee completes DAR and Field Visit while disconnected (Airplane Mode); records persist locally; upon reconnect, sync engine automatically pushes records to Supabase with zero duplicate entries. |
| **`AC-05`** | Tour Plan to Tour Report Flow | Employee submits Tour Plan; Manager receives notification and approves; Employee submits Tour Report linking to the approved plan; expenses and visit outcomes are validated against plan bounds. |
| **`AC-06`** | Atomic Leave Balance Debit | Submitting leave checks balance; approving leave debits ledger by requested days atomically; rejecting leave releases balance hold; cancelling approved leave credits ledger back with audit note. |
| **`AC-07`** | Report Reconciliation | Generated Monthly Activity and Attendance Reports exactly match transactional source records; filter by project and date range produces identical counts in UI table and downloaded XLSX file. |
| **`AC-08`** | Geographic Data Boundary Isolation | District Coordinator for District A attempts to query records for District B via direct Supabase API call; PostgreSQL RLS policy returns empty set (0 records). |
| **`AC-09`** | Document Access Restriction | Unauthenticated or unauthorized user attempts to download an employee appointment letter via direct URL; Supabase Storage responds with 403 Forbidden. Authorized user receives expiring signed URL (valid 60s). |
| **`AC-10`** | Tamper-Evident Audit Trail | Any record modification (e.g., changing employee designation or approving leave) automatically generates an immutable audit record containing actor ID, old values, new values, action, and timestamp. |
