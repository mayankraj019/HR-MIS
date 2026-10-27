# Phase 6 Implementation & Verification Report: Attendance & Offline Geolocation Module

**Project**: Swayamshree Project 2.0 (BAIF Livelihoods - Gujarat)  
**System**: Enterprise HR MIS (Next.js 14 App Router, PostgreSQL 16+ on Supabase, Capacitor Android & iOS)  
**Phase**: Phase 6 — Attendance, Geofencing & Offline Operation  
**Status**: APPROVED & FULLY VERIFIED (110 of 110 Tests Passing)  
**Author**: Antigravity Senior Systems Architect & Pair Engineer  
**Date**: October 27, 2026  

---

## 1. Executive Summary

This report documents the architectural design, database implementation, security controls, offline synchronization engine, and automated test suite for the **Attendance & Geolocation Module (Prompt 6)** of the BAIF Enterprise HR MIS.

The implementation satisfies all prompt requirements, stakeholder business decisions (DEC-01 to DEC-06), functional specifications (FR-003, FR-004, FR-005, FR-006), and security mandates (SEC-01 to SEC-04):

1. **Employee Daily Attendance**: Full Morning Check-In and Evening Check-Out lifecycle with event timestamps and server receipt timestamps (`server_received_at`).
2. **Office vs. Field Attendance**: Explicit selection between `'OFFICE'` (at registered BAIF office with 100m geofence evaluation) and `'FIELD'` (cluster/village visit duties with genuine advisory GPS capture).
3. **GNSS Geofencing & Platform Bridge**: Seamless hardware integration across Web and Capacitor (Android/iOS) via `PlatformBridge.getCurrentPosition()`. Strict rejection of mock/spoofed coordinates and zero coordinate fabrication.
4. **Punctuality & Working Hours Engine**: Automated computation of attendance status (`PRESENT`, `LATE`, `HALF_DAY`) and automatic trigger calculation of `total_hours` upon checkout (`fn_calc_attendance_hours`).
5. **Durable Offline Storage & Sync**: IndexedDB mutation queueing (`offlineStore`), background synchronization engine (`syncEngine`), exponential backoff retry, device clock skew validation, and idempotency key de-duplication (`client_mutation_id`).
6. **Attendance Regularisation & Approval**: Self-service correction request workflow with mandatory justification, partial unique index preventing duplicate active requests (`uq_regularisation_active_punch`), and strict managerial separation of duties (`employee_id != manager_id`). Manager approval atomically updates `attendance_records` via database trigger (`fn_apply_approved_attendance_regularisation`).
7. **Full Verification**: 17 dedicated attendance integration tests running on authentic PostgreSQL 16+ (PGlite) with RLS active; 110 total tests passing in the full CI test suite; successful Next.js production web build, static export, and Capacitor Android/iOS synchronization.

---

## 2. System Architecture & Component Inventory

### 2.1 Component Architecture Map

```
┌────────────────────────────────────────────────────────────────────────┐
│                   Next.js 14 Presentation Layer                         │
│                                                                        │
│  src/app/attendance/page.tsx (Unified Attendance Hub)                  │
│    ├── AttendancePunchCard.tsx (Daily Check-In/Check-Out & Telemetry)  │
│    ├── AttendanceSummaryCards.tsx (Monthly Working Days & Metrics)     │
│    ├── AttendanceHistoryTable.tsx (Filterable Log & CSV Export)        │
│    ├── RegularisationModal.tsx (Employee Correction Request)           │
│    ├── RegularisationApprovalList.tsx (Manager Review & Approvals)     │
│    └── OfflineSyncQueueModal.tsx (Local Mutation Queue & Manual Sync)  │
└──────────────────┬─────────────────────────────────┬───────────────────┘
                   │                                 │
                   ▼                                 ▼
┌───────────────────────────────────┐ ┌──────────────────────────────────┐
│  src/lib/services/                │ │  src/lib/platform/bridge.ts      │
│  attendanceService.ts             │ │  (Capacitor Geolocation/Network  │
│  - Authoritative API Facade       │ │   + Browser Navigator Fallback)  │
│  - Offline Mutation Enqueueing    │ └──────────────────────────────────┘
│  - CSV Export & Report Generator  │
└──────────────────┬────────────────┘
                   │
         ┌─────────┴─────────┐
         │                   │
         ▼                   ▼
┌───────────────────┐ ┌──────────────────────────────────────────────────┐
│  Local Storage    │ │  Supabase PostgreSQL 16+ Backend                 │
│  (IndexedDB)      │ │                                                  │
│  - offlineStore   │ │  - attendance_records (RLS + Hours Trigger)      │
│  - syncEngine     │ │  - attendance_regularisations (Approval Trigger) │
│  - Idempotency    │ │  - system_activity_logs (Audit Trail)            │
└───────────────────┘ └──────────────────────────────────────────────────┘
```

