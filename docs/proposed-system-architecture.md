# Enterprise HR MIS: Proposed System Architecture Specification

**Document Version:** 1.0.0  
**Project:** Human Resources Management Information System (HR MIS) — Swayamshree Project (SSP 2.0)  
**Organization:** BAIF Livelihoods (Gujarat) / BAIF Development Research Foundation  
**Authors:** Senior Software Architect, Business Analyst, Mobile Architect & Security Engineer  
**Status:** Architecture Baseline Specification  
**Date:** October 2026  

---

## 1. High-Level Logical System Architecture

The Enterprise HR MIS is architected around a **Decoupled Client / Managed Backend-as-a-Service (BaaS) Model**. Both the Next.js Responsive Web Portal and the Capacitor Native Mobile Applications share a unified PostgreSQL database, authentication system, object storage, and business rule engine provided by Supabase.

```mermaid
graph TB
    subgraph ClientLayer ["Client Layer (Shared Codebase)"]
        WebClient["Desktop / Tablet Web Portal<br/>(Next.js 14+ App Router & Server Components)<br/>Target: Modern Evergreen Browsers"]
        MobileApp["Native Mobile Applications<br/>(Capacitor 6+ Native Container)<br/>Target: Android (Play Store) & iOS (App Store)"]
        LocalSQLite[("Local SQLite Database<br/>(@capacitor-community/sqlite)<br/>Offline Outbox & Master Cache")]
        MobileApp <--> LocalSQLite
    end

    subgraph EdgeLayer ["Edge & Distribution Layer"]
        VercelEdge["Vercel Global Edge Network<br/>(SSR, Edge Middleware, Server Actions)"]
        SupabaseEdge["Supabase Edge Functions (Deno)<br/>(FCM Push, Webhooks, Heavy Orchestration)"]
    end

    subgraph SupabaseServices ["Central Backend Platform (Supabase)"]
        SupabaseAuth["Supabase GoTrue Auth<br/>(JWT Signing, MFA TOTP, Refresh Tokens)"]
        PostgreSQLEngine[("Managed PostgreSQL 16+ Engine<br/>Row Level Security (RLS)<br/>PostGIS Spatial Functions<br/>ACID Transactions & Triggers")]
        SupabaseStorage["Supabase Storage (S3-Compatible)<br/>(Private Encrypted Buckets & Signed URLs)"]
        pgCron["pg_cron Engine<br/>(Daily Compliance & Overdue Sweeps)"]
    end

    subgraph ExternalServices ["External Infrastructure & Cloud Services"]
        FCMGateway["Firebase Cloud Messaging (FCM)<br/>(Android & iOS Push Notifications)"]
        SMTPGateway["Transactional SMTP (Resend / SES)<br/>(Official Emails & Password Resets)"]
        AppleAPNs["Apple Push Notification Service (APNs)"]
    end

    WebClient -->|HTTPS / Next.js SSR| VercelEdge
    VercelEdge -->|Direct DB via Supavisor / Server Actions| PostgreSQLEngine
    VercelEdge -->|Storage Admin API| SupabaseStorage

    MobileApp -->|HTTPS / REST & WebSockets| PostgreSQLEngine
    MobileApp -->|Auth Requests| SupabaseAuth
    MobileApp -->|Presigned Binary Stream PUT| SupabaseStorage
    MobileApp -->|Sync Orchestration| SupabaseEdge

    SupabaseEdge -->|Push Notification Payloads| FCMGateway
    FCMGateway --> AppleAPNs
    SupabaseAuth -->|Email Triggers| SMTPGateway
    pgCron -->|Scheduled Evaluation| PostgreSQLEngine
```

---

## 2. Module Dependency & Workflow Topology

The system comprises 16 functional modules structured into 5 cohesive tiers. High-level modules strictly depend on lower-level foundation modules, preventing cyclical data dependencies.

