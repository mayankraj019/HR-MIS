# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Complete Route & Business Module Inventory

**Document Reference:** `docs/route-and-module-inventory.md`  
**Phase:** Phase 20B — Independent Verification  
**Auditor Roles:** Principal Software Architect, Senior Full-Stack Engineer, QA Lead  
**Last Updated:** November 10, 2026  
**Repository Branch:** `main`  

---

## 1. Executive Summary

This document provides a normalized, comprehensive inventory of all application routes, components, authorization enforcement locations, database dependencies, automated test coverage, and build statuses across the BAIF SSP 2.0 HR MIS codebase.

### Route Metrics Summary:
* **Physical Route Files (`page.tsx`):** 28 routes
* **Next.js Production Compiled Routes (`next build`):** 32 routes
* **Mobile Static Prerendered HTML Files (`out/`):** 32 HTML exports
* **Navigation Href Coverage (`src/config/navigation.ts`):** 100% (18/18 navigation links point to existing physical routes)
* **Dead-End / 404 Navigation Routes:** Exactly **0** (All previous gaps `/approvals`, `/audit`, `/settings` resolved in Phase 20A)

---

## 2. Normalized Route Inventory

```
Route Types:
- [STATIC]: Prerendered static content at build time (○ in Next.js)
- [SSG]: Static-Site Generated with dynamic parameters (● in Next.js)
- [REDIRECT]: Top-level conditional routing
```

