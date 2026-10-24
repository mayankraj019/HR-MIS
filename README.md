# Enterprise Human Resources Management Information System (HR MIS)

**Project:** Swayamshree Project (SSP 2.0)  
**Organization:** BAIF Livelihoods (Gujarat) / BAIF Development Research Foundation  
**Developer:** Mayank Raj (Developer)  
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

1. **[Requirements Inventory](./docs/requirements-inventory.md)**: Catalog of 16 functional areas, 32 sub-modules, FRs, NFRs, and business rules.
2. **[Requirement Traceability Matrix (RTM)](./docs/requirements-traceability-matrix.md)**: End-to-end traceability linking business rules to tests.
3. **[Architecture Feasibility Report](./docs/architecture-feasibility-report.md)**: Next.js + Capacitor static export feasibility and plugin permissions matrix.
4. **[Proposed System Architecture](./docs/proposed-system-architecture.md)**: C4 logical model, relational schema, multi-environment architecture.
5. **[Technical Risk Register](./docs/technical-risk-register.md)**: 5×5 risk matrix and contingency plans.
6. **[Stakeholder Open Questions](./docs/stakeholder-open-questions.md)**: Missing policy clarifications inventory.
7. **[Development Order & Roadmap](./docs/development-order-and-roadmap.md)**: Delivery plan aligned with the approved ToR.

---

## 🛠️ Project Structure

```text
├── .github/
│   └── workflows/
│       └── ci.yml               # GitHub Actions CI (Type check, lint, test, builds, Capacitor sync)
├── android/                     # Native Android project (Capacitor 6)
│   └── app/src/main/
│       └── AndroidManifest.xml  # Configured with GPS, Camera, Network permissions
├── ios/                         # Native iOS project (Capacitor 6 / Xcode)
│   └── App/App/
│       └── Info.plist           # Configured with Location, Camera, Photo Library usage descriptions
├── docs/                        # Formal architectural & requirement specifications
├── supabase/
│   ├── migrations/
│   │   └── 20261023000001_initial_schema.sql  # Baseline PostgreSQL schema, RLS, audit logs
│   ├── seed.sql                 # Reference master seed data (Gujarat geography, SSP 2.0, leave types)
│   └── README.md                # Database migration workflow documentation
├── tests/
│   └── architecture.test.mjs    # Architectural invariant, security boundary, and probe tests
├── src/
│   ├── app/                     # Next.js App Router (Layouts, pages, error boundary, 404)
│   │   ├── error.tsx            # Global client error boundary
│   │   ├── not-found.tsx        # Standardized 404 page
│   │   ├── layout.tsx           # Root application shell
│   │   └── page.tsx             # Interactive dashboard
│   ├── components/              # Shared UI component library
│   │   ├── ui/                  # Primitives (Button, Card, Badge, Modal, DataTable, etc.)
│   │   ├── forms/               # Shared forms (PhotoUploadCapture, LocationPicker)
│   │   └── layout/              # Header, Navigation, Profile dropdown
│   ├── config/                  # Centralized application configuration
│   │   ├── env.ts               # Runtime environment validator with client/server security barrier
│   │   └── app.ts               # Global system limits, feature flags, pagination settings
│   ├── lib/
│   │   ├── errors.ts            # Domain error classes & standardized error normalization
│   │   ├── logger.ts            # Structured JSON logger with automated PII & credential redaction
│   │   ├── platform/
│   │   │   └── bridge.ts        # Isomorphic hardware bridge (GPS, Camera, Network, App state)
│   │   └── supabase/
│   │       ├── client.ts        # Safe browser & mobile Supabase client (Anon key only)
│   │       ├── server.ts        # Server-only admin client (Service role key restricted)
│   │       └── health.ts        # Backend connectivity probe & diagnostics
│   └── types/                   # Strict TypeScript definitions
│       ├── database.ts          # Strongly typed PostgreSQL database schema
│       └── roles.ts             # 16-tier BAIF role system & permissions
├── capacitor.config.ts          # Capacitor configuration (`org.baif.hrmis`, webDir: `out`)
├── next.config.mjs              # Dual-target Next.js config (SSR for Web, Static Export for Mobile)
├── tsconfig.json                # Strict TypeScript configuration
└── package.json                 # Core scripts and dependencies
```

---

## ⚡ Quick Start & Development

### 1. Prerequisites
- **Node.js**: v20.18+ or v22.12+ (LTS recommended)
- **npm**: v10+
- **Android Studio** (for Android builds): Android SDK 34, JDK 17
- **Xcode** (for iOS builds, macOS only): Xcode 15+, Command Line Tools, CocoaPods (`sudo gem install cocoapods`)
- **Supabase CLI**: For local database development (`brew install supabase/tap/supabase` or `npm install -g supabase`)

