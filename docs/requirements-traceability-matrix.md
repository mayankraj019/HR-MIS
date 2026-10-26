# Enterprise HR MIS: Complete Requirement Traceability Matrix (RTM)

**Document Version:** 1.0.0  
**Project:** Human Resources Management Information System (HR MIS) — Swayamshree Project (SSP 2.0)  
**Organization:** BAIF Livelihoods (Gujarat) / BAIF Development Research Foundation  
**Status:** Complete Traceability Baseline  
**Date:** October 2026  

---

## 1. Traceability Framework & Methodology

The Requirement Traceability Matrix (RTM) provides bidirectional alignment from high-level company charters down to concrete engineering implementation details, database structures, security policies, and test acceptance criteria.

### Status Indicators:
- **`CONFIRMED`**: Requirement is fully specified in source documents and directly implementable via the proposed Next.js + Capacitor + Supabase architecture.
- **`NEEDS DECISION`**: Requirement is technically clear, but specific operational parameters (e.g., shifts, leave quotas, approval hierarchy, escalation thresholds) must be ratified by BAIF stakeholders.
- **`TECH VALIDATED`**: High-complexity architectural pattern (e.g., offline SQLite sync, background camera photo upload, biometric auth) requiring explicit implementation adherence.

---

## 2. Master Requirement Traceability Matrix

