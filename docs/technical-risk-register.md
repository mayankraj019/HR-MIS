# Enterprise HR MIS: Comprehensive Technical Risk Register

**Document Version:** 1.0.0  
**Project:** Human Resources Management Information System (HR MIS) — Swayamshree Project (SSP 2.0)  
**Organization:** BAIF Livelihoods (Gujarat) / BAIF Development Research Foundation  
**Authors:** Senior Software Architect, Business Analyst, Mobile Architect & Security Engineer  
**Status:** Baseline Risk Assessment  
**Date:** October 2026  

---

## 1. Risk Evaluation Matrix

Risks are evaluated using a 5×5 Impact vs. Likelihood scoring framework:
- **Severity Score = Likelihood (1–5) × Impact (1–5)**
- **Critical (16–25)** | **High (10–15)** | **Medium (5–9)** | **Low (1–4)**

```mermaid
quadrantChart
    title Technical & Operational Risk Landscape
    x-axis Low Likelihood --> High Likelihood
    y-axis Low Impact --> High Impact
    quadrant-1 High Impact / High Likelihood (CRITICAL)
    quadrant-2 High Impact / Low Likelihood (SIGNIFICANT)
    quadrant-3 Low Impact / Low Likelihood (MONITOR)
    quadrant-4 Low Impact / High Likelihood (OPERATIONAL)
    "Offline Sync Race Conditions": [0.75, 0.85]
    "Capacitor Background Throttling": [0.85, 0.70]
    "RLS Subquery Latency": [0.65, 0.75]
    "Camera OOM on Budget Android": [0.70, 0.65]
    "Unspecified Attendance Policies": [0.80, 0.60]
    "Service Role Key Exposure": [0.20, 0.95]
    "Apple App Store Review Delays": [0.60, 0.50]
    "Supabase Pro Usage Spikes": [0.40, 0.45]
```

---

## 2. Technical Risk Register

| Risk ID | Category | Risk Description | Likelihood | Impact | Severity | Preventive Mitigation Strategy | Contingency Plan |
|:---:|:---|:---|:---:|:---:|:---:|:---|:---|
| **`RSK-01`** | **Mobile Architecture** | **Capacitor Background Execution Limitation**: iOS suspends WebViews after ~30s; Android Doze throttles network. Background sync cannot run reliably when app is closed. | **4 (High)** | **4 (High)** | **16 (Critical)** | Do not architect real-time background sync. Sync deterministically on: (1) App resume (`appStateChange`), (2) Network reconnect (`networkStatusChange`), and (3) Prominent manual "Sync Now" button. | Provide a persistent status badge showing "X items pending sync" with a manual sync trigger. |
| **`RSK-02`** | **Data Integrity** | **Offline Synchronization Race Conditions & Duplicates**: Submitting offline records during weak connectivity can cause duplicate server inserts or stale updates. | **4 (High)** | **4 (High)** | **16 (Critical)** | Assign client UUIDv7 before network transmission; enforce server-side `Idempotency-Key` tracking and PostgreSQL unique constraints on `(employee_id, date, type)`. | Automatic retry with exponential backoff; quarantine unresolvable conflicts into a user-visible conflict queue. |
| **`RSK-03`** | **Performance** | **RLS Policy Latency on Multi-Tier Hierarchies**: Recursive subqueries evaluating manager trees, project assignments, and districts across thousands of rows can cause slow queries (> 3s). | **3 (Med)** | **4 (High)** | **12 (High)** | Use PostgreSQL `SECURITY DEFINER STABLE` helper functions (`get_auth_user_project_ids()`); cache role claims in JWT `app_metadata`; index all foreign keys. | Pre-aggregate geographic and manager hierarchy into a flattened materialized path / lookup cache. |
| **`RSK-04`** | **Mobile Performance** | **Camera Memory Out-Of-Memory (OOM) Crashes on Budget Android Phones**: High-res photos (50MP+) loaded as base64 in WebViews cause memory exhaustion and app crashes. | **4 (High)** | **3 (Med)** | **12 (High)** | Configure `@capacitor/camera` to downsample images to 1280×720, JPEG quality 0.7 (< 500KB); write directly to filesystem URI, never base64 string. | Fallback to native system camera intent if webview canvas fails. |
| **`RSK-05`** | **Security** | **Client-Side Key Exposure**: Leaking Supabase `service_role` key or secret API credentials in client-side Next.js bundle or Capacitor mobile package. | **1 (Low)** | **5 (Crit)** | **5 (Medium)** | Strict CI/CD linting rule: forbid `SUPABASE_SERVICE_ROLE_KEY` in `NEXT_PUBLIC_` env vars. Client uses only `anon` public key; service key restricted to Server Actions. | Immediate credential rotation via Supabase Dashboard; invalidate all active sessions. |
| **`RSK-06`** | **Governance** | **Undefined Attendance & Leave Policies**: Missing organization rules for late arrivals, shift hours, grace periods, and leave quotas can block business logic completion. | **4 (High)** | **3 (Med)** | **12 (High)** | Create configurable system parameters (`shift_start_time`, `grace_period_mins`) in a `system_configurations` table rather than hard-coding business thresholds. | Baseline with standard enterprise defaults (9:30 AM start, 15m grace) subject to stakeholder sign-off. |
| **`RSK-07`** | **Mobile Distribution** | **Apple App Store & Play Store Review Delays**: Enterprise internal apps can face rejection if reviewers require login credentials or deem it "not for general public". | **3 (Med)** | **3 (Med)** | **9 (Medium)** | Provide demo review credentials and a video walkthrough in App Review notes. Use Apple Business Manager / Custom App Distribution or Google Internal App Sharing if needed. | Distribute Android APK directly via enterprise MDM or secure portal if Play Store is delayed. |
| **`RSK-08`** | **Infrastructure Cost** | **Supabase & Vercel Usage Spikes**: Rapid accumulation of uncompressed field visit photos and PDF generation could breach Pro tier storage/compute quotas. | **2 (Low)** | **3 (Med)** | **6 (Medium)** | Enforce client-side photo compression (< 500KB); establish 90-day cold storage archival policy; cache generated report PDFs. | Upgrade to Supabase Team tier or attach external Cloudflare R2 bucket for cheap long-term image storage. |
| **`RSK-09`** | **Data Privacy** | **GPS Location Tracking Privacy & Battery Drain**: Continuous background location tracking is legally sensitive and drains field staff device battery. | **2 (Low)** | **4 (High)** | **8 (Medium)** | Zero continuous background tracking. GPS is polled strictly on-demand when the user clicks "Check In", "Check Out", or "Submit Field Visit". | Explicit in-app consent disclosure modal explaining location is only recorded at the moment of submission. |
| **`RSK-10`** | **Compliance** | **Audit Trail Tampering Risk**: Direct database updates by DBAs or malicious actors altering historical attendance or financial records. | **1 (Low)** | **5 (Crit)** | **5 (Medium)** | Database trigger on operational tables writes to an append-only `system_activity_logs` table; `UPDATE` and `DELETE` privileges are explicitly revoked for all users. | Ship audit logs to an external immutable syslog/CloudWatch bucket weekly for forensics. |