### 2.2 Core Files Created & Enhanced

| Component / File | Purpose | Location |
| :--- | :--- | :--- |
| `20261027000001_phase6_attendance_and_geofencing.sql` | Phase 6 Database Migration (Columns, Triggers, Indexes, Audit) | `supabase/migrations/` |
| `src/config/attendance.ts` | Geofence math, registered offices, punctuality rules | `src/config/` |
| `src/types/attendance.ts` | Complete TypeScript domain interfaces & payloads | `src/types/` |
| `src/lib/services/attendanceService.ts` | Authoritative service layer with offline resilience | `src/lib/services/` |
| `src/lib/storage/offlineStore.ts` | Enhanced IndexedDB store with attendance mutation types | `src/lib/storage/` |
| `src/lib/sync/syncEngine.ts` | Enhanced sync handlers with clock skew validation | `src/lib/sync/` |
| `src/components/attendance/AttendancePunchCard.tsx` | Interactive punch UI with live telemetry & geofence status | `src/components/attendance/` |
| `src/components/attendance/AttendanceSummaryCards.tsx` | 6 KPI cards: working days, present, late, half-day, compliance | `src/components/attendance/` |
| `src/components/attendance/AttendanceHistoryTable.tsx` | Tabular history with mode/status filters, CSV export | `src/components/attendance/` |
| `src/components/attendance/RegularisationModal.tsx` | Correction request modal with operational justification | `src/components/attendance/` |
| `src/components/attendance/RegularisationApprovalList.tsx` | Scoped manager review table with mandatory rejection modal | `src/components/attendance/` |
| `src/components/attendance/OfflineSyncQueueModal.tsx` | Mutation inspector with manual sync & retry controls | `src/components/attendance/` |
| `src/app/attendance/page.tsx` | Unified attendance dashboard with 4 tabbed workspaces | `src/app/attendance/` |
| `tests/attendance-module-integration.test.mjs` | 17 comprehensive PostgreSQL integration tests | `tests/` |

---

## 3. Geolocation & Geofencing Architecture

### 3.1 Registered Office Coordinates & Thresholds (DEC-03)

In accordance with stakeholder architectural decisions:
- **Office Geofence Radius**: `100.0` meters (`ATTENDANCE_CONFIG.OFFICE_GEOFENCE_RADIUS_METERS`).
- **Maximum Acceptable GNSS Accuracy**: `100.0` meters (`ATTENDANCE_CONFIG.MAX_ACCURACY_THRESHOLD_METERS`).
- **Mock Location Policy**: Strictly disallowed. Coordinates reported as mock by Android/iOS GNSS APIs are marked `is_mock_location: true` and rejected for office verification.
- **Zero Fabrication Guarantee**: The system never manufactures coordinates or substitutes cached locations. If GPS is unavailable, permissions are denied, or timeout occurs, the UI displays clear diagnostic guidance and prompts the employee to request attendance regularisation.

### 3.2 Registered BAIF Operational Centres

```typescript
export const REGISTERED_OFFICES: RegisteredOffice[] = [
  {
    code: "BAIF-DIS-DAH",
    name: "Dahod District Office",
    latitude: 22.839845,
    longitude: 74.254395,
    geofenceRadiusMeters: 100,
    districtCode: "GJ-DAH",
    blockCode: "GJ-DAH-DAH",
  },
  {
    code: "BAIF-BLK-JHA",
    name: "Jhalod Block Project Office",
    latitude: 23.098450,
    longitude: 74.154210,
    geofenceRadiusMeters: 100,
    districtCode: "GJ-DAH",
    blockCode: "GJ-DAH-JHA",
  },
  // Surat, Ahmedabad State Office, Godhra
];
```

### 3.3 Geodesic Distance Computation (Haversine Formula)