```mermaid
graph TD
    subgraph Tier1 ["Tier 1: Foundation & Identity (P0)"]
        M16["Module 16: User Management, RBAC & Audit Trail"]
        M01["Module 01: Profile Entry & Employee Master"]
        M08A["Module 08: Project & Geographic Hierarchy Mapping"]
    end

    subgraph Tier2 ["Tier 2: Field Operations & Mobile Sync (P0 - Part 1)"]
        M02["Module 02: GPS Attendance (Check-in/Out)"]
        M03A["Module 03.1: Field Visit Management"]
        M03B["Module 03.2: Daily Activity Reporting (DAR)"]
        M03C["Module 03.3/4: Tour Plans & Tour Reports"]
        M08B["Module 08.2: Beneficiary & Institution Linkage"]
    end

    subgraph Tier3 ["Tier 3: Work Planning & Core HR Workflows (P1 - Part 2)"]
        M04["Module 04: Leave Management & Ledger"]
        M07["Module 07: Work Planning & Task Tracking"]
        M09["Module 09: External & Internal Meetings"]
        M05["Module 05: Training Management"]
        M06["Module 06: KRA & Performance Review"]
        M10["Module 10: Employee Self-Assessment"]
    end

    subgraph Tier4 ["Tier 4: Talent Lifecycle & Compliance (P1 - Part 2)"]
        M11["Module 11: Document Management (Private Storage)"]
        M12["Module 12: Employee Onboarding Checklist"]
        M13["Module 13: Exit Clearance Management"]
        M14["Module 14: HR Submission Compliance Monitoring"]
    end

    subgraph Tier5 ["Tier 5: Executive Analytics & Export Engine (P1 - Part 2)"]
        M15["Module 15: Management Reports & Data Export (XLSX / PDF)"]
    end

    %% Dependencies
    M16 --> M01
    M01 --> M08A
    M08A --> M02
    M08A --> M03A
    M08A --> M03B
    M08A --> M03C
    M08A --> M08B

    M02 --> M14
    M03B --> M14
    M03C --> M14

    M01 --> M04
    M01 --> M07
    M01 --> M09
    M01 --> M05
    M01 --> M06
    M06 --> M10

    M01 --> M11
    M01 --> M12
    M01 --> M13

    M02 --> M15
    M03A --> M15
    M03B --> M15
    M03C --> M15
    M04 --> M15
    M05 --> M15
    M06 --> M15
    M14 --> M15
```

---

## 3. Proposed Relational Data Architecture

### 3.1. Primary Key Standard: UUIDv7
All tables utilize **UUIDv7** primary keys (`id UUID PRIMARY KEY DEFAULT gen_random_uuidv7()`).
- **Technical Rationale**: UUIDv7 embeds a 48-bit millisecond Unix timestamp in the most significant bits. This guarantees that records naturally index in chronological order, eliminating B-Tree page splits common with random UUIDv4, while enabling mobile clients to generate collision-free unique IDs while completely offline.

### 3.2. Core Entity Relational Schema (DDL Proposal)

