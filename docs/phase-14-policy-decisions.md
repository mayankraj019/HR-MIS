# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
## Phase 14: Client Policy Decisions & Unresolved Governance Items

**Date:** November 9, 2026  
**Module:** Phase 14 — HR Compliance Monitoring and Notifications  
**Status:** PENDING STAKEHOLDER SIGN-OFF (Production Deployment Gated)  

---

### 1. Purpose

This document catalogs the operational, governance, and infrastructural policy decisions identified during Phase 14 implementation. While the technical mechanisms and security boundaries are fully implemented and verified, production deployment requires formal stakeholder confirmation on the items detailed below.

---

### 2. Itemized Policy Decisions

#### Decision 1: Exemption Approval Delegation Authority
- **Current Technical Implementation:**
  `SUPER_ADMIN`, `PROGRAMME_MANAGER`, and `STATE_MANAGER` can approve exemptions across all scopes. `DISTRICT_MANAGER` can approve exemptions for employees residing in or assigned to their district. `BLOCK_MANAGER` is restricted to viewing exemptions.
- **Decision Required:**
  Can a `BLOCK_MANAGER` be delegated authority to grant short-duration exemptions (e.g., up to 2 consecutive days of daily DAR or attendance) for field staff directly reporting to them, or must all exemptions require minimum `DISTRICT_MANAGER` approval?
- **Recommendation:**
  Require `DISTRICT_MANAGER` as the minimum approval tier for audit integrity, with `BLOCK_MANAGER` holding endorsement/recommendation rights only.

---

#### Decision 2: Compliance Violation Escalation Thresholds
- **Current Technical Implementation:**
  When a submission becomes `OVERDUE`, an in-app notification of `CRITICAL` severity is immediately dispatched to the non-compliant employee.
- **Decision Required:**
  What is the escalation schedule to supervising managers?
  1. *Immediate escalation:* Notify reporting manager simultaneously upon deadline expiry.
  2. *Tiered escalation:* Notify employee at $T_0$, notify Block Manager at $T_0 + 24\text{ hours}$, and escalate to District Manager at $T_0 + 72\text{ hours}$.
- **Recommendation:**
  Adopt the tiered escalation model (Option 2) to give field employees an opportunity to resolve late submissions before managerial intervention.

---

#### Decision 3: External Multi-Channel Activation & Provider Selection
- **Current Technical Implementation:**
  Email and SMS notifications are strictly **disabled by default** (`ENABLE_EMAIL_NOTIFICATIONS=false`, `ENABLE_SMS_NOTIFICATIONS=false`). The service returns simulated acceptance records.
- **Decision Required:**
  1. *Email Provider Selection:* AWS SES, Resend, SendGrid, or internal BAIF SMTP relay?
  2. *SMS Gateway Selection:* CDAC Government SMS Gateway, Twilio, or localized Indian DLT-registered telecom gateway (mandatory for TRAI compliance in India)?
  3. *User Consent Collection:* Is employee consent implicitly granted via employment contract, or must explicit opt-in preferences be collected during onboarding?
- **Recommendation:**
  Keep external channels disabled until DLT template registration with Indian telecom authorities is secured. Use in-app notifications as the primary and authoritative channel.

---

#### Decision 4: Holiday & Non-Working Day Calendar Integration
- **Current Technical Implementation:**
  Compliance rules evaluate reporting periods based on calendar days. Sundays are naturally non-working for weekly work plans, but daily attendance/DAR rules evaluate all days unless an exemption is recorded.
- **Decision Required:**
  Should the compliance engine automatically suppress `OVERDUE` evaluations on:
  1. Fixed state-specific gazetted public holidays?
  2. Sundays and second/fourth Saturdays?
  3. Project-specific emergency shutdown days?
- **Recommendation:**
  Integrate an organizational holiday master table into the evaluation query logic so that gazetted holidays automatically evaluate to `NOT_APPLICABLE` rather than requiring manual exemptions.

---

#### Decision 5: Compliance Evaluation Scheduling Mechanism
- **Current Technical Implementation:**
  Compliance evaluations can be invoked programmatically via `ComplianceService.evaluatePeriod()` and dynamically computed on dashboard load.
- **Decision Required:**
  In the hosted Supabase environment, what mechanism should execute the recurring evaluation jobs?
  1. `pg_cron` extension scheduled inside PostgreSQL (e.g., hourly cron).
  2. Supabase Scheduled Edge Functions / GitHub Actions cron trigger.
  3. Managerial on-demand refresh.
- **Recommendation:**
  Configure a Supabase Edge Function running on an hourly cron (`0 * * * *`) to evaluate compliance windows, with manual re-evaluation capability retained for authorized managers.

---

### 3. Production Deployment Gate Status

```
+-------------------------------------------------------------------------------+
| PHASE 14 PRODUCTION GATE: GATED (AWAITING CLIENT STAKEHOLDER SIGN-OFF)        |
+-------------------------------------------------------------------------------+
| Code, migrations, tests, and UI are 100% verified locally.                    |
| Production deployment must NOT proceed until Decisions 1-5 receive sign-off. |
+-------------------------------------------------------------------------------+
```

