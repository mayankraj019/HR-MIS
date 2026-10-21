# Enterprise HR MIS: Stakeholder Open Questions & Policy Decisions

**Document Version:** 1.0.0  
**Project:** Human Resources Management Information System (HR MIS) — Swayamshree Project (SSP 2.0)  
**Organization:** BAIF Livelihoods (Gujarat) / BAIF Development Research Foundation  
**Audience:** Dr. Raviraj Jadhav (VP / Regional Director), Armi Patel (Senior Project Officer), Aadarsh Bhalgamiya (M&E Manager), Ravikant Kumar (Senior Programme Manager), Shweta V D (Associate Programme Manager), Jayanti Mori (Joint Regional Director)  
**Status:** Open for Stakeholder Review & Policy Ratification  
**Date:** October 2026  

---

## 1. Executive Notice: Missing Organization Policies

During the comprehensive Phase 1 architectural analysis, the technical specifications and feature scope matrix (Annexure–I) were fully analyzed. However, **specific organizational policy thresholds, numerical quotas, approval hierarchies, and operational rules** were not provided in the workspace.

> [!IMPORTANT]
> To preserve architectural integrity and avoid silently fabricating company rules, the software architecture has been built with **configurable parameterization**. The following items must be reviewed and officially ratified by BAIF stakeholders before business logic coding commences in Phase 2.

---

## 2. Categorized Policy Question Inventory

### 2.1. Organization Hierarchy & Employee Master (Module 1)
1. **Employee ID Numbering Standard**: What is the required schema for official Employee Codes? (e.g. sequential integer `1042`, prefixed alphanumeric `BAIF-GUJ-1042`, or manual alphanumeric entry)?
2. **Reporting Hierarchy Model**: Does BAIF operate on a strict single-manager hierarchy (one reporting manager per employee) or a dual-matrix hierarchy (administrative line manager + functional project manager for Swayamshree Project)?
3. **Probation & Confirmation**: Is there a formal probation period (e.g. 3 or 6 months), and does confirmation occur automatically via date or require a manager sign-off workflow?

### 2.2. Attendance, Working Hours & Geofencing (Module 2)
1. **Shift Timings & Grace Periods**:
   - What are the official office hours (e.g. 9:30 AM to 6:00 PM)?
   - What is the permitted grace period for late check-in before an employee is marked "Late" or "Half Day" (e.g. 15 minutes, 30 minutes)?
2. **Geofencing & Accuracy Enforcement**:
   - Should office check-ins be restricted by a strict GPS geofence radius around BAIF branch offices (e.g. 100 meters), or is GPS captured purely as advisory audit evidence?
   - What is the maximum acceptable GPS accuracy radius (e.g. within 100m) before the app prompts the user to move outdoors for better satellite reception?
3. **Check-Out Enforcement**: What happens if an employee checks in but forgets to check out at the end of the day? Does the system auto-close the session at midnight, mark it "Incomplete", or require manager regularisation?

### 2.3. Field Operations, DAR & Offline Policies (Module 3 & 8)
1. **Daily Activity Reporting (DAR) Deadline**: What is the daily cut-off time for DAR submissions (e.g. 8:00 PM on the same day)? Does missing the cut-off mark the employee non-compliant in Module 14?
2. **Offline Data Expiration Window**: How long can field staff remain offline before the app forces a synchronization check (e.g. 48 hours, 7 days)?
3. **Tour Plan Advance Notice**: How many days in advance must a Tour Plan be submitted for manager approval prior to the travel start date?
4. **Tour Expense Ceilings**: Are there predefined daily travel allowances (TA/DA) per designation, or are expenses entered as actual claimed amounts requiring receipt photos?

### 2.4. Leave Management & Entitlements (Module 4)
1. **Leave Types & Quotas**: What are the official annual entitlements for:
   - Casual Leave (CL) — e.g. 12 days?
   - Sick Leave (SL) — e.g. 10 days?
   - Earned / Privilege Leave (EL/PL) — e.g. 15 days?
   - Maternity / Paternity Leave?
2. **Leave Accounting Rules**:
   - Do intervening weekends or public holidays count as leave days, or are they excluded?
   - Can an employee apply for half-day leave (First Half / Second Half)?
   - Can unavailed leave be carried forward to the next calendar year, and is there an accumulation cap?
3. **Negative Balance Policy**: Can leave be approved in advance if an employee has a zero balance, or is the application strictly blocked?

### 2.5. KRA, Performance & Work Planning (Modules 6, 7 & 10)
1. **KRA Review Cycle**: Are KRAs evaluated quarterly, semi-annually, or annually?
2. **Scoring Scale**: What rating scale is utilized for manager reviews (e.g. 1 to 5 numeric scale, or qualitative ratings like *Exceeds Expectations*, *Meets Expectations*, *Needs Improvement*)?
3. **Self-Assessment Weightage**: Does the employee self-assessment score contribute mathematically to the final performance rating, or is it purely informational for the manager?

### 2.6. Document Management & Data Retention (Module 11)
1. **Mandatory KYC Documents**: Which documents are mandatory for employee onboarding (Aadhaar, PAN, Bank Passbook, Educational Certificates)?
2. **Document Retention Period**: What is the retention policy for exit records and operational logs (e.g. 7 years for financial audit compliance)?

### 2.7. Third-Party Infrastructure Accounts & Procurement
1. **Apple Developer Account ($99/year)**: Has BAIF registered an Apple Developer Organization account for App Store distribution?
2. **Google Play Console ($25 one-time)**: Has a Google Play Developer account been created under BAIF IT credentials?
3. **Supabase & Vercel Subscriptions**: Will BAIF IT provide credit card billing details for the Supabase Pro ($25/mo) and Vercel Pro ($20/mo) infrastructure subscriptions?
4. **Custom Domain**: What will be the official production domain (e.g. `hrmis.baif.org.in` or `swayamshree-hrmis.org`)?
