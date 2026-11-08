# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
# Comprehensive Application & Database Security Review

**Document Reference:** `docs/security-review.md`  
**Security Lead:** Independent Principal Application Security Engineer & PostgreSQL Security Auditor  
**Date:** November 9, 2026  
**Assessment Target:** Full System Security Architecture (Phases 1–16, Migrations 1–25)  
**Security Standard:** OWASP Top 10, CWE/SANS Top 25, PostgreSQL Least-Privilege Architecture  
**Overall Security Verdict:** **ACCEPT WITH CONDITIONS — PRODUCTION RELEASE GATED**  

---

## 1. Executive Security Summary

An exhaustive security assessment of the integrated BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS was conducted across the database schema, Row Level Security (RLS) policies, database triggers, server-side RPCs, client service layers, API boundaries, and authentication workflows.

The application demonstrates exceptional defense-in-depth characteristics:
- **Zero Client-Controlled Authorization:** Roles, permissions, geographic mappings, and project scopes are derived strictly from database-enforced session claims (`get_auth_user_role()`, `get_auth_employee_id()`, `get_auth_user_district_ids()`). Client-side role manipulation is completely thwarted at the PostgreSQL engine boundary.
- **Strict Multi-Tenant & Geographic Isolation:** State Managers, District Managers, Block Managers, and Programme Managers are strictly isolated to their authorized jurisdictions and projects. Cross-district or cross-project data access is systematically denied.
- **Tamper-Proof Audit Logging:** Table `public.system_activity_logs` is append-only. Triggers enforce `REVOKE TRUNCATE, UPDATE, DELETE ON public.system_activity_logs FROM PUBLIC, authenticated, anon`. Every report export, employee status transition, attendance regularisation, and lifecycle change generates an immutable audit record.
- **Defense Against Output Injections:**
  - **CWE-1236 (Formula Injection):** All cell values exported to CSV/Excel are sanitized by `sanitizeForSpreadsheet()` via prefix character escaping (`'`, `=`, `+`, `-`, `@`, `\t`, `\r`).
  - **CWE-79 (Stored XSS):** Printable PDF/HTML documents escape all headers, cell contents, and metadata via `escapeHtml()`, eliminating script execution sinks.
- **Private Document Isolation:** HR documents and sensitive certificates are stored in private storage buckets gated by strict RLS and time-limited signed URLs, preventing unauthenticated or cross-employee retrieval.

---

## 2. Authentication & Account Lifecycle Assessment

### 2.1 Seven Hierarchical Account Types

| Role Identifier | Operational Mandate | Database Authorization Scope | UI Route Restrictions |
|---|---|---|---|
| **`SUPER_ADMIN`** | System Owner & Global Administrator | Organization-wide; bypasses geographic and project scoping; manages accounts. | Unrestricted access across all administration panels. |
| **`MIS_MANAGER`** | Data Analyst & Executive Monitor | Organization-wide read-only access for compliance, audit logs, and reports. | Full reporting, analytics, and operational audit dashboards. |
| **`STATE_MANAGER`** | Gujarat State Operations Head | State-wide operational authority over all Gujarat districts and blocks. | State-wide attendance, DAR, tasks, compliance, and reports. |
| **`PROGRAMME_MANAGER`** | Project Lead (e.g. SSP 2.0, Watershed) | Strictly scoped to employees and operational records mapped to assigned project(s). | Project interventions, tasks, KRA reviews, project reports. |
| **`DISTRICT_MANAGER`** | District Operational Lead (e.g. Dahod) | Scoped strictly to employees mapped to assigned district(s) via home district or mappings. | District field visits, attendance regularisations, staff tours. |
| **`BLOCK_MANAGER`** | Taluka / Block Supervisor (e.g. Jhalod) | Scoped strictly to employees and villages in assigned block(s). | Block task monitoring, daily DAR verification, local attendance. |
| **`EMPLOYEE`** | Field Staff / Community Mobilizer | Strictly isolated to self records (`employee_id = get_auth_employee_id()`). | Self-service check-in, DAR submission, leave requests, own KRAs. |

### 2.2 Inactive & Suspended Account Lockdown
- **Enforcement Mechanism:** Inactive employee records (`is_active = FALSE`) are blocked by `fn_protect_system_metadata` and table RLS policies. Deactivated employees cannot check in, submit DARs, request leaves, or view confidential documents.
- **Zero Cascade Deletion:** When an employee exits or is deactivated, historical attendance punches, daily activities, leave ledgers, and signed documents remain permanently preserved for statutory audit compliance (`ON DELETE RESTRICT` or historical ledger retention).

---

## 3. Database Security, RLS & RPC Hardening

### 3.1 Migration Integrity & Sequence
The database schema consists of **25 sequential forward-only migrations** (`20261023000001_initial_schema.sql` through `20261109000005_phase16_integrated_qa_and_security_hardening.sql`).
- Historical migrations 1 through 24 remain unmodified.
- Migration 25 cleanly resolves reporting scope divergence (SEC-15-02), multi-punch attendance counting (DAT-15-01), multi-day leave clipping (DAT-15-02), and server-side aggregation (PERF-15-01).