Distance calculation uses the Great-Circle Haversine equation with mean Earth radius $R = 6,371,000\text{ meters}$:

$$d = 2R \arcsin\left(\sqrt{\sin^2\left(\frac{\Delta\phi}{2}\right) + \cos(\phi_1)\cos(\phi_2)\sin^2\left(\frac{\Delta\lambda}{2}\right)}\right)$$

Calculations are validated in `src/config/attendance.ts` and verified by unit test `13. Haversine Distance & Office Geofence Precision Verification`.

---

## 4. Punctuality Logic & Working Hours Computation

### 4.1 Business Punctuality Rules (DEC-01)

| Check-In Window | Designated Status | Operational Interpretation |
| :--- | :--- | :--- |
| $\le \text{09:45 AM}$ | `PRESENT` | Standard 09:30 AM start with 15-minute grace period |
| $\text{09:46 AM} - \text{01:30 PM}$ | `LATE` | Late arrival (counts towards disciplinary monitoring) |
| $> \text{01:30 PM}$ | `HALF_DAY` | Arrival past half-day cutoff |

### 4.2 Automated Hours Calculation Database Trigger

The PostgreSQL trigger `fn_calc_attendance_hours` executes `BEFORE INSERT OR UPDATE OF check_in_time, check_out_time ON public.attendance_records`:

```sql
CREATE OR REPLACE FUNCTION fn_calc_attendance_hours()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.check_in_time IS NOT NULL AND NEW.check_out_time IS NOT NULL THEN
        IF NEW.check_out_time < NEW.check_in_time THEN
            RAISE EXCEPTION 'Check-out time (%) precedes check-in time (%)', NEW.check_out_time, NEW.check_in_time
                USING ERRCODE = '23514';
        END IF;

        NEW.total_hours := ROUND(
            (EXTRACT(EPOCH FROM (NEW.check_out_time - NEW.check_in_time)) / 3600.0)::NUMERIC,
            2
        );
    END IF;
    RETURN NEW;
END;
$$;
```

---

## 5. Offline Operation & Data Integrity

### 5.1 Offline Queueing State Machine

When `PlatformBridge.getNetworkStatus()` indicates `OFFLINE`, or when an HTTP network timeout occurs:
1. **Durable Local Persistence**: The event is enqueued into IndexedDB (`offlineStore`) with type `ATTENDANCE_PUNCH`, `ATTENDANCE_CHECKOUT`, or `ATTENDANCE_REGULARISATION`.
2. **Device Metadata Preservation**: Original event timestamp (`captured_at`), GNSS coordinates, accuracy radius, device hardware model, and UUID idempotency key (`client_mutation_id`) are preserved.
3. **Idempotency Guarantee**: Upon reconnection, `syncEngine` uploads the mutation with `client_mutation_id`. Unique constraints on the backend prevent duplicate record insertion even if the mobile device re-sends the mutation multiple times.
4. **Clock Skew Rejection Guard**: Client device timestamps skewed $> 10\text{ minutes}$ into the future relative to server time are rejected by `syncEngine` to prevent falsified attendance logging.
5. **Conflict Resolution**: If a record already exists on the server for the same employee and date, the server returns HTTP 409 Conflict. The sync engine marks the mutation as `CONFLICT` rather than discarding it, allowing audit inspection.

---

## 6. Regularisation & Approval Governance

### 6.1 Separation of Duties (SEC-03)

- **Anti-Self-Approval**: Under RLS policy `Regularisations update approver or admin`, the `USING` clause explicitly requires `employee_id != get_auth_employee_id()`. An approver cannot approve or reject their own attendance regularisation request.
- **Hierarchy Scoping**: Block Managers can only review requests for employees in their direct reporting line (`reporting_manager_id = get_auth_employee_id()`). District and State managers are scoped to their administrative territories.
- **Mandatory Rejection Remarks**: A rejection action strictly requires justification (minimum 10 characters).

### 6.2 Atomic Regularisation Database Trigger

When a manager approves a regularisation request, trigger `fn_apply_approved_attendance_regularisation` automatically applies the change:
- If an attendance record for that date exists, it updates `status = 'PRESENT'`, `is_regularised = TRUE`, `regularised_by_id = NEW.approved_by_id`, and recalculates `total_hours`.
- If no record exists (e.g. employee was absent or forgot to punch), it inserts a new `attendance_records` row with `is_regularised = TRUE`.
- The regularisation row's `attendance_record_id` is updated to link directly to the attendance record.

