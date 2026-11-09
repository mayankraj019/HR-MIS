# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Application Module & Role Coverage Matrix

**Document Reference:** `docs/application-module-matrix.md`  
**Governing Audit:** Comprehensive Application Completion Audit  
**Date:** November 9, 2026  
**Auditor Roles:** Principal Software Architect, Senior QA Lead, Database Security Architect  

---

## 1. Module-by-Module Completion Matrix

```
Legend of Completion Statuses:
- [LV] IMPLEMENTED AND LOCALLY VERIFIED
- [PI] PARTIALLY IMPLEMENTED
- [EX] BLOCKED BY AN EXTERNAL DEPENDENCY
- [NV] IMPLEMENTED BUT NOT VERIFIED ON HOSTED STAGING
- [NS] NOT STARTED
```

| # | Business Module | Completion Status | Primary Route(s) | Underlying Tables / Migrations | Automated Test Evidence |
|---|---|:---:|---|---|---|
| **1** | **Authentication & Session Lifecycle** | **IMPLEMENTED AND LOCALLY VERIFIED** | `/login`, `/` | `auth.users`, `employees`, `system_activity_logs` (Migs 01, 02) | `tests/auth.test.mjs` (12 tests) |
| **2** | **Super Admin Account Provisioning** | **IMPLEMENTED AND LOCALLY VERIFIED** | `/admin/accounts` | `account_requests`, `employees` (Migs 04, 05) | `tests/auth.test.mjs` (3 tests) |
| **3** | **User Management & Role Assignment** | **IMPLEMENTED AND LOCALLY VERIFIED** | `/admin/accounts`, `/employees` | `employees.primary_role`, `employee_geography_mappings`, `employee_project_mappings` (Migs 01, 02) | `tests/auth.test.mjs`, `tests/security.test.mjs` |
| **4** | **Employee Master & Profiles** | **IMPLEMENTED AND LOCALLY VERIFIED** | `/employees`, `/employees/[id]` | `employees`, `employee_geography_mappings`, `employee_project_mappings` (Migs 01, 07, 09) | `tests/employee-master-integration.test.mjs` (21 tests) |
| **5** | **Employee Documents & KYC** | **IMPLEMENTED AND LOCALLY VERIFIED** (Antivirus external) | `/documents`, `/hr-documents` | `hr_documents`, `hr_document_versions`, `storage.objects` (Mig 21) | `tests/hr-documents-and-lifecycle-integration.test.mjs` (15 tests) |
| **6** | **Attendance & Geofencing** | **IMPLEMENTED AND LOCALLY VERIFIED** | `/attendance` | `attendance_records`, `office_geofences` (Migs 01, 10, 25) | `tests/attendance-module-integration.test.mjs` (17 tests) |
| **7** | **Attendance Regularisation** | **IMPLEMENTED AND LOCALLY VERIFIED** | `/attendance` | `attendance_regularisations`, `attendance_records` (Migs 10, 25) | `tests/attendance-module-integration.test.mjs` (6 tests) |
| **8** | **Leave Applications & Balances** | **IMPLEMENTED AND LOCALLY VERIFIED** | `/leave` | `leave_types`, `leave_requests`, `leave_ledger` (Migs 01, 15) | `tests/leave-management-integration.test.mjs` (23 tests) |
| **9** | **Field Visits Tracking** | **IMPLEMENTED AND LOCALLY VERIFIED** | `/activities/field-visits` | `field_visits`, `storage.objects` (Migs 01, 13, 14) | `tests/field-visits-and-tours-integration.test.mjs` (20 tests) |
| **10** | **Tour Plans & Expense Claims** | **IMPLEMENTED AND LOCALLY VERIFIED** | `/activities/tours` | `tour_plans`, `tour_reports`, `tour_claims` (Migs 01, 13, 14) | `tests/field-visits-and-tours-integration.test.mjs` (18 tests) |
| **11** | **Daily Activity Reports (DAR)** | **IMPLEMENTED AND LOCALLY VERIFIED** | `/activities/dar`, `/activities` | `daily_activities`, `work_plan_activities` (Migs 01, 11, 12) | `tests/work-planning-task-integration.test.mjs` (16 tests) |
| **12** | **Work Planning & Milestones** | **IMPLEMENTED AND LOCALLY VERIFIED** | `/tasks` | `work_plans`, `work_plan_activities` (Migs 11, 12) | `tests/work-planning-task-integration.test.mjs` (14 tests) |
| **13** | **Task Assignment & Tracking** | **IMPLEMENTED AND LOCALLY VERIFIED** | `/tasks` | `assigned_tasks`, `task_progress_updates` (Migs 11, 12) | `tests/work-planning-task-integration.test.mjs` (12 tests) |
| **14** | **Capacity Building Catalog & Needs** | **IMPLEMENTED AND LOCALLY VERIFIED** | `/performance`, `/training` | `trainings`, `training_needs`, `training_nominations`, `training_participations` (Migs 16, 17) | `tests/training-and-performance-integration.test.mjs` (28 tests) |
| **15** | **Performance & KRA Reviews** | **IMPLEMENTED AND LOCALLY VERIFIED** | `/performance` | `performance_periods`, `employee_kras`, `performance_reviews`, `kra_review_items` (Migs 16, 17) | `tests/training-and-performance-integration.test.mjs` (26 tests) |
| **16** | **Programme & SHG Linkage** | **IMPLEMENTED AND LOCALLY VERIFIED** | `/programme-linkage` | `shg_groups`, `enterprise_units`, `shg_members`, `programme_activity_linkages` (Mig 18) | `tests/programme-linkage-integration.test.mjs` (22 tests) |
| **17** | **Meetings & Action Tracking** | **IMPLEMENTED AND LOCALLY VERIFIED** | `/meetings` | `meetings`, `meeting_agenda_items`, `meeting_attendees`, `meeting_action_items` (Migs 19, 20) | `tests/meetings-and-action-tracking-integration.test.mjs` (24 tests) |
| **18** | **Lifecycle (Onboarding & Exit)** | **IMPLEMENTED AND LOCALLY VERIFIED** | `/lifecycle`, `/onboarding`, `/exit-management` | `onboarding_cases`, `employee_exit_cases`, `exit_clearance_items`, `employee_lifecycle_transitions` (Mig 21) | `tests/hr-documents-and-lifecycle-integration.test.mjs` (30 tests) |
| **19** | **Compliance & Rule Catalog** | **IMPLEMENTED AND LOCALLY VERIFIED** | `/compliance` | `compliance_rules`, `compliance_evaluations`, `compliance_exemptions` (Migs 22, 23) | `tests/compliance-and-notifications-integration.test.mjs` (18 tests) |
| **20** | **Notifications (In-App & Alerts)** | **IMPLEMENTED AND LOCALLY VERIFIED** | `/notifications` | `notifications`, `notification_templates`, `notification_preferences` (Migs 22, 23) | `tests/compliance-and-notifications-integration.test.mjs` (12 tests) |
| **21** | **Outbound Email & SMS Gateway** | **BLOCKED BY AN EXTERNAL DEPENDENCY** | Backend Service (`externalNotificationClient.ts`) | Provider Mock Gateways (Suppressed by default) | `tests/compliance-and-notifications-integration.test.mjs` (1 test) |
| **22** | **Executive Dashboards & Reports** | **IMPLEMENTED AND LOCALLY VERIFIED** | `/dashboard`, `/reports` | `mv_monthly_attendance_summary`, `fn_get_leave_ledger_summary`, `reportService.ts` (Migs 24, 25) | `tests/phase15-reporting-and-analytics.test.mjs` (18 tests) |
| **23** | **Search, Filtering, Pagination, Exports** | **IMPLEMENTED AND LOCALLY VERIFIED** | Across all table views | Client/Server Paginated APIs, `exportService.ts` (CSV & PDF) | `tests/phase15-reporting-and-analytics.test.mjs` (6 tests) |
| **24** | **Offline Sync & Storage Engine** | **IMPLEMENTED AND LOCALLY VERIFIED** | In-app offline banner, `/attendance` | IndexedDB, `localStorage`, `client_mutation_id`, `syncEngine.ts` (Migs 04, 10, 14, 17) | `tests/offline-sync.test.mjs` (15 tests) |
| **25** | **Unified Team Approvals Inbox** | **PARTIALLY IMPLEMENTED (Route 404)** | `href: "/approvals"` in nav (missing page) | Aggregates 6 approval tables (leave, attendance, tasks, tours, exit, kras) | Per-module tests pass; unified inbox UI page missing |
| **26** | **System Activity Audit Log UI** | **PARTIALLY IMPLEMENTED (Route 404)** | `href: "/audit"` in nav (missing page) | `system_activity_logs` (Migs 06, 07) | Triggers verified in DB; audit UI view missing |
| **27** | **User Settings & Preferences** | **PARTIALLY IMPLEMENTED** | TopHeader profile menu | Profile viewing supported; dedicated preferences page missing | Profile tests pass |

