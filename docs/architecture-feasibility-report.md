# Enterprise HR MIS: Comprehensive Architecture Feasibility Report

**Document Version:** 1.0.0  
**Project:** Human Resources Management Information System (HR MIS) — Swayamshree Project (SSP 2.0)  
**Organization:** BAIF Livelihoods (Gujarat) / BAIF Development Research Foundation  
**Authors:** Senior Software Architect, Business Analyst, Mobile Architect & Security Engineer  
**Status:** Architecture Sign-off Baseline  
**Date:** October 2026  

---

## 1. Executive Feasibility Verdict

| Architecture Dimension | Proposed Stack | Feasibility Verdict | Critical Engineering Conditions |
|:---|:---|:---:|:---|
| **Web Application** | Next.js 14+ (App Router, TypeScript) on Vercel | **FEASIBLE** | Implement Server Components for admin dashboards; Server Actions for XLSX/PDF exports. |
| **Mobile Application** | Capacitor 6+ with shared Next.js frontend code | **FEASIBLE with Constraints** | Mobile build must use Next.js Static Export (`output: 'export'`). No SSR/API routes on mobile device. |
| **Backend & APIs** | Supabase (PostgreSQL 16+, GoTrue Auth, Storage) | **FEASIBLE** | Direct client SDK calls governed 100% by Row Level Security (RLS); Edge Functions for complex orchestration. |
| **Offline Capabilities** | Client Outbox + Local SQLite (`@capacitor-community/sqlite`) | **FEASIBLE** | Standard Capacitor LocalStorage is rejected (5MB limit & eviction risk). Relational SQLite is required. |
| **Security & Privacy** | Supabase Auth + PostgreSQL RLS + DB Trigger Audit Trail | **FEASIBLE** | Zero client service-role key exposure; RLS helper functions with `SECURITY DEFINER STABLE`. |
| **External Backend Need** | NestJS | **NOT RECOMMENDED** | Supabase + PostgreSQL triggers + Edge Functions fully satisfy all 34 FRs without introducing NestJS operational overhead. |

---

## 2. Technology Stack Evaluation & Architectural Boundary

### 2.1. Next.js & Capacitor Co-Existence Model
A central premise of the proposed architecture is sharing the Next.js frontend with the Capacitor mobile app. We evaluated the technical mechanisms required to make this production-ready:

1. **The Static Export Constraint**:
   - Capacitor wraps web assets inside a native WebView (`WKWebView` on iOS, `WebView` on Android). It loads local static files (`file:///` or `http://localhost`).
   - Consequently, the mobile build must be compiled using Next.js Static HTML Export (`output: 'export'`).
   - **Architectural Consequence**: Server-Side Rendering (SSR), `getServerSideProps`, dynamic Node.js middleware, and Next.js API Routes (`/api/*`) cannot execute locally inside the native mobile app container.
2. **Unified Dual-Target Architecture**:
   - **Web Deployment (Vercel)**: Runs as a full Next.js dynamic application with Server-Side Rendering (SSR) for high-performance administrative reporting, server-side data streaming, and secure server actions for Excel/PDF generation.
   - **Mobile Deployment (Capacitor / App Stores)**: Built from the same repository by compiling client pages and components into static HTML/JS/CSS assets via `npm run build:mobile`.
   - **Data Access Pattern**: The mobile app interacts directly with the Supabase PostgreSQL backend using the `@supabase/supabase-js` client over HTTPS/WebSockets, authenticated by the user's Supabase JWT.
   - **Shared Code Ratio**: **> 85%** of UI components (buttons, tables, modals), form schemas (Zod), custom hooks, data fetching logic (TanStack Query), and TypeScript domain interfaces are completely shared between Web and Mobile.

---

## 3. Field Operations & Offline Synchronization Feasibility

Per Annexure–I, **18 out of 32 sub-modules and forms require full offline capability**. Offline operation is field-critical because Swayamshree Project field staff operate in remote rural blocks of Gujarat with intermittent or absent cellular connectivity.

### 3.1. Local Persistence: Why Capacitor LocalStorage is Inadequate
Standard browser `localStorage` or Capacitor's default `@capacitor/preferences` plugin is **strictly unsuitable** for the HR MIS offline requirements:
- **5MB Storage Ceiling**: Inadequate for caching master data rosters (employees, projects, villages, SHGs, FPOs) plus queued records with metadata.
- **iOS Eviction Risk**: Under low-storage conditions, the iOS operating system can arbitrarily clear `localStorage` and IndexedDB cache for WebViews.
- **Lack of Relational Queries**: Impossible to perform atomic transactions or maintain foreign key referential integrity locally.