```sql
-- ============================================================================
-- 1. GEOGRAPHY & MASTER DATA
-- ============================================================================
CREATE TABLE geographic_states (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    state_name TEXT NOT NULL UNIQUE,
    state_code TEXT NOT NULL UNIQUE
);

CREATE TABLE geographic_districts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    state_id UUID NOT NULL REFERENCES geographic_states(id) ON DELETE RESTRICT,
    district_name TEXT NOT NULL,
    UNIQUE(state_id, district_name)
);

CREATE TABLE geographic_blocks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    district_id UUID NOT NULL REFERENCES geographic_districts(id) ON DELETE RESTRICT,
    block_name TEXT NOT NULL,
    UNIQUE(district_id, block_name)
);

CREATE TABLE geographic_villages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    block_id UUID NOT NULL REFERENCES geographic_blocks(id) ON DELETE RESTRICT,
    village_name TEXT NOT NULL,
    UNIQUE(block_id, village_name)
);

CREATE TABLE projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_code TEXT NOT NULL UNIQUE, -- e.g. 'SSP-2.0'
    project_name TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- ============================================================================
-- 2. EMPLOYEE MASTER & ROLES
-- ============================================================================
CREATE TABLE employees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
    employee_code TEXT NOT NULL UNIQUE, -- e.g. 'BAIF-GUJ-1042'
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    official_email TEXT NOT NULL UNIQUE,
    phone_number TEXT NOT NULL,
    designation TEXT NOT NULL,
    department TEXT NOT NULL,
    employment_type TEXT NOT NULL DEFAULT 'REGULAR', -- 'REGULAR', 'CONTRACT', 'INTERN'
    joining_date DATE NOT NULL,
    reporting_manager_id UUID REFERENCES employees(id) ON DELETE SET NULL,
    profile_photo_url TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE employee_project_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
    is_primary BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE(employee_id, project_id)
);

CREATE TABLE employee_geography_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    district_id UUID NOT NULL REFERENCES geographic_districts(id) ON DELETE RESTRICT,
    block_id UUID REFERENCES geographic_blocks(id) ON DELETE RESTRICT,
    UNIQUE(employee_id, district_id, block_id)
);

-- ============================================================================
-- 3. ATTENDANCE (OFFLINE CAPABLE)
-- ============================================================================
CREATE TABLE attendance_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    attendance_date DATE NOT NULL,
    attendance_type TEXT NOT NULL CHECK (attendance_type IN ('OFFICE', 'FIELD')),
    check_in_time TIMESTAMPTZ NOT NULL,
    check_in_latitude NUMERIC(10, 7) NOT NULL,
    check_in_longitude NUMERIC(10, 7) NOT NULL,
    check_in_accuracy_meters NUMERIC(6, 2),
    check_out_time TIMESTAMPTZ,
    check_out_latitude NUMERIC(10, 7),
    check_out_longitude NUMERIC(10, 7),
    check_out_accuracy_meters NUMERIC(6, 2),
    session_status TEXT NOT NULL DEFAULT 'PRESENT' CHECK (session_status IN ('PRESENT', 'HALF_DAY', 'REGULARISED')),
    client_mutation_id UUID UNIQUE, -- Deduplication key for offline sync
    synced_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(employee_id, attendance_date, attendance_type)
);

-- ============================================================================
-- 4. FIELD VISITS & DAILY ACTIVITIES (OFFLINE CAPABLE)
-- ============================================================================
CREATE TABLE field_visits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
    visit_date DATE NOT NULL,
    district_id UUID NOT NULL REFERENCES geographic_districts(id) ON DELETE RESTRICT,
    block_id UUID NOT NULL REFERENCES geographic_blocks(id) ON DELETE RESTRICT,
    village_id UUID REFERENCES geographic_villages(id) ON DELETE SET NULL,
    purpose TEXT NOT NULL,
    activity_undertaken TEXT NOT NULL,
    persons_met TEXT NOT NULL,
    outcome TEXT NOT NULL,
    latitude NUMERIC(10, 7) NOT NULL,
    longitude NUMERIC(10, 7) NOT NULL,
    photo_storage_path TEXT,
    client_mutation_id UUID UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE daily_activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
    activity_date DATE NOT NULL,
    activity_type TEXT NOT NULL,
    duration_hours NUMERIC(4, 2) NOT NULL CHECK (duration_hours > 0 AND duration_hours <= 24),
    location_description TEXT NOT NULL,
    quantifiable_output TEXT NOT NULL,
    latitude NUMERIC(10, 7),
    longitude NUMERIC(10, 7),
    photo_storage_path TEXT,
    client_mutation_id UUID UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 5. TOUR MANAGEMENT (OFFLINE CAPABLE)
-- ============================================================================
CREATE TABLE tour_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    purpose TEXT NOT NULL,
    destination TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    planned_activities TEXT NOT NULL,
    approval_status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK (approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED')),
    approved_by_id UUID REFERENCES employees(id),
    rejection_reason TEXT,
    client_mutation_id UUID UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE tour_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tour_plan_id UUID NOT NULL REFERENCES tour_plans(id) ON DELETE RESTRICT,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    actual_places_visited TEXT NOT NULL,
    actual_activities_summary TEXT NOT NULL,
    outcomes TEXT NOT NULL,
    total_expenses_claimed NUMERIC(10, 2) DEFAULT 0.00,
    expense_receipt_storage_path TEXT,
    latitude NUMERIC(10, 7),
    longitude NUMERIC(10, 7),
    client_mutation_id UUID UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 6. LEAVE MANAGEMENT & TRANSACTIONAL LEDGER
-- ============================================================================
CREATE TABLE leave_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL UNIQUE, -- 'CL', 'SL', 'EL', 'ML'
    name TEXT NOT NULL,
    annual_quota INTEGER NOT NULL DEFAULT 0,
    carry_forward_allowed BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE leave_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    leave_type_id UUID NOT NULL REFERENCES leave_types(id) ON DELETE RESTRICT,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    total_days NUMERIC(4, 1) NOT NULL,
    reason TEXT NOT NULL,
    approval_status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK (approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED')),
    approved_by_id UUID REFERENCES employees(id),
    rejection_reason TEXT,
    client_mutation_id UUID UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE leave_ledger (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    leave_type_id UUID NOT NULL REFERENCES leave_types(id) ON DELETE RESTRICT,
    transaction_type TEXT NOT NULL CHECK (transaction_type IN ('ALLOCATION', 'DEBIT', 'CREDIT', 'EXPIRY')),
    days NUMERIC(4, 1) NOT NULL,
    reference_id UUID, -- References leave_requests(id)
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 7. IMMUTABLE SYSTEM ACTIVITY LOGS (AUDIT TRAIL)
-- ============================================================================
CREATE TABLE system_activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    table_name TEXT NOT NULL,
    record_id UUID NOT NULL,
    action TEXT NOT NULL, -- 'INSERT', 'UPDATE', 'DELETE'
    old_data JSONB,
    new_data JSONB,
    performed_by_user_id UUID REFERENCES auth.users(id),
    ip_address TEXT,
    user_agent TEXT,
    performed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
REVOKE UPDATE, DELETE ON system_activity_logs FROM PUBLIC, authenticated, anon;
```

