# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
## Phase 14: Multi-Channel Notification Architecture & Delivery Specifications

**Date:** November 9, 2026  
**Module:** Notification Engine & Multi-Channel Dispatch  
**Status:** IMPLEMENTED (In-App Active; External Channels Disabled by Default)  

---

### 1. Architectural Overview

The notification architecture provides a resilient, auditable communication pipeline for compliance violations, managerial reminders, and system alerts across web and mobile platforms.

```
                          ┌────────────────────────┐
                          │   Compliance Engine    │
                          │ (Evaluations / Remind) │
                          └───────────┬────────────┘
                                      │
                                      ▼
                        ┌────────────────────────────┐
                        │    Idempotency Generator   │
                        │ notif:type:subtype:emp:date│
                        └─────────────┬──────────────┘
                                      │
                                      ▼
                  ┌──────────────────────────────────────┐
                  │    public.notifications (Database)   │
                  │   - Strict Recipient Isolation (RLS) │
                  │   - Immutable Message Body & Header  │
                  └───────────┬──────────────────────────┘
                              │
            ┌─────────────────┴─────────────────┐
            ▼                                   ▼
┌───────────────────────┐           ┌───────────────────────┐
│ In-App Delivery Engine│           │ External Dispatcher   │
│ - Live Header Bell    │           │ - MOCK / Provider-free│
│ - Notification Center │           │ - Disabled by Default │
│ - /notifications Page │           │ - Consent Checked     │
└───────────────────────┘           └───────────┬───────────┘
                                                │
                                                ▼
                                    ┌───────────────────────┐
                                    │ Delivery Attempts Log │
                                    │ - Bounded Retry (Max5)│
                                    │ - Exponential Backoff │
                                    └───────────────────────┘
```

---

### 2. In-App Notification Center & Read State Tracking

#### 2.1 Database Structure
The core notification record is stored in `public.notifications`:
- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `recipient_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT`
- `notification_type TEXT NOT NULL CHECK (IN ('SUBMISSION_OVERDUE', 'SUBMISSION_INCOMPLETE', 'COMPLIANCE_EXCEPTION', 'SUBMISSION_RESOLVED', 'COMPLIANCE_DIGEST', 'SYSTEM_ALERT'))`
- `title TEXT NOT NULL`
- `message TEXT NOT NULL`
- `severity TEXT NOT NULL DEFAULT 'INFO' CHECK (IN ('INFO', 'WARNING', 'CRITICAL'))`
- `reporting_period_start DATE`
- `reporting_period_end DATE`
- `compliance_evaluation_id UUID REFERENCES public.compliance_evaluations(id)`
- `action_url TEXT`
- `is_read BOOLEAN NOT NULL DEFAULT FALSE`
- `read_at TIMESTAMPTZ`
- `idempotency_key TEXT NOT NULL UNIQUE`
- `created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP`
- `updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP`

#### 2.2 Security Invariants: Recipient Isolation & Content Immutability
1. **Recipient Isolation (RLS):**
   ```sql
   CREATE POLICY "Notifications select policy" ON public.notifications
       FOR SELECT TO authenticated
       USING (
           recipient_id = public.get_auth_employee_id()
           OR public.is_super_admin()
       );
   ```
   Users and managers can only read notifications directed to their own employee ID. Cross-recipient snooping is completely prohibited.
2. **Content Immutability Trigger (`fn_notification_guard`):**
   When an employee updates a notification to mark it as read (`is_read = TRUE`), the trigger strictly blocks mutation of any other field:
   ```sql
   IF NEW.recipient_id != OLD.recipient_id OR
      NEW.notification_type != OLD.notification_type OR
      NEW.title != OLD.title OR
      NEW.message != OLD.message OR
      NEW.idempotency_key != OLD.idempotency_key THEN
       RAISE EXCEPTION 'Security Invariant Violation: Notification contents and recipients are immutable'
           USING ERRCODE = '42501';
   END IF;
   ```

---

### 3. Deduplication & Idempotency Key Specification

To prevent notification spam caused by repeated compliance evaluations or network retries, all notifications require a deterministic `idempotency_key` backed by a unique database constraint.

#### Format Specification:
```
notif:{notification_type}:{submission_type}:{recipient_id}:{period_start}
```

#### Examples:
- Daily Attendance Overdue:
  `notif:overdue:att:20000000-0000-0000-0000-000000000005:2026-11-03`
- Weekly Work Plan Reminder:
  `notif:incomplete:work_plan:20000000-0000-0000-0000-000000000005:2026-11-02`
- Post-Tour Report Overdue:
  `notif:overdue:tour_report:20000000-0000-0000-0000-000000000005:2026-11-01`

Any subsequent insert with the same idempotency key fails with `unique_violation` (`SQLSTATE 23505`), guaranteeing that an employee receives exactly one notification per overdue event per reporting period.