**Architectural Decision**: Implement **`@capacitor-community/sqlite`** on mobile (with fallback to IndexedDB via Dexie.js for web browser offline testing). SQLite provides a persistent, ACID-compliant local database that survives OS memory pressure and device reboots.

### 3.2. Offline Queue Architecture (Outbox Pattern)
The local SQLite database maintains an `offline_sync_outbox` table structured as follows:

```sql
CREATE TABLE local_sync_outbox (
    client_mutation_id TEXT PRIMARY KEY,  -- UUIDv7 generated locally
    entity_type TEXT NOT NULL,           -- 'attendance', 'field_visit', 'daily_activity', etc.
    payload JSON NOT NULL,               -- Full sanitized form payload
    local_attachment_path TEXT,          -- Path to compressed photo in local filesystem
    idempotency_key TEXT NOT NULL,       -- Client-generated UUID for backend deduplication
    sync_status TEXT NOT NULL,           -- 'PENDING', 'SYNCING', 'SYNCED', 'CONFLICT', 'FAILED'
    retry_count INTEGER DEFAULT 0,
    last_error_message TEXT,
    created_at INTEGER NOT NULL          -- Unix epoch millisecond timestamp
);
```

### 3.3. Two-Phase Synchronization Protocol
To prevent data corruption and handle large binary attachments over unstable 2G/3G connections, synchronization operates in two decoupled phases:

```mermaid
sequenceDiagram
    autonumber
    participant App as Mobile App (Capacitor)
    participant FS as Local Filesystem
    participant Storage as Supabase Storage (S3)
    participant Edge as Supabase Edge Function / API
    participant DB as PostgreSQL DB (Supabase)

    Note over App: Network Connectivity Detected (Online Event)
    App->>App: Acquire Local Sync Lock (Prevent race conditions)
    
    rect rgb(240, 248, 255)
    Note over App,Storage: Phase 1: Binary Attachment Upload
    App->>FS: Read cached photo file
    App->>Edge: Request Presigned Upload URL (client_mutation_id)
    Edge-->>App: Return Signed URL (TTL 5 mins)
    App->>Storage: Direct HTTP PUT binary stream
    Storage-->>App: 200 OK (Upload Confirmed)
    App->>App: Update outbox record: attachment_uploaded = TRUE
    end

    rect rgb(245, 255, 245)
    Note over App,DB: Phase 2: Transactional Data Replay
    App->>Edge: POST /api/v1/sync/push (Payload + Idempotency-Key + S3 Key)
    Edge->>DB: Execute PostgreSQL Transaction (RLS & BR Verification)
    DB-->>Edge: Transaction Committed (Server ID assigned)
    Edge-->>App: 201 Created (Server Timestamp)
    App->>App: Mark local_sync_outbox status = 'SYNCED'
    end
```

### 3.4. Duplicate Prevention & Conflict Resolution
1. **Idempotency Standards**:
   - Every offline submission carries a client-generated **UUIDv7** idempotency key.
   - The PostgreSQL backend checks an `idempotency_keys` table within an atomic transaction. If the key exists, the prior result is returned immediately without duplicate insertion.
2. **Database Unique Constraints**:
   - Attendance: `UNIQUE (employee_id, attendance_date, attendance_type)` guarantees an employee cannot check in twice for the same date/session even if network retransmissions occur.
3. **Conflict Resolution Matrix**:
   - **Business Invariant Rule**: Client-wins / Last-Write-Wins is **prohibited** for core business workflows.
   - If an employee submits an offline regularisation for an attendance record that was already approved or modified by a manager online, the server returns a `409 Conflict`. The mobile client flags the entry in a dedicated *Sync Conflicts* view, prompting the employee to review the supervisor's decision rather than silently overwriting it.

### 3.5. GPS Capture & Offline Reverse-Geocoding
- **Hardware GNSS**: The mobile device GNSS receiver (`@capacitor/geolocation`) functions entirely without cellular data. It captures exact latitude, longitude, and accuracy radius offline.
- **Reverse Geocoding**: Translating coordinates into human-readable village/block names requires map server lookups.
  - *Offline Strategy*: During offline entry, the form captures coordinates and requires the user to select the Village and Block from the locally cached dependent dropdown. Upon synchronization, the server validates whether the GPS coordinates fall within the declared administrative boundary using PostGIS spatial functions (`ST_Contains`).

---

## 4. Capacitor Plugins, Permissions & Native Platform Limits

### 4.1. Required Capacitor Plugins Matrix

