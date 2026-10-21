# Enterprise Human Resources Management Information System (HR MIS)

**Project:** Swayamshree Project (SSP 2.0)  
**Organization:** BAIF Livelihoods (Gujarat) / BAIF Development Research Foundation  
**Developer:** Mayank Raj (SDE Intern / Developer)  
**Tech Stack:** Next.js 14+ (TypeScript), Capacitor 6+, Supabase (PostgreSQL 16+, GoTrue Auth, Storage, Edge Functions), Vercel  

---

## 📖 Overview

The **Enterprise HR MIS** is a unified, production-grade human resources and field operations management platform designed for rural development initiatives. It serves a distributed, multi-tier organizational structure ranging from office-based executives to mobile field personnel operating in remote villages with intermittent or absent network connectivity.

---

## 🏗️ Technical Architecture

* **Web Application**: Responsive desktop/tablet administration portal built with **Next.js 14+ (App Router)** and **Tailwind CSS**. Deployed on **Vercel**.
* **Mobile Application**: Native mobile app for **Android (Google Play)** and **iOS (Apple App Store)** built using **Capacitor 6+** sharing the Next.js frontend code.
* **Centralized Backend & Database**: **Supabase Managed PostgreSQL 16+** with:
  * Strict Zero-Trust **Row Level Security (RLS)** scoped by Role, Project, and Geography.
  * Immutable, non-bypassable **Audit Trails** via PostgreSQL database triggers.
  * **UUIDv7** primary keys for time-ordered index locality and collision-free offline ID generation.
  * **PostGIS** spatial capabilities for geographic coordinate management.
* **Offline Resilience**: Mobile SQLite database (`@capacitor-community/sqlite`) utilizing an **Outbox Pattern** with two-phase commit synchronization, monotonic change tracking, and idempotent server deduplication.
* **Private Storage**: S3-compatible private buckets with signed expiring download URLs (TTL 60s) for sensitive KYC, contracts, and appraisal documents.

---

## 📚 Complete Project Documentation

All formal engineering artifacts, requirement matrices, and architectural specifications are located in [`/docs/`](./docs/):

1. **[Requirements Inventory](./docs/requirements-inventory.md)**:
   * Complete catalog of the 16 primary functional areas and 32 sub-modules (Annexure–I).
   * Functional Requirements (`FR-001` through `FR-034`).
   * Non-Functional Requirements (`NFR-01` through `NFR-14`).
   * Business Rules (`BR-01` through `BR-14`).
   * Acceptance Criteria (`AC-01` through `AC-10`).
2. **[Requirement Traceability Matrix (RTM)](./docs/requirements-traceability-matrix.md)**:
   * End-to-end traceability linking business requirements, system specifications, technical implementations, and verification tests.
3. **[Architecture Feasibility Report](./docs/architecture-feasibility-report.md)**:
   * Evaluation of Next.js + Capacitor static export constraints.
   * Offline synchronization engine, duplicate prevention, and conflict resolution analysis.
   * Capacitor plugin permission matrix (Camera, GPS, Secure Storage).
   * Recurring infrastructure cost analysis (~$739/yr).
4. **[Proposed System Architecture](./docs/proposed-system-architecture.md)**:
   * System architecture diagram (C4 logical model).
   * Module dependency topology (5-tier breakdown).
   * Complete PostgreSQL relational DDL schema.
   * Multi-environment deployment architecture.
5. **[Technical Risk Register](./docs/technical-risk-register.md)**:
   * 5×5 Impact vs. Likelihood risk matrix with mitigation strategies and contingency plans.
6. **[Stakeholder Open Questions](./docs/stakeholder-open-questions.md)**:
   * Inventory of missing organizational policies (shifts, grace periods, leave quotas, approval chains) awaiting BAIF management sign-off.
7. **[Development Order & Roadmap](./docs/development-order-and-roadmap.md)**:
   * Phased engineering delivery plan aligned with the approved Terms of Reference (ToR):
     * **Part 1 Milestone** (Due: 15 Nov 2026): Attendance, Field Visits, DAR, Tour Plans, Tour Reports.
     * **Part 2 Milestone** (Due: 15 Dec 2026): Leave, Training, KRA, Tasks, Meetings, Documents, Compliance, Reports.
     * **Post-Launch**: 15-day complimentary testing + 3-month compulsory maintenance.

---

## 🔒 Security Principles

* **Zero-Trust Access Control**: No authorization logic relies solely on the client. PostgreSQL Row Level Security (RLS) policies compute permissions strictly from cryptographically verified JWT session claims.
* **Client Key Isolation**: The Supabase `service_role` key is strictly forbidden from client bundles and Capacitor builds. Only the public `anon` key and user JWT tokens are used on the client.
* **Tamper-Evident Auditing**: Critical operations automatically generate append-only audit records with revoked `UPDATE` and `DELETE` permissions.