### 2. Environment Configuration
Clone the repository and copy the environment template:
```bash
cp .env.example .env.local
```

Edit `.env.local` with your target Supabase credentials:
```env
NEXT_PUBLIC_APP_ENV=development
NEXT_PUBLIC_APP_TARGET=web
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
# Server-only key (NEVER set NEXT_PUBLIC_ on this key):
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
```

### 3. Run Web Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) to view the portal.

---

## 📱 Mobile Architecture & Capacitor Packaging

### Dual-Target Rendering Strategy
Capacitor packages the frontend inside a native WebView (`WKWebView` on iOS, `WebView` on Android). A native WebView **cannot** execute a Node.js server. 

To achieve 100% shared UI while retaining server capabilities on web:
1. **Web Target (`NEXT_PUBLIC_APP_TARGET=web`)**: Built via `npm run build:web`. Next.js runs in full server mode on Vercel with Server-Side Rendering (SSR) and API routes.
2. **Mobile Target (`NEXT_PUBLIC_APP_TARGET=mobile`)**: Built via `npm run build:mobile`. Next.js executes `output: 'export'` generating a zero-Node static bundle into `out/`. The mobile app connects securely to Supabase over HTTPS and WebSockets.

### Native Hardware Bridge (`src/lib/platform/bridge.ts`)
Hardware access is abstracted through an isomorphic bridge that seamlessly falls back between native Capacitor plugins and Web APIs:
* **Geolocation**: `@capacitor/geolocation` with high accuracy and 10s timeout on mobile; standard `navigator.geolocation` on web.
* **Camera & Photo**: `@capacitor/camera` with base64/dataUrl capture on mobile; file upload input on web.
* **Network Status**: `@capacitor/network` with real-time connectivity change listeners for offline synchronization.
* **App State**: `@capacitor/app` for mobile lifecycle events (pause/resume).

### Mobile Build Commands
```bash
# 1. Build static export for mobile
npm run build:mobile

# 2. Sync web assets and plugins to native projects
npm run cap:sync

# 3. Open Android Studio
npm run cap:android

# 4. Open Xcode (macOS only)
npm run cap:ios
```

---

## 🗄️ Database Management & Migrations

All migrations and seed files reside in [`supabase/`](./supabase/):
* **Baseline Schema**: [`supabase/migrations/20261023000001_initial_schema.sql`](./supabase/migrations/20261023000001_initial_schema.sql)
  * Defines 15 core domain tables (`user_profiles`, `attendance_logs`, `leave_requests`, `dar_entries`, `tour_plans`, `tour_reports`, etc.).
  * Enables strict Row Level Security (RLS) on every table.
  * Configures immutable audit logging via triggers on `audit_logs`.
* **Seed Data**: [`supabase/seed.sql`](./supabase/seed.sql)
  * 33 Gujarat districts, 5 focus talukas, Gujarat State Office, SSP 2.0 project record, and 4 statutory leave types.

### Running Migrations
```bash
# Start local Supabase containers (requires Docker)
supabase start

# Apply pending migrations
supabase db reset

# Create a new schema migration
supabase migration new <migration_name>

# Push migrations to staging/production
supabase db push
```

---

## 🧪 Testing & Automated Verification

The project includes an end-to-end verification pipeline:

```bash
# Strict TypeScript compilation check (0 errors)
npm run type-check

# ESLint code style and quality check
npm run lint

# Architectural invariants and security boundary tests
npm test

# Full production web compilation
npm run build:web

# Full mobile static export
npm run build:mobile
```

All checks are automatically executed on every pull request and push to `main`/`dev` via GitHub Actions ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)).

---

## 🔒 Security Principles & Invariants

1. **Client Key Isolation**: The Supabase `service_role` key is strictly forbidden from client bundles and Capacitor builds. `src/config/env.ts` enforces a runtime security assertion throwing an error if `getServerConfig()` is called in any browser or mobile WebView context.
2. **Zero-Trust RLS**: Every PostgreSQL query executed with the `anon` key is filtered by PostgreSQL Row Level Security based on the verified JWT claims (`auth.uid()`).
3. **Structured Logging & Sanitization**: `src/lib/logger.ts` automatically strips passwords, authorization headers, bearer tokens, and masks Aadhaar/PAN/phone numbers before logging.
4. **No Secrets in Source Control**: `.gitignore` strictly protects `.env*.local`, `.env.production`, and `.env.staging`. Production secrets are managed securely via Vercel and Supabase dashboard environments.