| Plugin Identifier | Purpose | iOS Permissions (`Info.plist`) | Android Permissions (`AndroidManifest.xml`) |
|:---|:---|:---|:---|
| `@capacitor/geolocation` | GPS capture for Attendance, Field Visits, DAR | `NSLocationWhenInUseUsageDescription` | `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION` |
| `@capacitor/camera` | Photo evidence capture for visits & profiles | `NSCameraUsageDescription`, `NSPhotoLibraryAddUsageDescription` | `android.permission.CAMERA` |
| `@capacitor/filesystem` | Local binary storage for offline photos | N/A (App Sandbox) | `WRITE_EXTERNAL_STORAGE` (API < 29) |
| `@capacitor-community/sqlite` | Persistent offline relational database | N/A (App Sandbox) | N/A (App Sandbox) |
| `@capgo/capacitor-secure-storage` | Secure Enclave token & biometric storage | `NSFaceIDUsageDescription` | `USE_BIOMETRIC`, `USE_FINGERPRINT` |
| `@capacitor/network` | Network connectivity listener (online/offline) | N/A | `ACCESS_NETWORK_STATE` |
| `@capacitor/app` | App lifecycle listener (pause, resume, background) | N/A | N/A |
| `@capacitor/device` | Device ID, model, OS version for audit trail | N/A | N/A |

### 4.2. Native Platform Limitations & Mitigations
1. **Background Execution Constraints (iOS Background Tasks & Android Doze Mode)**:
   - *Limitation*: Neither iOS nor Android allows Capacitor WebViews to run unrestricted background synchronization loops when the phone screen is locked or the app is killed. iOS aggressively suspends WebViews after 30 seconds in the background.
   - *Mitigation*: Do not promise real-time background syncing while the app is closed. Instead, synchronize reliably on:
     1. App launch and foreground resume (`appStateChange` event).
     2. Network connectivity restoration (`networkStatusChange` event).
     3. User-initiated "Sync Now" button on the dashboard with a clear pending badge.
2. **Camera Memory Crashes on Budget Android Hardware**:
   - *Limitation*: High-resolution camera sensors (50MP+) can cause out-of-memory (OOM) crashes in WebViews when decoding raw image base64 strings.
   - *Mitigation*: Configure `@capacitor/camera` with `quality: 70`, `width: 1280`, `height: 720`, `resultType: CameraResultType.Uri`. Never load full image base64 into memory; stream directly from the filesystem to Supabase Storage.
3. **App Store & Play Store Compliance**:
   - Both Apple and Google mandate clear disclosure for location and camera permissions. The app must provide an in-app permission primer screen explaining that GPS is used solely for official field attendance and visit verification.

---

## 5. Supabase Security, Governance & RLS Evaluation

### 5.1. Zero-Trust Row Level Security (RLS) Design
Every table in the PostgreSQL database has RLS enabled (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`). No query executed from Next.js web client or Capacitor mobile client can bypass RLS because the client only possesses the Supabase `anon` public key and the user's authenticated JWT.

#### Scoping Implementation: Multi-Tier Matrix
Data access in HR MIS requires three simultaneous scoping dimensions:
1. **Role Scope**: (e.g., Employee, Reporting Manager, HR Admin, Senior Management).
2. **Project Scope**: (e.g., Swayamshree Project, CSR Project X).
3. **Geographic Scope**: (e.g., State → District → Block).

To prevent severe performance degradation from repeated subqueries during list rendering, we implement PostgreSQL `SECURITY DEFINER STABLE` helper functions that compile user permissions into memory:

```sql
-- Helper function to retrieve user's permitted project IDs
CREATE OR REPLACE FUNCTION get_auth_user_project_ids()
RETURNS UUID[] 
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(project_id), '{}')
  FROM employee_project_mappings
  WHERE employee_id = (SELECT id FROM employees WHERE user_id = auth.uid());
$$;

-- RLS Policy on Field Visits: Scoped by Role, Project and Geography
CREATE POLICY "field_visits_read_policy" ON field_visits
FOR SELECT USING (
  -- 1. Employee can view own visits
  employee_id = (SELECT id FROM employees WHERE user_id = auth.uid())
  OR
  -- 2. Line Manager can view visits of their direct reports
  employee_id IN (SELECT id FROM employees WHERE reporting_manager_id = (SELECT id FROM employees WHERE user_id = auth.uid()))
  OR
  -- 3. Project Manager can view visits within their assigned project
  (project_id = ANY(get_auth_user_project_ids()) AND auth_user_has_role('PROJECT_MANAGER'))
  OR
  -- 4. HR Admin and Senior Management have global read access
  auth_user_has_role('HR_ADMIN') OR auth_user_has_role('SENIOR_MANAGEMENT')
);
```

### 5.2. Non-Bypassable Audit Trail via Database Triggers
Audit logging implemented solely in application code can be accidentally bypassed by developers or direct database tools. In HR MIS, audit logging is enforced at the PostgreSQL engine level via triggers on all operational tables (`employees`, `attendance_records`, `leave_requests`, `tour_plans`, `tour_reports`):

```sql
CREATE OR REPLACE FUNCTION process_system_audit_log()
RETURNS TRIGGER 
LANGUAGE plpgsql SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO system_activity_logs (
    id,
    table_name,
    record_id,
    action,
    old_data,
    new_data,
    performed_by_user_id,
    performed_at
  ) VALUES (
    gen_random_uuid(),
    TG_TABLE_NAME,
    COALESCE(NEW.id, OLD.id),
    TG_OP,
    CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) ELSE NULL END,
    CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) ELSE NULL END,
    auth.uid(),
    CURRENT_TIMESTAMP
  );
  RETURN COALESCE(NEW, OLD);