### 3.2 SECURITY DEFINER RPC Hardening Review
Every PostgreSQL function executing with `SECURITY DEFINER` was audited against least-privilege standards:

| RPC Function | Defining Schema | Explicit `search_path` | Caller Identity Validation | Least-Privilege Grants |
|---|---|---|---|---|
| `fn_get_reporting_summary` | `public` | `SET search_path = public` | Checks `auth.uid()` and `get_auth_employee_id()`. Clamps `EMPLOYEE` to self. | Granted to `authenticated`; revoked from `PUBLIC` and `anon`. |
| `fn_audit_report_export` | `public` | `SET search_path = public` | Derives `v_user_id := auth.uid()` server-side; rejects unauthenticated callers. | Granted to `authenticated`; revoked from `PUBLIC` and `anon`. |
| `fn_get_leave_ledger_summary` | `public` | `SET search_path = public` | Validates `auth.uid() IS NOT NULL`; aggregates bounded array of employee IDs. | Granted to `authenticated`; revoked from `PUBLIC` and `anon`. |
| `fn_enforce_compliance_exemption_guard` | `public` | `SET search_path = public` | Rejects employee self-exemption with SQLSTATE `42501`. | Trigger function on `compliance_exemptions`. |
| `fn_protect_system_metadata` | `public` | `SET search_path = public` | Prohibits ordinary users from altering roles, IDs, or audit timestamps. | Attached to `employees`. |

---

## 4. Export Security & Injection Defenses

### 4.1 Formula Injection (CWE-1236) Defense
Exported CSV files are processed via `sanitizeForSpreadsheet()`:
```typescript
const FORMULA_INJECTION_PREFIXES = ["=", "+", "-", "@", "\t", "\r"];

export function sanitizeForSpreadsheet(val: unknown): string {
  if (val === null || val === undefined) return "";
  let str = String(val);
  const trimmed = str.trimStart();
  if (trimmed.length > 0 && FORMULA_INJECTION_PREFIXES.includes(trimmed[0])) {
    str = "'" + str;
  }
  return str;
}
```
- RFC 4180 compliance wraps fields containing commas, quotes, and newlines in double quotes, escaping quotes as `""`.
- Prepends `\uFEFF` (UTF-8 Byte Order Mark) for accurate Gujarati Unicode rendering in Excel.

### 4.2 Stored XSS (CWE-79) Defense in Printable Documents
Printable HTML reports generated in `ExportService.openPrintableView()` sanitize all dynamic inputs using `escapeHtml()`:
```typescript
export function escapeHtml(val: unknown): string {
  if (val === null || val === undefined) return "";
  return String(val)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
```
All headers, table cell data, report titles, generated-by names, and filter strings are escaped before HTML interpolation. Tested against malicious script payloads (`<script>`, `<img src=x onerror=...>`, `javascript:`) with zero script execution sinks.

---

## 5. Storage Security & Document Protection

1. **Private Storage Buckets:** All HR documents, attendance selfies, and training certificates reside in private Supabase Storage buckets (`hr_documents`, `attendance_photos`, `training_certificates`).
2. **Access Control via RLS:** Direct unauthenticated access to storage buckets is denied. Retrieval requires a short-lived signed URL generated via `DocumentService` or manager authorization.
3. **Cross-Employee Document Isolation:** Field officers cannot generate signed URLs or access document paths belonging to other employees.
4. **Lifecycle Audit Logging:** Every document upload, view, and deletion records an immutable event in `document_access_logs`.

---

## 6. Secret Leakage & Credential Hygiene

- **Codebase Pattern Scan:** Comprehensive scanning of the repository confirmed that `SUPABASE_SERVICE_ROLE_KEY`, database connection passwords, and private signing keys are **never committed** to git history.
- **Client Bundle Isolation:** Only public anonymous keys prefixed with `NEXT_PUBLIC_` (`NEXT_PUBLIC_SUPABASE_ANON_KEY`) are present in client bundles, fully protected by Row Level Security.
- **Sensitive Log Redaction:** The application logging utility (`logger.ts`) automatically redacts passwords, tokens, and PII before output.

---

## 7. Residual Risks & Security Recommendations

| Risk Item | Residual Risk Level | Context & Mitigation Strategy |
|---|---|---|
| **Antivirus / Malware Scanning on Uploads** | **Medium** | Supabase Storage RLS validates file extensions and mime types, but binary antivirus / ClamAV scanning must be integrated at the cloud edge prior to production file ingestion. |
| **External Email/SMS Rate Limiting** | **Medium** | Channels are currently disabled. Once enabled in production, an API gateway rate limiter (e.g. Upstash Redis / Cloudflare) must throttle outbound SMS/email dispatch to prevent billing exhaustion. |
| **Physical Device Root / Jailbreak Detection** | **Low** | Mobile apps on rooted Android or jailbroken iOS devices could permit local database extraction. Integrate `@capacitor/jailbreak-root-detection` in mobile release pipeline. |

