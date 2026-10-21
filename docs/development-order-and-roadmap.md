# Enterprise HR MIS: Recommended Development Order & Roadmap

**Document Version:** 1.0.0  
**Project:** Human Resources Management Information System (HR MIS) — Swayamshree Project (SSP 2.0)  
**Organization:** BAIF Livelihoods (Gujarat) / BAIF Development Research Foundation  
**Developer Profile:** Mayank Raj (SDE Intern / Developer)  
**Status:** Engineering Execution Roadmap  
**Date:** October 2026  

---

## 1. Phased Delivery Overview Aligned with Terms of Reference (ToR)

The development roadmap is structured into **two primary contract milestones** as mandated by the approved Terms of Reference (ToR), broken down into **6 testable engineering sprints**:

```mermaid
gantt
    title HR MIS Engineering Roadmap (Oct - Dec 2026)
    dateFormat  YYYY-MM-DD
    section Phase 1: Planning
    Sprint 0: Requirements & Architecture Sign-off  :done, s0, 2026-10-14, 2026-10-21
    section Part 1 Milestone (Due: 15 Nov 2026)
    Sprint 1: Supabase Foundations, IAM & Master Data :active, s1, 2026-10-22, 2026-10-31
    Sprint 2: GPS Attendance, Field Visits & Offline Sync :s2, 2026-11-01, 2026-11-08
    Sprint 3: DAR, Tour Plans, Tour Reports & Part 1 UAT :s3, 2026-11-09, 2026-11-15
    section Part 2 Milestone (Due: 15 Dec 2026)
    Sprint 4: Leave Ledger, Work Planning & Meetings    :s4, 2026-11-16, 2026-11-28
    Sprint 5: KRA, Training, Onboarding, Exit & Docs     :s5, 2026-11-29, 2026-12-08
    Sprint 6: Compliance, Reports, Exports & Store Go-Live:s6, 2026-12-09, 2026-12-15
    section Post-Launch
    15-Day Free Testing Period                         :crit, post1, 2026-12-16, 2026-12-31
    3-Month Compulsory Maintenance Period (₹8k/mo)     :crit, post2, 2027-01-01, 2027-03-31
```

---

## 2. Sprint-by-Sprint Engineering Breakdown

### Part 1: Core Operations & Field Mobile Engine (Target: 15 November 2026)

#### Sprint 1: Supabase Core Foundations, IAM & Master Data (22 Oct – 31 Oct)
- **Primary Objectives**:
  - Initialize Supabase project, establish database connection pooling, and configure authentication.
  - Execute PostgreSQL schema migrations for Geography (State, District, Block, Village) and Projects (`SSP-2.0`).
  - Deploy `employees`, `user_roles`, and `system_activity_logs` tables.
  - Implement zero-trust RLS policies and audit trail triggers.
  - Build Employee Master profile screen and dependent dropdown filters in Next.js.
- **Key Deliverables**:
  - Working Supabase project with automated migrations (`/supabase/migrations/`).
  - Web Employee Directory & Profile Form with dependent dropdowns (`SCR-EMP-001`).
  - RLS helper functions tested via automated SQL scripts.
- **Definition of Done (DoD)**: HR Admin can create an employee; duplicate employee IDs are rejected; audit log captures the insert; dependent dropdowns populate correctly.

#### Sprint 2: GPS Attendance, Field Visits & Offline SQLite Engine (01 Nov – 08 Nov)
- **Primary Objectives**:
  - Configure Capacitor 6+ in Next.js project with `@capacitor/geolocation`, `@capacitor/camera`, and `@capacitor-community/sqlite`.
  - Implement local SQLite database schema and outbox synchronization queue (`local_sync_outbox`).
  - Build Mobile GPS Check-In and Check-Out interface with accuracy verification.
  - Build Field Visit Form with camera photo capture, village dropdown, and offline caching.
  - Implement two-phase synchronization protocol (upload photo to Supabase Storage → replay mutation to PostgreSQL).
- **Key Deliverables**:
  - Capacitor Android & iOS builds running on physical mobile devices.
  - Functional Attendance Screen with GPS capture (`SCR-ATT-001`).
  - Field Visit submission functioning 100% in Airplane Mode.