---

## 4. Deployment & Infrastructure Architecture

```mermaid
graph LR
    subgraph RepoPipeline ["Single Git Repository (Next.js + Capacitor)"]
        GitMain["Main Branch (Production)"]
        GitDev["Dev Branch (Staging)"]
    end

    subgraph WebCDPipeline ["Web CI/CD (Vercel)"]
        VercelBuild["Vercel Build Runner<br/>(npm run build:web)"]
        VercelProd["Production Web App<br/>https://hrmis.baif.org.in"]
        VercelBuild --> VercelProd
    end

    subgraph MobileCDPipeline ["Mobile Build & Distribution (Native)"]
        StaticExport["Next.js Static Export<br/>(npm run build:mobile)"]
        CapSync["Capacitor Native Sync<br/>(npx cap sync)"]
        Fastlane["Fastlane Build Pipeline"]
        GooglePlay["Google Play Console<br/>(Internal Testing / Production AAB)"]
        AppleStore["Apple App Store Connect<br/>(TestFlight / App Store IPA)"]
        StaticExport --> CapSync --> Fastlane
        Fastlane --> GooglePlay
        Fastlane --> AppleStore
    end

    subgraph SupabaseCloud ["Supabase Managed Cloud Infrastructure"]
        SupabaseDB["PostgreSQL 16+ Primary"]
        SupabaseS3["Private Storage Buckets"]
        SupabaseEdgeEnv["Edge Functions Runtime"]
    end

    GitMain --> VercelBuild
    GitMain --> StaticExport
    VercelProd --> SupabaseDB
    GooglePlay --> SupabaseDB
    AppleStore --> SupabaseDB
```