| # | Route Path | Type | Associated Module | Allowed Roles | Auth Enforcement Location | Primary Implementation File | Key Database Dependencies | Test Coverage Reference | Build Status | Functional Status |
|---|---|:---:|---|---|---|---|---|---|:---:|:---:|
| **1** | `/` | `[REDIRECT]` | Authentication | All 7 Roles | `src/app/page.tsx` (Client session redirect to `/dashboard` or `/login`) | `src/app/page.tsx` | `auth.users` | `tests/auth.test.mjs` | Compiled | **VERIFIED** |
| **2** | `/login` | `[STATIC]` | Authentication | Public / All | Client Guard: Redirects authenticated sessions to `/dashboard` | `src/app/login/page.tsx` | `auth.users`, `employees` | `tests/auth.test.mjs` | Compiled | **VERIFIED** |
| **3** | `/dashboard` | `[STATIC]` | Core / Executive | All 7 Roles | Client session guard + role-filtered KPI tiles | `src/app/dashboard/page.tsx` | `employees`, `attendance_records`, `leave_requests`, `assigned_tasks` | `tests/auth.test.mjs`, `tests/phase15-reporting-and-analytics.test.mjs` | Compiled | **VERIFIED** |
| **4** | `/employees` | `[STATIC]` | Employee Master | `SUPER_ADMIN`, `PROGRAMME_MANAGER`, `STATE_MANAGER`, `DISTRICT_MANAGER`, `BLOCK_MANAGER`, `MIS_MANAGER` | Client route guard + Supabase RLS (`employees_select_policy`) | `src/app/employees/page.tsx` | `employees`, `employee_geography_mappings`, `employee_project_mappings` | `tests/employee-master-integration.test.mjs` | Compiled | **VERIFIED** |
| **5** | `/employees/[id]` | `[SSG]` | Employee Master | All 7 Roles (Self or Scoped Manager) | Client ID resolution + Server RLS scoping | `src/app/employees/[id]/page.tsx` | `employees`, `employee_geography_mappings`, `employee_hr_documents`, `system_activity_logs` | `tests/employee-master-integration.test.mjs` | Compiled | **VERIFIED** |
| **6** | `/attendance` | `[STATIC]` | Attendance | `EMPLOYEE`, `BLOCK_MANAGER`, `DISTRICT_MANAGER`, `STATE_MANAGER`, `PROGRAMME_MANAGER`, `SUPER_ADMIN` | Client GPS capture guard + DB geofence check + RLS | `src/app/attendance/page.tsx` | `attendance_records`, `attendance_regularisations` | `tests/attendance-module-integration.test.mjs` | Compiled | **VERIFIED** |
| **7** | `/leave` | `[STATIC]` | Leave Management | All 7 Roles | Client entitlement validation + Server RLS + Atomic DB ledger triggers | `src/app/leave/page.tsx` | `leave_types`, `leave_requests`, `leave_ledger` | `tests/leave-management-integration.test.mjs` | Compiled | **VERIFIED** |
| **8** | `/activities` | `[STATIC]` | Field Operations | `EMPLOYEE`, `BLOCK_MANAGER`, `DISTRICT_MANAGER`, `PROGRAMME_MANAGER`, `SUPER_ADMIN` | Client role gating + RLS | `src/app/activities/page.tsx` | `daily_activities`, `field_visits`, `tour_plans` | `tests/work-planning-task-integration.test.mjs` | Compiled | **VERIFIED** |
| **9** | `/activities/dar` | `[STATIC]` | Daily Activity Reports | `EMPLOYEE`, `BLOCK_MANAGER`, `DISTRICT_MANAGER` | Client form validation (0.1–24h) + RLS isolation | `src/app/activities/dar/page.tsx` | `daily_activities`, `planned_activities` | `tests/work-planning-task-integration.test.mjs` | Compiled | **VERIFIED** |
| **10** | `/activities/field-visits` | `[STATIC]` | Field Visits | `EMPLOYEE`, `BLOCK_MANAGER`, `DISTRICT_MANAGER`, `PROGRAMME_MANAGER`, `SUPER_ADMIN` | GPS capture check + Photo attachment guard + RLS | `src/app/activities/field-visits/page.tsx` | `field_visits`, `community_institutions`, `beneficiaries` | `tests/field-visits-and-tours-integration.test.mjs` | Compiled | **VERIFIED** |
| **11** | `/activities/tours` | `[STATIC]` | Tour Management | `EMPLOYEE`, `BLOCK_MANAGER`, `DISTRICT_MANAGER`, `PROGRAMME_MANAGER`, `SUPER_ADMIN` | Advance approval state machine + expense validation + RLS | `src/app/activities/tours/page.tsx` | `tour_plans`, `tour_reports` | `tests/field-visits-and-tours-integration.test.mjs` | Compiled | **VERIFIED** |
| **12** | `/tasks` | `[STATIC]` | Work Planning & Tasks | `EMPLOYEE`, `BLOCK_MANAGER`, `DISTRICT_MANAGER`, `PROGRAMME_MANAGER`, `SUPER_ADMIN` | Subordinate delegation checks + Anti-self-approval + RLS | `src/app/tasks/page.tsx` | `work_plans`, `planned_activities`, `assigned_tasks`, `task_progress_updates` | `tests/work-planning-task-integration.test.mjs` | Compiled | **VERIFIED** |
| **13** | `/programme-linkage` | `[STATIC]` | Programme Linkage | `EMPLOYEE`, `BLOCK_MANAGER`, `DISTRICT_MANAGER`, `PROGRAMME_MANAGER`, `SUPER_ADMIN`, `MIS_MANAGER` | Geographic & Project scoping via RLS | `src/app/programme-linkage/page.tsx` | `community_institutions`, `beneficiaries`, `activity_beneficiary_linkages` | `tests/programme-linkage-integration.test.mjs` | Compiled | **VERIFIED** |
| **14** | `/meetings` | `[STATIC]` | Meetings & Action Items | `EMPLOYEE`, `BLOCK_MANAGER`, `DISTRICT_MANAGER`, `PROGRAMME_MANAGER`, `SUPER_ADMIN` | Participant validation + Action due date tracking + RLS | `src/app/meetings/page.tsx` | `meetings`, `meeting_participants`, `meeting_action_items`, `meeting_history` | `tests/meetings-and-action-tracking-integration.test.mjs` | Compiled | **VERIFIED** |
| **15** | `/performance` | `[STATIC]` | Performance Management | All 7 Roles | Role separation (Self vs Manager scoring) + Permanent Lock trigger | `src/app/performance/page.tsx` | `performance_periods`, `employee_kras`, `performance_reviews`, `kra_review_items` | `tests/training-and-performance-integration.test.mjs` | Compiled | **VERIFIED** |
| **16** | `/training` | `[STATIC]` | Capacity Building | All 7 Roles | Nomination approval lifecycle + Certificate bucket RLS | `src/app/training/page.tsx` | `trainings`, `training_needs`, `training_nominations`, `training_participations` | `tests/training-and-performance-integration.test.mjs` | Compiled | **VERIFIED** |
| **17** | `/compliance` | `[STATIC]` | HR Compliance | `SUPER_ADMIN`, `PROGRAMME_MANAGER`, `STATE_MANAGER`, `DISTRICT_MANAGER`, `MIS_MANAGER` | Managerial rule access + Anti-self-exemption trigger + RLS | `src/app/compliance/page.tsx` | `compliance_rules`, `compliance_evaluations`, `compliance_exemptions` | `tests/compliance-and-notifications-integration.test.mjs` | Compiled | **VERIFIED** |
| **18** | `/notifications` | `[STATIC]` | In-App Alerts | All 7 Roles | Strict self-scoped read/update RLS (`notifications_user_isolation`) | `src/app/notifications/page.tsx` | `notifications`, `notification_delivery_attempts` | `tests/compliance-and-notifications-integration.test.mjs` | Compiled | **VERIFIED** |
| **19** | `/reports` | `[STATIC]` | Reports & Analytics | `SUPER_ADMIN`, `PROGRAMME_MANAGER`, `STATE_MANAGER`, `DISTRICT_MANAGER`, `BLOCK_MANAGER`, `MIS_MANAGER` | Role-based geographic scoping + CSV export sanitization + RLS | `src/app/reports/page.tsx` | `attendance_records`, `leave_requests`, `daily_activities`, `field_visits` | `tests/phase15-reporting-and-analytics.test.mjs` | Compiled | **VERIFIED** |
| **20** | `/documents` | `[STATIC]` | Employee KYC | `EMPLOYEE` | Self-uploaded documents view + RLS | `src/app/documents/page.tsx` | `employee_documents` | `tests/hr-documents-and-lifecycle-integration.test.mjs` | Compiled | **VERIFIED** |
| **21** | `/hr-documents` | `[STATIC]` | HR Document Vault | `SUPER_ADMIN`, `PROGRAMME_MANAGER`, `STATE_MANAGER`, `DISTRICT_MANAGER` (and Employee self-view) | Magic-byte pre-upload validator + Private bucket signed URLs + RLS | `src/app/hr-documents/page.tsx` | `employee_hr_documents`, `storage.objects` | `tests/hr-documents-and-lifecycle-integration.test.mjs`, `tests/phase20b-mobile-and-storage-security.test.mjs` | Compiled | **VERIFIED** |
| **22** | `/lifecycle` | `[STATIC]` | Lifecycle Hub | `SUPER_ADMIN`, `PROGRAMME_MANAGER`, `STATE_MANAGER`, `DISTRICT_MANAGER` | Gated managerial overview | `src/app/lifecycle/page.tsx` | `onboarding_cases`, `employee_exit_cases` | `tests/hr-documents-and-lifecycle-integration.test.mjs` | Compiled | **VERIFIED** |
| **23** | `/onboarding` | `[STATIC]` | Onboarding | `SUPER_ADMIN`, `PROGRAMME_MANAGER`, `STATE_MANAGER`, `DISTRICT_MANAGER` | Multi-step milestone verification + Activation separation | `src/app/onboarding/page.tsx` | `onboarding_cases`, `onboarding_checklist_items` | `tests/hr-documents-and-lifecycle-integration.test.mjs` | Compiled | **VERIFIED** |
| **24** | `/exit-management` | `[STATIC]` | Exit Management | `SUPER_ADMIN`, `PROGRAMME_MANAGER`, `STATE_MANAGER`, `DISTRICT_MANAGER` (and exiting employee self-view) | Multi-department clearance + Anti-self-clearance + Deactivation trigger | `src/app/exit-management/page.tsx` | `employee_exit_cases`, `exit_clearance_items`, `employee_lifecycle_transitions` | `tests/hr-documents-and-lifecycle-integration.test.mjs` | Compiled | **VERIFIED** |
| **25** | `/admin/accounts` | `[STATIC]` | User Administration | `SUPER_ADMIN` | Strict `SUPER_ADMIN` role check in UI + RLS (`account_requests_admin_manage`) | `src/app/admin/accounts/page.tsx` | `account_requests`, `employees` | `tests/auth.test.mjs`, `tests/phase20a-navigation-and-hardening.test.mjs` | Compiled | **VERIFIED** |
| **26** | `/approvals` | `[STATIC]` | Team Approvals Inbox | `SUPER_ADMIN`, `PROGRAMME_MANAGER`, `STATE_MANAGER`, `DISTRICT_MANAGER`, `BLOCK_MANAGER` | Managerial role gate + UI Anti-Self-Approval block (`SEC-03/07/11`) + RLS | `src/app/approvals/page.tsx` | `leave_requests`, `attendance_regularisations`, `tour_plans`, `work_plans`, `employee_exit_cases` | `tests/phase20a-navigation-and-hardening.test.mjs` | Compiled | **VERIFIED** |
| **27** | `/audit` | `[STATIC]` | Forensic Audit Logs | `SUPER_ADMIN`, `MIS_MANAGER` | Strict Governance role check in UI + DB read-only RLS | `src/app/audit/page.tsx` | `system_activity_logs` | `tests/phase20a-navigation-and-hardening.test.mjs` | Compiled | **VERIFIED** |
| **28** | `/settings` | `[STATIC]` | User Preferences | All 7 Roles | Client session guard + Local storage settings persistence | `src/app/settings/page.tsx` | `employees` | `tests/phase20a-navigation-and-hardening.test.mjs` | Compiled | **VERIFIED** |