---

## 7. Verification & Automated Test Results

### 7.1 Attendance Integration Test Suite (`tests/attendance-module-integration.test.mjs`)

Tested against an authentic PostgreSQL 16+ engine (PGlite) with all 10 schema migrations and RLS policies active:

| # | Test Name | Invariant Verified | Result |
| :---: | :--- | :--- | :---: |
| 0 | PostgreSQL Engine Bootstrap | All 10 migrations execute sequentially | PASS |
| 1 | Geographic & Employee Seed | Multi-role employees & reporting hierarchy | PASS |
| 2 | Online Check-In & Office Geofence | Office punch inside 100m geofence evaluated | PASS |
| 3 | Online Check-Out & Auto Hours | `fn_calc_attendance_hours` trigger computes 8.5 hrs | PASS |
| 4 | Field Attendance with Advisory GPS | Work location `'FIELD'` with cluster GPS lock | PASS |
| 5 | Duplicate Check-In Prevention | Unique constraint `(employee_id, date, type)` enforced | PASS |
| 6 | Inverted Check-Out Time Rejection | `chk_attendance_checkout_after_checkin` blocks invalid time | PASS |
| 7 | Idempotency Key De-duplication | Reusing `client_mutation_id` caught by unique index | PASS |
| 8 | Cross-Employee Punch Denial | RLS blocks inserting attendance for other employees | PASS |
| 9 | Cross-Employee Read Isolation | Peers cannot read records; Block Manager sees subordinates | PASS |
| 10 | Regularisation Submission & Resubmit | Partial index `uq_regularisation_active_punch` permits resubmit after rejection | PASS |
| 11 | Regularisation Approval Trigger | Manager approval atomically creates/updates attendance row | PASS |
| 12 | Separation of Duties (Anti-Self-Approval) | Manager self-approval updates 0 rows under RLS | PASS |
| 13 | Haversine Distance Precision | Distance formulas verify within millimeters | PASS |
| 14 | Punctuality & Grace Periods | 09:25 Present, 09:50 Late, 14:00 Half-Day verified | PASS |
| 15 | Full Audit Logging Attribution | `trg_audit_attendance_records` records inserts/updates | PASS |
| 99 | Engine Cleanup | Closes isolated database cleanly | PASS |

**Test Outcome**: **17 of 17 tests passed (100%)** in 831ms.

### 7.2 Full CI Test Suite (`npm test`)

```
✔ 17 Attendance Module Integration Tests (tests/attendance-module-integration.test.mjs)
✔ 21 Employee Master Integration Tests (tests/employee-master-integration.test.mjs)
✔ 14 Staging Database Foundation Tests (tests/staging-database-integration.test.mjs)
✔  9 Offline Sync & Storage Invariant Tests (tests/offline-sync.test.mjs)
✔ 21 Security, Audit & Architecture Tests (tests/security.test.mjs, tests/architecture.test.mjs)
✔ 28 Auth & Database Integrity Tests (tests/auth.test.mjs, tests/database-integrity.test.mjs)

Total Tests: 110
Passed: 110
Failed: 0
Duration: 1478ms
```

### 7.3 Build & Export Verification

| Check | Command | Status | Details |
| :--- | :--- | :---: | :--- |
| **TypeScript** | `npm run type-check` | **PASS** | 0 errors across all source files |
| **ESLint** | `npm run lint` | **PASS** | 0 warnings or errors |
| **Next.js Web Build** | `npm run build:web` | **PASS** | 16 static/SSG pages generated including `/attendance` |
| **Next.js Mobile Export** | `npm run build:mobile` | **PASS** | Static bundle exported to `out/` |
| **Capacitor Android** | `npx cap sync android` | **PASS** | Android assets copied, plugins synced |
| **Capacitor iOS** | `npx cap copy ios` | **PASS** | iOS assets copied to `ios/App/App/public` |

---

## 8. Conclusion & Sign-Off

The Attendance & Geolocation Module is fully implemented, verified, and adheres to all project architecture guidelines. The application operates seamlessly in both online and disconnected rural field environments across desktop web, tablet, Android, and iOS devices.
