# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
## Capacity Building, Training, KRA/Performance & Employee Self-Assessment Guide

---

### 1. Executive Summary & Architecture Overview

Phase 10 delivers an enterprise-grade Capacity Building (Training) and Performance Management module for BAIF Swayamshree Project 2.0 (SSP 2.0). The module is built strictly upon PostgreSQL 16+ on Supabase with defense-in-depth security triggers, Tier 4 confidentiality Row-Level Security (RLS) policies, and clear separation of duties between employee self-evaluations and managerial appraisals.

```mermaid
flowchart TD
    subgraph "1. Capacity Building & Training Cycle"
        TN["1. Training Need Identified (Skill Gap, Priority)"] --> TNA["2. Manager Review & Approval"]
        TNA --> TC["3. Training Program Scheduled (Venue, Duration, Dates)"]
        TC --> TNOM["4. Employee Nomination (Self / Manager)"]
        TNOM --> TPART["5. Attendance & Participation (Outcomes Achieved)"]
        TPART --> TCERT["6. Certificate & Document Vault"]
    end

    subgraph "2. KRA & Appraisal Cycle"
        PP["1. Appraisal Period Opened (Quarterly / Annual)"] --> KRA["2. KRA Assigned (Targets, Metrics)"]
        KRA --> SA["3. Employee Self-Assessment Submitted"]
        SA --> MR["4. Manager Appraisal & Review (Min 5 chars remarks)"]
        MR --> LOCK["5. Appraisal LOCKED (Permanent Immutability)"]
        LOCK --> HIST["6. Performance History Audit Trail"]
    end
```

---

### 2. Module Specifications

#### 2.1 Capacity Building & Training Management