| Req ID | Requirement Description | Source | Priority | Proposed Implementation | Affected Modules | Acceptance Criteria | Dependencies | Validation Status |
|:---|:---|:---|:---:|:---|:---|:---|:---|:---:|
| **`FR-001`** | Primary credential authentication & account lifecycle | SRS v1.0, ToR §5 | **Must** | Supabase Auth (GoTrue) + PostgreSQL `users` table; JWT session tokens; locked account checks | Module 16 (User Mgmt / IAM) | Valid login yields JWT; deactivated account returns 403 Forbidden | None | `CONFIRMED` |
| **`FR-002`** | Role-based & geographical/project scoped access control | SRS v1.0, Matrix Sr 16 | **Must** | PostgreSQL Row Level Security (RLS) + JWT custom claims (`app_metadata`) + `user_roles` | Cross-Cutting / All Modules | User cannot query or mutate records outside assigned role/project/geography | `FR-001` | `CONFIRMED` |
| **`FR-003`** | Employee master profile management | SRS v1.0, Matrix Sr 1 | **Must** | Next.js Server Components + Supabase `employees` table + Scoped RLS + Hierarchy Triggers | Module 1 (Employee Master) | AC-01: Admin creates profile with 11 client fields; duplicate ID rejected (409); self-reporting blocked; cycles prevented; soft-deactivation enforced; 21 test categories verified | `FR-001`, `FR-002` | `IMPLEMENTED & VERIFIED` |
| **`FR-004`** | Linked employee context auto-population | SRS v1.0, Blueprint §1.1 | **Must** | Supabase Auth session resolver (`auth.uid()`) mapping to `employee_id` in Next.js context | Cross-Cutting / All Forms | Forms auto-bind employee ID without user typing; prevents proxy submissions | `FR-003` | `CONFIRMED` |
| **`FR-005`** | Dynamic dependent dropdown filtering | SRS v1.0, Matrix Sr 1-16 | **Must** | React Hook Form + TanStack Query cache + PostgreSQL foreign key integrity checks | All Forms (Modules 1–16) | AC-02: Parent change clears children; tampered payload rejected by backend (422) | Master Data Tables | `CONFIRMED` |
| **`FR-006`** | GPS attendance check-in & check-out | SRS v1.0, Matrix Sr 2 | **Must** | Capacitor Geolocation (`@capacitor/geolocation`) + Supabase `attendance_records` + RLS | Module 2 (Attendance) | AC-03: Single daily check-in with GPS coords; duplicate rejected; check-out updates duration | `FR-004`, `FR-028` | `TECH VALIDATED` |
| **`FR-007`** | Field visit logging with GPS & photo evidence | SRS v1.0, Matrix Sr 3 | **Must** | Capacitor Camera & Geolocation + Supabase `field_visits` + Supabase Storage bucket | Module 3 (Field Visits) | Visit captured with village, beneficiary, purpose, GPS, and compressed photo | `FR-004`, `FR-027`, `FR-028` | `CONFIRMED` |
| **`FR-008`** | Daily Activity Reporting (DAR) | SRS v1.0, Matrix Sr 3 | **Must** | Next.js / Capacitor form + Supabase `daily_activities` + local SQLite queue | Module 3 (Daily Activity) | Activity logged with duration, project, output, GPS; aggregates into date-wise report | `FR-004`, `FR-028` | `CONFIRMED` |
| **`FR-009`** | Tour plan submission and approval workflow | SRS v1.0, Matrix Sr 3 | **Must** | Next.js / Capacitor + Supabase `tour_plans` + Supabase Edge Function notifications | Module 3 (Tour Mgmt) | AC-05: Employee submits plan; manager approves/rejects; status updates auditable | `FR-004` | `CONFIRMED` |
| **`FR-010`** | Tour report submission against approved plan | SRS v1.0, Matrix Sr 3 | **Must** | Capacitor form + Supabase `tour_reports` + Supabase Storage for expense receipts | Module 3 (Tour Mgmt) | AC-05: Report links to approved plan; logs actual places, outcomes, expenses, photos | `FR-009`, `FR-027`, `FR-028` | `CONFIRMED` |
| **`FR-011`** | Leave application submission & routing | SRS v1.0, Matrix Sr 4 | **Must** | Next.js / Capacitor + Supabase `leave_requests` + Edge Function approval trigger | Module 4 (Leave Mgmt) | Employee selects leave type, dates; checks available balance; routes to manager | `FR-004`, `FR-012` | `CONFIRMED` |
| **`FR-012`** | Leave balance ledger, regularisation & cancellation | SRS v1.0, Matrix Sr 4 | **Must** | PostgreSQL atomic function `process_leave_approval()` + `leave_ledger` table | Module 4 (Leave Mgmt) | AC-06: Approval debits ledger atomically; rejection releases hold; cancellation audits | `FR-011` | `CONFIRMED` |
| **`FR-013`** | Training needs, nominations & participation | SRS v1.0, Matrix Sr 5 | **Must** | Next.js / Capacitor + Supabase `trainings`, `training_participations` + Storage | Module 5 (Training Mgmt) | Admin schedules training; employees nominated; certificates uploaded and verified | `FR-003`, `FR-020` | `CONFIRMED` |
| **`FR-014`** | KRA setting, periodic review & scoring | SRS v1.0, Matrix Sr 6 | **Must** | Next.js web portal + Supabase `employee_kras`, `kra_reviews` + Manager score forms | Module 6 (Performance / KRA) | Annual KRAs assigned with metrics; quarterly achievements logged with manager scores | `FR-003`, `FR-004` | `CONFIRMED` |
| **`FR-015`** | Work planning & task assignment / overdue tracking | SRS v1.0, Matrix Sr 7 | **Must** | Next.js / Capacitor + Supabase `work_plans`, `assigned_tasks` + pg_cron scheduler | Module 7 (Work Planning) | Manager assigns tasks with due date; employee updates progress; overdue flagged daily | `FR-004` | `CONFIRMED` |
| **`FR-016`** | Employee–Project & Geographic mapping | SRS v1.0, Matrix Sr 8 | **Must** | Supabase `employee_project_mappings`, `employee_geography_mappings` + RLS | Module 8 (Programme Linkage) | Employee assigned to Swayamshree Project, district, block; controls data visibility | `FR-002`, `FR-003` | `CONFIRMED` |
| **`FR-017`** | Beneficiary & Community Institution mapping | SRS v1.0, Matrix Sr 8 | **Must** | Supabase `beneficiaries`, `community_institutions` (SHGs/FPOs) + activity linkage | Module 8 (Programme Linkage) | Field activities link to specific SHG/FPO masters; deduplicated by institutional ID | Master Data | `CONFIRMED` |
| **`FR-018`** | Stakeholder convergence & internal meetings | SRS v1.0, Matrix Sr 9 | **Must** | Next.js / Capacitor + Supabase `external_meetings`, `internal_meetings`, `action_points` | Module 9 (Meetings) | External meeting records GPS, photo, attendees; internal meeting tracks action due dates | `FR-004`, `FR-027`, `FR-028` | `CONFIRMED` |
| **`FR-019`** | Employee periodic self-assessment | SRS v1.0, Matrix Sr 10 | **Must** | Next.js / Capacitor + Supabase `self_assessments` + manager review panel | Module 10 (Employee HR) | Employee submits self-rating and achievements against KRAs; manager adds remarks | `FR-014` | `CONFIRMED` |
| **`FR-020`** | Employee document repository & private access | SRS v1.0, Matrix Sr 11 | **Must** | Supabase Storage private bucket `employee-docs` + signed URLs (TTL 60s) + RLS | Module 11 (HR Documents) | AC-09: Unauthorised direct access blocked (403); authorised users receive signed link | `FR-002`, `NFR-13` | `TECH VALIDATED` |
| **`FR-021`** | Employee onboarding & joining checklist | SRS v1.0, Matrix Sr 12 | **Must** | Next.js onboarding wizard + Supabase `employee_onboarding_checklists` | Module 12 (Onboarding) | Checklist items verified (KYC, contract, bank details, assets); triggers activation | `FR-003`, `FR-020` | `CONFIRMED` |
| **`FR-022`** | Resignation, clearance & exit management | SRS v1.0, Matrix Sr 13 | **Must** | Next.js exit workflow + Supabase `employee_exits`, `clearance_items` | Module 13 (Exit Management) | Resignation submitted; notice tracked; multi-dept clearances completed; account locked | `FR-001`, `FR-003` | `CONFIRMED` |
| **`FR-023`** | Mandatory submission compliance monitoring | SRS v1.0, Matrix Sr 14 | **Must** | PostgreSQL view / function `check_submission_compliance()` + pg_cron alerts | Module 14 (HR Compliance) | System detects missing daily DAR or attendance; highlights non-compliant staff | `FR-006`, `FR-008` | `CONFIRMED` |
| **`FR-024`** | Automatic derived transactional reporting | SRS v1.0, Matrix Sr 15 | **Must** | Next.js analytical dashboards + PostgreSQL aggregated views (Attendance, DAR, Leave) | Module 15 (Reports) | AC-07: Reports calculate totals dynamically from approved transactions without re-entry | `FR-006`, `FR-008`, `FR-010` | `CONFIRMED` |
| **`FR-025`** | Authorised multi-format data export (XLSX, PDF) | SRS v1.0, Matrix Sr 15 | **Must** | Next.js Server Actions on Vercel (`exceljs`, `@react-pdf/renderer`) + Audit Log | Module 15 (Reports & Export) | AC-07: Filtered datasets exported to XLSX/PDF; enforces same RLS bounds; logs export event | `FR-002`, `FR-024`, `FR-026` | `CONFIRMED` |
| **`FR-026`** | Immutable system activity audit logging | SRS v1.0, Matrix Sr 16 | **Must** | PostgreSQL trigger function `audit_trigger_handler()` on all tables → `audit_logs` | Cross-Cutting / All Modules | AC-10: Trigger captures actor, action, old_data, new_data; update/delete revoked | DB Engine | `CONFIRMED` |
| **`FR-027`** | Photo evidence capture & compression | SRS v1.0, Matrix Sr 1-13 | **Must** | Capacitor Camera (`@capacitor/camera`) + client-side canvas compression (< 1MB) | Modules 1, 3, 5, 6, 7, 9, 10, 11, 12, 13 | Camera photos compressed locally; EXIF timestamp recorded; uploaded to Supabase Storage | Native Camera API | `TECH VALIDATED` |
| **`FR-028`** | Offline data persistence & deterministic sync | SRS v1.0, Matrix Sr 2-14 | **Must** | `@capacitor-community/sqlite` + Outbox sync table + UUIDv7 + network listener | All 18 Offline Forms | AC-04: Offline form saved locally; persists on reboot; auto-syncs when online | Local SQLite Engine | `TECH VALIDATED` |
| **`FR-029`** | Automated notifications (Push, Email, In-App) | SRS v1.0 §6 | **Should** | Supabase Database Webhooks → Edge Functions → Firebase Cloud Messaging / Resend | All Workflow Modules | Approvers notified of pending items; employees receive approval/rejection alerts | Third-Party Gateway | `NEEDS DECISION` |
| **`FR-030`** | Form draft saving & validation feedback | SRS v1.0 §6 | **Should** | React Hook Form + Zod schema validation + LocalStorage / SQLite draft store | All Form Modules | Incomplete multi-step forms saved as local drafts; field errors highlighted inline | UI Framework | `CONFIRMED` |
| **`FR-031`** | Server-side pagination, search & multi-filtering | SRS v1.0 §6 | **Should** | Next.js URL query params + PostgreSQL B-tree indexed `LIMIT`/`OFFSET` queries | All List & Report Views | Fast search across 10,000+ records; sub-300ms pagination response | DB Indexes | `CONFIRMED` |
| **`FR-032`** | Role-tailored executive KPI dashboards | SRS v1.0 §6 | **Confirm** | Next.js Server Components + Recharts / Tremor + cached aggregated views | Executive / Manager Views | Summarizes compliance %, pending approvals, field visits, leave count | Stakeholder Sign-off | `NEEDS DECISION` |
| **`FR-033`** | Master data bulk import utility | SRS v1.0 §6 | **Confirm** | Next.js Server Action + `xlsx` parser + PostgreSQL batch upsert transaction | Administrative Module | HR Admin imports legacy employee roster via CSV with row-by-row error validation | Migration Scripts | `NEEDS DECISION` |
| **`FR-034`** | Configurable multi-level approval hierarchies | SRS v1.0 §6 | **Confirm** | PostgreSQL `workflow_definitions` & `workflow_steps` + Edge Function engine | Workflows (Leave, Tour) | Supports multi-level sign-offs (e.g. Line Manager → Project Manager → Regional Director) | Policy Approval | `NEEDS DECISION` |