---

### 4. External Dispatch Client & Default-Disabled Safety

#### 4.1 Safety Switches
External notifications (Email and SMS) are strictly controlled via environmental feature flags:
```env
ENABLE_EMAIL_NOTIFICATIONS=false
ENABLE_SMS_NOTIFICATIONS=false
```

#### 4.2 Consent Verification Guard
The `ExternalNotificationClient` strictly checks recipient consent before initiating external communication:
```typescript
if (!hasRecipientConsent) {
  return {
    channel,
    status: "FAILED",
    provider: channel === "EMAIL" ? "SMTP" : "SMS_GATEWAY",
    errorMessage: `Delivery rejected: Recipient has not provided explicit consent for ${channel} alerts.`,
  };
}
```

#### 4.3 Development / Staging Mock Fallback
When external channels are disabled (default state), the client records an `ACCEPTED` status with a simulated response without contacting any external network endpoint or leaking secrets:
```typescript
if (!this.isChannelEnabled(channel)) {
  return {
    channel,
    status: "ACCEPTED",
    provider: channel === "EMAIL" ? "MOCK_SMTP_GATEWAY" : "MOCK_SMS_GATEWAY",
    providerResponse: {
      note: `External ${channel} notification disabled by default. Real message suppressed.`,
      timestamp: new Date().toISOString(),
    },
  };
}
```

---

### 5. Delivery Attempt Tracking & Bounded Exponential Retry Backoff

Every dispatch attempt across any channel is tracked in `public.notification_delivery_attempts`.

#### 5.1 Delivery Attempt Fields
- `notification_id UUID NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE`
- `channel TEXT NOT NULL CHECK (IN ('IN_APP', 'EMAIL', 'SMS'))`
- `attempt_number INTEGER NOT NULL DEFAULT 1 CHECK (attempt_number >= 1 AND attempt_number <= 5)`
- `status TEXT NOT NULL CHECK (IN ('PENDING', 'DISPATCHED', 'ACCEPTED', 'DELIVERED', 'FAILED', 'RETRY_SCHEDULED', 'EXHAUSTED'))`
- `provider TEXT NOT NULL`
- `error_message TEXT`
- `next_retry_at TIMESTAMPTZ`

#### 5.2 Bounded Retry Progression
Retries follow a bounded exponential backoff schedule:
- **Attempt 1:** Immediate initial delivery. If failed, schedule retry at `CURRENT_TIMESTAMP + 10 minutes`.
- **Attempt 2:** Second attempt (+30 minutes).
- **Attempt 3:** Third attempt (+2 hours).
- **Attempt 4:** Fourth attempt (+6 hours).
- **Attempt 5:** Final attempt (+24 hours). If failed, status transitions permanently to `EXHAUSTED`.

The trigger `fn_notification_delivery_attempt_guard` strictly prevents `attempt_number > 5`, protecting backend resources against infinite loops and retry floods.

---

### 6. Phase 14.1 Delivery Attempt Integrity & State Machine (SEC-14-01)

Migration 23 (`20261109000003_phase14_1_security_hardening.sql`) instituted database-level integrity and state machine controls on `public.notification_delivery_attempts`:

#### 6.1 Database Check Constraint
- `chk_attempt_number`: Explicitly restricts `attempt_number` to `1 <= attempt_number <= 5`.

#### 6.2 State Machine Trigger (`fn_notification_delivery_attempt_guard`)
1. **Terminal Delivered Lock:** Once an attempt is marked `DELIVERED`, status cannot be downgraded to `FAILED`, `PENDING`, or `RETRY_SCHEDULED`.
2. **Exhausted State Enforcement:** When attempt number reaches 5 and status is `FAILED` or `RETRY_SCHEDULED`, the record automatically transitions to terminal `EXHAUSTED` and `next_retry_at` is set to `NULL`.
3. **Resumption Lock:** Records in `EXHAUSTED` state cannot resume retry cycles without administrative intervention.
4. **Duplicate Prevention:** If a channel has already been confirmed `DELIVERED` for a given notification, duplicate delivery attempts are rejected.
5. **Credential & Token Redaction:** Any sensitive tokens (`Bearer ...`) or passwords captured in `error_message` are automatically sanitized and replaced with `[REDACTED_TOKEN]` and `[REDACTED]`.
6. **Role-Based Scoping:**
   - Ordinary employees are blocked from recording or modifying delivery attempts (`42501`).
   - District Managers can only record delivery attempts for employees within their geographic district.
   - Physical deletion is restricted exclusively to `SUPER_ADMIN`.

#### 6.3 Audit Trail Attribution
- Trigger `trg_audit_notification_delivery_attempts` automatically logs all `INSERT`, `UPDATE`, and `DELETE` actions on `notification_delivery_attempts` into `public.system_activity_logs`.