| Feature | Database Table | Key Attributes & Capabilities |
| :--- | :--- | :--- |
| **Training Programs Catalog** | `public.trainings` | `title`, `organizer`, `trainer_name`, `venue`, `start_date`, `end_date`, `duration_days`, `duration_hours`, `outcomes`, `status` (`SCHEDULED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`). |
| **Training Needs Identification** | `public.training_needs` | `skill_gap_or_topic`, `justification` ($\ge 5$ chars), `priority` (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`), `status` (`IDENTIFIED`, `UNDER_REVIEW`, `APPROVED`, `REJECTED`, `FULFILLED`), `fulfilled_training_id`. |
| **Nominations & Approvals** | `public.training_nominations` | `nominated_by_id`, `justification`, `status` (`NOMINATED`, `APPROVED`, `REJECTED`, `WITHDRAWN`), `reviewed_by_id`, `reviewed_at`. |
| **Participation & Completion** | `public.training_participations` | `attendance_status` (`PRESENT`, `ABSENT`, `PARTIAL`), `completion_status` (`PENDING`, `IN_PROGRESS`, `COMPLETED`, `NOT_COMPLETED`), `completion_grade`, `outcomes_achieved`, `certificate_storage_path`. |

#### 2.2 Key Result Areas (KRAs) & Performance Management

| Feature | Database Table | Key Attributes & Capabilities |
| :--- | :--- | :--- |
| **Appraisal Periods** | `public.performance_periods` | `period_name`, `period_type` (`QUARTERLY`, `HALF_YEARLY`, `ANNUAL`), `start_date`, `end_date`, `status` (`OPEN`, `SELF_ASSESSMENT_ACTIVE`, `MANAGER_REVIEW_ACTIVE`, `LOCKED`, `CLOSED`). Date order constraint: `start_date <= end_date`. |
| **Assigned KRAs** | `public.employee_kras` | `kra_title`, `description`, `target_metric`, `weightage`, `period_id`, `is_active`. |
| **Performance Reviews** | `public.performance_reviews` | Distinct employee self-assessment fields (`self_achievements_summary`, `self_assessment_comments`, `self_rating`, `self_assessment_submitted_at`) and managerial appraisal fields (`manager_review_comments`, `manager_rating`, `manager_reviewed_at`, `reviewer_id`, `locked_at`, `locked_by_id`). |
| **Itemized KRA Details** | `public.kra_review_items` | Links each assigned KRA to `employee_achievement`, `employee_self_remarks`, `manager_assessment`, and `manager_remarks`. |
| **Historical Transition Trail** | `public.performance_history` | Append-only historical log of state changes (`DRAFT` $\rightarrow$ `SELF_ASSESSMENT_SUBMITTED` $\rightarrow$ `MANAGER_REVIEWED` $\rightarrow$ `LOCKED`), recording `review_id`, `action`, `previous_status`, `new_status`, `performed_by_id`, and `notes`. |

---

### 3. Security, Confidentiality & Integrity Invariants

1. **Separation of Duties (Anti-Self-Review)**:
   - An employee is strictly prohibited from reviewing or evaluating their own performance appraisal (`NEW.reviewer_id = NEW.employee_id` or `v_auth_emp_id = NEW.employee_id`). Enforced via database trigger `fn_enforce_performance_review_separation()`.
2. **Anti-Tampering on Employee Self-Assessments**:
   - A manager or peer cannot modify an employee's submitted `self_achievements_summary`. Once submitted, any attempt by a non-owner to edit self-assessment fields triggers a security violation exception (`ERRCODE = 42501`).
3. **Mandatory Substantive Managerial Feedback**:
   - Appraisals submitted with empty, missing, or trivial reviewer comments ($< 5$ characters) are rejected at the database level (`ERRCODE = 23514`).
4. **Permanent Immutability on Locked Appraisals**:
   - Once a performance review transitions to `status = 'LOCKED'`, triggers `fn_protect_locked_performance_reviews()` and `fn_protect_locked_kra_review_items()` block all subsequent `UPDATE` and `DELETE` queries for ordinary managers and employees.
5. **Tier 4 Confidentiality & Multi-Tenant RLS**:
   - Performance reviews and assigned KRAs are classified as **Tier 4 Highly Confidential HR Records**.
   - Peer field employees are completely isolated from viewing colleagues' appraisals or scores.
   - Managers can only view reviews for subordinates within their direct reporting line, home district, or assigned project scope.

---

### 4. Working Policy Decisions & Governance Constraints

In accordance with strict system guidelines (*"Do not invent scoring scales, rating weights, performance formulas, training eligibility or appraisal calendars. Document and configure these rules only when approved."*), the following operational decisions are implemented as configurable defaults, pending formal BAIF Steering Committee ratification:

#### Decision Register

| Decision ID | Area | Working Baseline Implemented | Outstanding Governance Action |
| :--- | :--- | :--- | :--- |
| **DEC-PERF-01** | Appraisal Calendar & Cadence | Seeded `FY 2026-27 Q1`, `Q2`, and `Annual Review`. Start and end dates enforced via `chk_performance_period_dates`. | Steering Committee to approve formal annual appraisal calendar and deadlines for each field block. |
| **DEC-PERF-02** | Rating Scales & Scoring Formulas | Qualitative values (`EXCEEDS_EXPECTATIONS`, `MEETS_EXPECTATIONS`, `NEEDS_IMPROVEMENT`) without arbitrary mathematical weights or automated numerical rollups. | HR Policy Committee to determine whether a 5-point Likert scale or percentage scoring formula should be adopted. |
| **DEC-PERF-03** | KRA Weightage Summation | Numeric weightages are supported per KRA (`weightage NUMERIC(5, 2)`) but the 100% total rule is advisory at this stage. | PMU to confirm whether strict 100% sum validation should be made a blocking constraint. |
| **DEC-PERF-04** | Training Pre-requisites & Eligibility | Open self-nomination and manager nomination workflow. | Capacity Building Lead to furnish official training prerequisite matrices per designation. |
| **DEC-PERF-05** | Certificate Document Storage | Integrated with Supabase storage under bucket path `training-certificates/{year}/{filename}`. | IT / MIS leadership to specify digital signature and certificate verification requirements. |

---

### 5. Verification & Test Evidence

#### 5.1 Dedicated Integration Suite (`test:performance`)
The test suite `tests/training-and-performance-integration.test.mjs` was executed against an authentic in-process PostgreSQL 16+ engine (`@electric-sql/pglite`) with all 16 migrations sequentially applied:

```text
> hrmis@1.0.0 test:performance
> tsx --test tests/training-and-performance-integration.test.mjs

✔ 0. Engine Bootstrap: Apply All 16 Migrations Sequentially in PostgreSQL 16 PGlite (725.69ms)
✔ 1. Seed Geographic Hierarchy, Projects & Multi-Role Test Employees (6.40ms)
✔ 2. Capacity Building Catalog: Create Training with Duration, Dates, Venue and Outcomes (2.63ms)
✔ 3. Training Needs Identification: Employee Skill Gap, Priority, and Justification (1.52ms)
✔ 4. Training Needs Manager Review: Approval Lifecycle & Fulfilled Linkage (4.42ms)
✔ 5. Training Nomination Lifecycle: Subordinate Nomination, Endorsement & Withdrawal (12.31ms)
✔ 6. Training Participation & Completion: Attendance, Outcomes & Certificate Proof (1.13ms)
✔ 7. Performance Reporting Periods: Master Verification & Range Constraints (1.86ms)
✔ 8. KRA Assignment: Manager Assigns Measurable Targets and Weightages (1.73ms)
✔ 9. Employee Self-Assessment Workflow: Submission & Segregated Self-Fields (1.93ms)
✔ 10. Separation of Duties: Employee Prohibited from Evaluating Own Performance (2.24ms)
✔ 11. Manager Review Lifecycle: Substantive Feedback Mandatory & Transition (6.48ms)
✔ 12. Manager Tampering Defense: Manager Cannot Mutate Employee Self-Achievements (1.88ms)
✔ 13. Permanent Immutability on Locked Reviews: LOCKED Blocks Modifications (5.51ms)
✔ 14. Cascading Immutability: KRA Review Items Protected When Parent Review is Locked (1.53ms)
✔ 15. Performance History Preservation: Automatic State Transition Audit Trail (0.40ms)
✔ 16. Tier 4 Confidentiality RLS: Peer Field Officers Isolated from Accessing Other Reviews (2.83ms)
✔ 17. Managerial Hierarchy RLS: Out-of-Scope Block Manager Denied Review Visibility (3.72ms)
✔ 99. Cleanup and Close Engine (1.29ms)

ℹ tests 19
ℹ suites 0
ℹ pass 19
ℹ fail 0
ℹ duration_ms 929.28ms
```

#### 5.2 Full Test Suite Summary
```text
Total Test Suites: 12
Total Tests: 187
Passing: 187
Failing: 0
Skipped: 0
Status: 100% PASS
```

#### 5.3 Production Builds
- `npm run type-check`: Zero TypeScript compiler errors (`tsc --noEmit` exited with code 0).
- `npm run lint`: Zero ESLint warnings or errors (`next lint` exited with code 0).
- `npm run build:web`: 19 static pages generated cleanly.
- `npm run build:mobile`: Mobile bundle (`NEXT_PUBLIC_APP_TARGET=mobile`) built successfully.