---

## 3. Non-Functional Requirements (NFR) Traceability

| NFR ID | Target / Threshold | Architectural Solution | Acceptance Verification | Status |
|:---|:---|:---|:---|:---:|
| **`NFR-01`** | 95% API calls < 300ms; UI load < 1.5s | Next.js Edge routing, Vercel CDN, PostgreSQL indexed foreign keys, TanStack cache | Lighthouse audit > 90; Postman API load test p95 < 300ms | `CONFIRMED` |
| **`NFR-02`** | 99.5% monthly service availability | Vercel Global Edge Network + Supabase Multi-AZ managed PostgreSQL | Monthly uptime monitoring via external synthetic ping (BetterUptime) | `CONFIRMED` |
| **`NFR-03`** | Scalable to 5,000+ staff, 100K+ entries | PostgreSQL connection pooling (Supavisor), pagination, JSONB data decoupling | Benchmark synthetic load test of 500 concurrent submissions | `CONFIRMED` |
| **`NFR-04`** | Zero-trust, TLS 1.3, AES-256, RLS | Supabase SSL, encrypted DB volumes, Row Level Security on 100% of tables | Security penetration test; automated RLS policy leak checks | `CONFIRMED` |
| **`NFR-05`** | Data privacy & DPDP Act compliance | Private Supabase Storage buckets, field-level access mask for financial/PII data | Unauthorised employee profile scrape returns 403 Forbidden | `CONFIRMED` |
| **`NFR-06`** | ACID transactional integrity | PostgreSQL explicit transactions (`BEGIN ... COMMIT`) for leave and approvals | Automated concurrency stress test with duplicate approval calls | `CONFIRMED` |
| **`NFR-07`** | Offline local resilience | SQLite via `@capacitor-community/sqlite` + Outbox sync engine + retry loop | Airplane mode kill-and-restart test; zero data loss verified | `TECH VALIDATED` |
| **`NFR-08`** | Immutable tamper-evident audit logs | DB triggers writing to append-only table; revoked UPDATE/DELETE privileges | SQL `DELETE FROM system_activity_logs` command rejected by engine | `CONFIRMED` |
| **`NFR-09`** | Field-friendly UX & accessibility | Tailwind CSS mobile design tokens; WCAG 2.1 AA; touch targets >= 48px | Automated Axe-core accessibility scan; field usability trial | `CONFIRMED` |
| **`NFR-10`** | Cross-platform compatibility | Evergreen desktop browsers + Android 10+ and iOS 15+ native Capacitor builds | Physical device test on budget Android (4GB RAM) and iPhone | `CONFIRMED` |
| **`NFR-11`** | Backup RPO < 24h, RTO < 2h | Supabase automated daily backups + Point-In-Time Recovery (PITR) + dump script | Drill: restore backup to staging environment within 45 minutes | `CONFIRMED` |
| **`NFR-12`** | Maintainability & typed contracts | Shared TypeScript interfaces across Next.js and Supabase types via `supabase gen` | Automated CI pipeline with zero TypeScript compiler errors | `CONFIRMED` |
| **`NFR-13`** | Secure file handling & signed URLs | Supabase Storage signed URLs with 60s TTL; client-side photo compression | Direct asset download without JWT fails with 403 | `CONFIRMED` |
| **`NFR-14`** | Timestamps & localization | Database stores UTC `TIMESTAMPTZ`; UI formats in IST (`Asia/Kolkata`, UTC+05:30) | Date comparison tests across daylight boundaries; IST verified | `CONFIRMED` |