---

## 2. Seven-Role Permission & Scope Coverage

Every feature was audited across the 7 agreed organizational account roles:

```
+-----------------------------------------------------------------------------------------------------------------------+
|                                         ROLE-BASED SCOPE & PERMISSIONS MATRIX                                         |
+----+-------------------+--------------------+----------------------------------------+--------------------------------+
| #  | Account Role      | Organizational Scope| Primary Permitted Operations           | Strict Boundary Enforcements   |
+----+-------------------+--------------------+----------------------------------------+--------------------------------+
| 1  | SUPER_ADMIN       | Global / All Units | Full provisioning, accounts, all       | Cannot bypass RLS via client;  |
|    |                   |                    | modules, override view, master audit   | DB triggers enforce integrity. |
| 2  | PROGRAMME_MANAGER | SSP 2.0 Project    | Multi-district tour approval, work     | Scoped to assigned projects;   |
|    |                   | Boundary           | plans, training endorsements, reviews  | cannot view out-of-scope proj. |
| 3  | STATE_MANAGER     | Entire State       | State-wide dashboard, high-level       | Cannot self-approve leaves or  |
|    |                   | (Gujarat)          | approvals, tour oversight, MIS reports | regularizations.               |
| 4  | DISTRICT_MANAGER  | Assigned District  | District attendance regularisation,    | Denied visibility into other   |
|    |                   | (e.g. Dahod)       | tour approvals, work plans, field logs | non-assigned districts.        |
| 5  | BLOCK_MANAGER     | Assigned Block     | Block staff attendance, DAR approvals, | Denied visibility into other   |
|    |                   | (e.g. Jhalod)      | task assignments, SHG meetings review  | blocks; strictly isolated.     |
| 6  | MIS_MANAGER       | State / Multi-Proj | M&E read-only analytics, reports,      | PROHIBITED from approving,     |
|    |                   |                    | data exports, compliance monitoring    | editing, or creating records.  |
| 7  | EMPLOYEE          | Individual Staff   | GPS attendance punch, DAR submissions, | DENIED access to all peer data;|
|    |                   | Member             | field visits, tour claims, leave apply | strictly self-scoped records.  |
+----+-------------------+--------------------+----------------------------------------+--------------------------------+
```

