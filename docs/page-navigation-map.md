# Enterprise HR MIS: Page and Navigation Hierarchy Map

**Document Version:** 1.0.0  
**Project:** Human Resources Management Information System (HR MIS) — Swayamshree Project (SSP 2.0)  
**Organization:** BAIF Livelihoods (Gujarat) / BAIF Development Research Foundation  
**Status:** Approved Navigation Architecture Baseline  
**Date:** October 2026  

---

## 1. Global Navigation Topology

The HR MIS delivers a role-scoped navigation architecture strictly adhering to Section 3 and Section 13.1 of the approved SRS. The system exposes **11 navigation groups** across **24 distinct page routes**, customized dynamically based on the authenticated user's assigned role and scope.

```mermaid
graph TD
    Root["HR MIS Application Shell"]

    subgraph NavGroups ["Primary Navigation Groups (SRS §13.1)"]
        G01["1. Overview / Home"]
        G02["2. Field Operations"]
        G03["3. Approvals & Workflows"]
        G04["4. Employee Master & Hierarchy"]
        G05["5. Talent & Performance"]
        G06["6. HR Lifecycle & Documents"]
        G07["7. Governance & Compliance"]
        G08["8. Analytics & Reports"]
        G09["9. System Administration"]
    end

    Root --> G01
    Root --> G02
    Root --> G03
    Root --> G04
    Root --> G05
    Root --> G06
    Root --> G07
    Root --> G08
    Root --> G09

    G01 --> R01["/dashboard (Role-specific KPIs & Pending Tasks)"]
    G02 --> R02["/attendance (GPS Check-In & Check-Out)"]
    G02 --> R03["/activities/field-visits (Visit Logging with Photos)"]
    G02 --> R04["/activities/dar (Daily Activity Reporting)"]
    G02 --> R05["/activities/tours (Tour Plans & Expense Reports)"]
    G03 --> R06["/approvals (Manager & HR Approval Inbox)"]
    G03 --> R07["/leave (Leave Applications & Balance Ledger)"]
    G03 --> R08["/tasks (Work Plans & Assigned Tasks)"]
    G04 --> R09["/employees (Employee Directory & Master Record)"]
    G04 --> R10["/programme-linkage (Project & SHG/FPO Mapping)"]
    G05 --> R11["/performance (KRA Setting, Achievements & Reviews)"]
    G05 --> R12["/training (Needs Nomination & Training Records)"]
    G06 --> R13["/lifecycle (Onboarding Checklists & Exit Clearances)"]
    G06 --> R14["/documents (Private Document Vault)"]
    G07 --> R15["/compliance (Mandatory Submission Tracking)"]
    G08 --> R16["/reports (Interactive MIS Reports & Excel/PDF Exports)"]
    G09 --> R17["/audit (Immutable Activity Logs)"]
    G09 --> R18["/admin/roles (RBAC & Permission Scoping)"]
```

---

## 2. Role-by-Role Navigation Sitemap

### 2.1. Role: Employee / Field Staff
*Primary Form Factor: Mobile Native (Capacitor) & Desktop Responsive*
- **Primary Mobile Bottom Bar**:
  1. `Home` (`/dashboard`): Attendance widget, today's pending tasks, sync status.
  2. `Attendance` (`/attendance`): GPS check-in/out button, attendance log.
  3. `Field Visit` (`/activities/field-visits`): Visit form, camera evidence, village selector.
  4. `Approvals/Leave` (`/leave`): Apply leave, view ledger balances.
  5. `More Menu`: Drawer opening full navigation.
- **Full Navigation Group Access**:
  - `/dashboard`: Personal work queue.
  - `/attendance`: Check-in, check-out, monthly working days.
  - `/activities/field-visits`: Field visit submissions (Offline capable).
  - `/activities/dar`: Daily activity reporting (Offline capable).
  - `/activities/tours`: Tour plans and tour reports (Offline capable).
  - `/leave`: Leave application and balance regularisation (Offline capable).
  - `/tasks`: Assigned tasks and weekly work plans.
  - `/performance`: Personal KRA achievements and self-assessment form.
  - `/training`: Training participation history and certificates.
  - `/documents`: Personal document vault (read-only).

### 2.2. Role: Reporting Manager
*Primary Form Factor: Desktop & Mobile Native*
- **Additional Navigation Groups**:
  - `/approvals`: Consolidated Team Approval Inbox (Leave, Tour Plans, Work Plans) with one-click approve and auditable rejection modal.
  - `/tasks/assign`: Task assignment wizard with priority and due date tracking.
  - `/team/attendance`: Team attendance register and field movement dashboard.
  - `/performance/reviews`: Quarterly KRA evaluation and review scoring panel.
  - `/reports`: Team operational activity and attendance reports.

### 2.3. Role: HR Officer / Administrator
*Primary Form Factor: Desktop Web Portal (Next.js on Vercel)*
- **Primary Desktop Sidebar Groups**:
  - `/dashboard`: Organization HR overview (headcount, attendance compliance %, pending clearances).
  - `/employees`: Employee Master Directory (CRUD, designation, reporting manager, project assignments).
  - `/lifecycle/onboarding`: Joining checklist verification and employee activation wizard.
  - `/lifecycle/exit`: Resignation processing, departmental clearance checklist, and asset return.
  - `/leave/admin`: Leave policy quotas, manual ledger adjustments, and holiday calendar setup.
  - `/documents/admin`: Private HR document vault with upload and verification controls.
  - `/training/admin`: Training needs consolidation, scheduling, and certificate issuance.
  - `/compliance`: Submission compliance monitor (flags missing attendance/DAR).
  - `/reports`: Organization-wide MIS reports and filtered Excel/PDF data exports.
  - `/audit`: Read-only system activity log inspection.

### 2.4. Role: Project / Programme Coordinator (Swayamshree Project 2.0)
*Primary Form Factor: Desktop & Tablet*
- **Navigation Scope**:
  - `/programme-linkage/employees`: Map staff to Swayamshree Project and designated districts/blocks.
  - `/programme-linkage/institutions`: Beneficiary, SHG, and FPO master linkage.
  - `/activities/project-overview`: Project-wide field visits, convergence meetings, and village coverage heatmaps.
  - `/reports/project`: Project milestone tracking and fund/activity expenditure reports.

### 2.5. Role: State / District / Block Coordinator
*Primary Form Factor: Desktop & Tablet*
- **Navigation Scope**:
  - Restricts all visible rosters, attendance logs, and submissions strictly to assigned administrative geography (e.g. Dahod District).
  - Geographic compliance monitor: tracks block-level DAR submission rates and field visit quotas.

### 2.6. Role: Senior Management
*Primary Form Factor: Desktop & Tablet (Read-Only)*
- **Navigation Scope**:
  - `/dashboard/executive`: High-level operational summary KPIs, cross-district comparisons, and workforce metrics.
  - `/reports/executive`: Consolidated reports across projects and geography.
  - `/reports/export`: Filtered data exports with auditable export logging.

### 2.7. Role: System Administrator
*Primary Form Factor: Desktop Web Portal*
- **Navigation Scope**:
  - `/admin/accounts`: User account provisioning, password reset, account status locks.
  - `/admin/roles`: RBAC permissions and project/geography scoping assignments.
  - `/admin/config`: Master geography tables (State, District, Block, Village) and project codes.
  - `/admin/sync-queue`: Inspection of pending offline mutations and sync conflict resolution.
  - `/audit`: Complete tamper-evident system activity audit logs (`system_activity_logs`).