- **Definition of Done (DoD)**: Field staff in Airplane Mode can mark attendance and log field visits with photos; turning on Wi-Fi automatically syncs records to Supabase with zero duplicate entries.

#### Sprint 3: DAR, Tour Plans, Tour Reports & Part 1 Milestone UAT (09 Nov – 15 Nov)
- **Primary Objectives**:
  - Build Daily Activity Reporting (DAR) form with duration validation, project linkage, and offline queue.
  - Build Tour Plan submission form and manager approval/rejection workflow.
  - Build Tour Report form linked to approved Tour Plan, capturing actual visits, outcomes, expenses, and receipt photos.
  - Conduct end-to-end Part 1 UAT with BAIF stakeholders.
- **Key Deliverables**:
  - DAR interface (`SCR-ACT-001`) and Tour Management interfaces (`SCR-TOUR-001/002`).
  - Part 1 demonstration build deployed on Vercel (web) and Android APK (mobile).
  - Part 1 UAT sign-off document for BAIF management review.
- **Definition of Done (DoD)**: All Part 1 deliverables verified by BAIF; Part 1 milestone payment trigger (30% / ₹10,500) achieved.

---

### Part 2: Talent Lifecycle, Governance, Analytics & Go-Live (Target: 15 December 2026)

#### Sprint 4: Leave Ledger, Work Planning, Tasks & Meetings (16 Nov – 28 Nov)
- **Primary Objectives**:
  - Implement PostgreSQL atomic leave processing function (`process_leave_approval()`) and `leave_ledger`.
  - Build Leave Application, Balance Regularisation, and Manager Approval views.
  - Build Weekly/Monthly Work Plan and Manager Task Assignment with overdue tracking.
  - Implement External Convergence Meeting and Internal Action Point tracking forms.
- **Key Deliverables**:
  - Leave Management module (`SCR-LEV-001/002`), Work Planning (`SCR-TSK-001`), Meetings (`SCR-MTG-001`).
  - Automated database tests proving leave balances cannot go negative.

#### Sprint 5: KRA Performance, Training, Onboarding, Exit & Documents (29 Nov – 08 Dec)
- **Primary Objectives**:
  - Implement KRA setting, periodic achievement submission, and manager scoring forms.
  - Build Employee Self-Assessment module.
  - Build Training needs nomination and participation certificate tracking.
  - Build Onboarding checklist wizard and Exit Clearance workflow.
  - Configure private Supabase Storage bucket for HR documents with signed URLs (TTL 60s).
- **Key Deliverables**:
  - Performance appraisal modules (`SCR-KRA-001/002`), Training (`SCR-TRN-001`), Onboarding & Exit (`SCR-LFC-001/002`).
  - Private document repository with permission-based access.

#### Sprint 6: Compliance Engine, MIS Reports, Exports & Store Go-Live (09 Dec – 15 Dec)
- **Primary Objectives**:
  - Configure `pg_cron` automated daily compliance check for DAR and attendance.
  - Build consolidated Management Reports (Attendance, DAR, Leave Utilisation, Tours, KRAs).
  - Implement Excel (XLSX) and PDF export engine in Next.js Server Actions.
  - Compile production Android App Bundle (AAB) and iOS IPA.
  - Submit mobile apps to Google Play Store and Apple App Store for internal testing / production review.
- **Key Deliverables**:
  - MIS reporting and export dashboard (`SCR-REP-001`).
  - Production deployment on Vercel at official domain (`hrmis.baif.org.in`).
  - Live listings on Google Play Console and Apple App Store Connect.
  - Full source code repository handover and final approval (30% / ₹10,500).

---

## 3. Post-Deployment Support & Maintenance (Jan – Mar 2027)

Per Section 7 of the approved ToR:
1. **Complimentary 15-Day Testing Period (16 Dec – 31 Dec 2026)**:
   - 100% free hypercare period immediately following live deployment to address bugs, edge cases, and field connectivity anomalies.
2. **Compulsory 3-Month Maintenance Contract (01 Jan – 31 Mar 2027)**:
   - Maintenance fee: **₹8,000 per month** (Total ₹24,000 for 3 months).
   - Covers: Virtual server monitoring, Supabase database health, index tuning, bug fixes, and minor UI adjustments.
   - Handled 100% virtually (no routine on-site visits included).