END;
$$;
```
`UPDATE` and `DELETE` privileges on `system_activity_logs` are revoked for all roles, establishing an immutable, tamper-evident audit record (`BR-14`).

### 5.3. Private Document Storage with Signed URLs
Employee documents (contracts, appraisal letters, PAN/Aadhaar KYC copies) are stored in a private Supabase Storage bucket (`hrmis-private-documents`).
- Public bucket access is disabled.
- Storage RLS policies ensure employees can only read documents linked to their own employee ID, while HR Admins can access all documents.
- The web and mobile applications obtain time-limited signed URLs (TTL: 60 seconds) generated on-demand. Download links expire automatically, preventing URL sharing or caching leaks (`FR-020`, `NFR-13`).

---

## 6. Boundary Analysis: What Requires Services Beyond Core Stack?

| Capability | Proposed Core Stack | Additional Service Required? | Recommended Architectural Solution |
|:---|:---|:---:|:---|
| **Authentication & IAM** | Supabase Auth | **No** | Core Supabase Auth handles email/password, password reset, and JWT tokens. |
| **Relational Data & RLS** | Supabase PostgreSQL | **No** | PostgreSQL 16+ handles all data entities, triggers, and RLS policies. |
| **Object File Storage** | Supabase Storage | **No** | Built-in S3-compatible private buckets with storage RLS policies. |
| **Excel (XLSX) Export** | Next.js Server Action | **No** | Implemented using `exceljs` library in Next.js Server Actions on Vercel. |
| **PDF Report Generation** | Next.js / Edge Function | **No** | Implemented using `@react-pdf/renderer` or `pdf-lib` server-side. |
| **Push Notifications** | Supabase Edge Function | **YES** | Supabase has no built-in APNs/FCM gateway. Must integrate **Firebase Cloud Messaging (FCM)** via Edge Functions. |
| **Transactional Email** | Supabase Auth / Resend | **YES** | Supabase default email has strict rate limits. Must configure SMTP via **Resend** or **SendGrid** for official emails. |
| **Antivirus / Malware Scan** | Supabase Storage | **YES** | Supabase Storage does not scan for viruses. For high-security compliance, integrate ClamAV Edge Function webhook. |
| **Automated Cron Jobs** | Supabase pg_cron | **No** | Use PostgreSQL `pg_cron` extension inside Supabase for daily compliance checks and task overdue alerts. |

---

## 7. Licensing & Recurring Infrastructure Cost Analysis

Per Section 5 and Section 6 of the ToR (*"Third-party recurring costs such as domain purchase, hosting plans, developer accounts, or external service charges shall be paid directly by BAIF and are not included in the development cost"*), the following recurring services are required for production operations:

| Service / Platform | Provider | Tier / Plan | Estimated Annual Cost | Purpose |
|:---|:---|:---|:---:|:---|
| **Managed Backend & DB** | Supabase | Pro Plan ($25/mo) | ~$300 / yr (₹25,000) | 8GB DB, 100GB Storage, 7-day PITR, 50,000 MAU, daily backups. |
| **Web Hosting & Edge CDN** | Vercel | Pro Plan ($20/seat/mo) | ~$240 / yr (₹20,000) | Next.js hosting, Server Actions, Edge caching, unlimited bandwidth. |
| **iOS App Distribution** | Apple Inc. | Apple Developer Program | $99 / yr (₹8,300) | App Store listing, TestFlight beta distribution, Apple Push certs. |
| **Android App Distribution**| Google LLC | Google Play Developer | $25 one-time (₹2,100) | Google Play Store listing and internal testing track distribution. |
| **Transactional Email** | Resend / AWS SES | Pay-as-you-go | ~$60 / yr (₹5,000) | Reliable delivery of password resets, approvals, and reminders. |
| **Custom Domain & SSL** | Cloudflare / Namecheap | Standard | ~$15 / yr (₹1,250) | Domain name (e.g. `hrmis.baif.org.in`) and SSL certificate. |
| **Estimated Total Recurring**| — | — | **~$739 / yr (~₹61,650)** | Direct third-party operational expense to be borne by BAIF. |