---

## 3. Framework & Static Prerendered Routes

| Route | Purpose | Build Output | Verification Status |
|---|---|:---:|:---:|
| `/_not-found` | Global 404 handler for invalid URLs | Prerendered HTML | **VERIFIED** |
| `/icon.png` | Native favicon & Capacitor app icon | Static Binary Asset | **VERIFIED** |
| `/employees/me` | Current user profile alias resolved via `[id]` static params | Prerendered HTML | **VERIFIED** |
| `/404.html` | Static web export fallback for direct deep linking in Capacitor | Prerendered HTML | **VERIFIED** |

---

## 4. Architectural Enforcement Verification

For every route in the inventory, security is enforced across three defense tiers:
1. **Tier 1 (Client Routing Guard):** `useAuth()` hook evaluates authentication state. Unauthenticated requests are redirected to `/login`. Unauthorized roles render an access-denied state with explicit organizational contact directives.
2. **Tier 2 (Server / API Guard):** Next.js service calls pass through domain error classes (`AuthenticationError`, `AuthorizationError`, `ValidationError`).
3. **Tier 3 (PostgreSQL Database Engine):** 100% of underlying tables have Row-Level Security enabled (`relrowsecurity = TRUE`). All queries and mutations evaluate `auth.uid()`, join `employees.primary_role`, and check geographic and project assignment mappings. Client-side role overrides are strictly rejected by database trigger `trg_prevent_role_manipulation`.