### Server-Side vs UI-Only Enforcement Audit
- **Zero Client Trust:** No security boundary relies solely on UI conditionals or React state.
- **RLS Boundary:** Supabase PostgreSQL RLS policies evaluate `auth.uid()`, resolve the user's primary role via `employees.primary_role`, and join `employee_geography_mappings` and `employee_project_mappings`.
- **Database Trigger Boundaries:**
  - `trg_prevent_role_manipulation`: Rejects updates to `primary_role` if the modifier is not a `SUPER_ADMIN`.
  - `trg_prevent_regularisation_self_approval`: Blocks managers from self-approving their own regularisations.
  - `trg_prevent_leave_self_approval`: Blocks managers from self-approving their own leave applications.
  - `trg_prevent_compliance_self_exemption`: Blocks employees and managers from exempting themselves.
  - `trg_prevent_exit_self_clearance`: Blocks exiting employees from clearing their own clearance items.
  - `trg_prevent_kra_self_review`: Blocks employees from scoring their own performance reviews.

---

## 3. Workflow & Data Integrity Traceability

```
+---------------------------+-----------------------------------+-----------------------------------+-------------------+
| Workflow Domain           | User Journey Path                 | Data Integrity Mechanism          | Verification State|
+---------------------------+-----------------------------------+-----------------------------------+-------------------+
| GPS Attendance Punch      | PunchCard -> Geofence -> DB       | Haversine radius, grace period,   | VERIFIED          |
|                           |                                   | unique date-employee constraint   | (341/341 passed)  |
| Attendance Regularisation | Request -> Supervisor -> Approve  | Single pending per date, atomic   | VERIFIED          |
|                           |                                   | update to attendance record       |                   |
| Leave Application         | Apply -> Balance Check -> Approve | Atomic ledger debit, double-book  | VERIFIED          |
|                           |                                   | check, anti-self-approval         |                   |
| Tour Planning & Claims    | Plan -> Approval -> Report/Claims | Approved plan foreign key,        | VERIFIED          |
|                           |                                   | itemized expense reconciliation   |                   |
| Work Plans & Tasks        | Monthly Plan -> Tasks -> Updates  | Approved plan locked, progress    | VERIFIED          |
|                           |                                   | updates append-only history       |                   |
| Employee Exit & Assets    | Resignation -> Checklist -> Exit  | Zero cascade deletion, all items  | VERIFIED          |
|                           |                                   | cleared before deactivation       |                   |
| Performance Appraisal     | Goals -> Self Score -> Mgr Score  | Locked review permanent lock,     | VERIFIED          |
|                           |                                   | itemized KRA weightage integrity  |                   |
+---------------------------+-----------------------------------+-----------------------------------+-------------------+
```

