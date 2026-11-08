# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
## Internal Meetings, External Stakeholder Meetings & Action Tracking Guide

---

### 1. Architectural Overview & Context

The **Meetings and Action Tracking** module implements structured, auditable meeting governance for the BAIF Swayamshree Project 2.0 (SSP 2.0). It addresses two distinct categories of collaborative operational work:

1. **Internal Project & Staff Meetings**:
   - Internal review sessions, field team syncs, block planning meetings, and district review meetings.
   - Attended by SSP 2.0 staff and project coordinators.
   - Formally captures agendas, discussion minutes, decisions, and staff-assigned action items.

2. **External Stakeholder / Convergence Meetings**:
   - Coordination sessions with external institutional partners: government line departments (e.g., District Agriculture Office, National Rural Livelihoods Mission / NRLM, Watershed Department), Gram Panchayats, Farmer Producer Organizations (FPOs), and SHG federations.
   - Captures external participants (name, organization, designation, contact phone/email) **without provisioning internal HR MIS user accounts** or exposing internal system roles.
   - Conforms strictly to rural data protection guidelines (no sensitive PII such as Aadhaar, PAN, bank accounts, or health data).

```
                        ┌───────────────────────────────────────┐
                        │               MEETINGS                │
                        │    (Internal / External Convergence)  │
                        └───────────────────┬───────────────────┘
                                            │
               ┌────────────────────────────┼────────────────────────────┐
               │                            │                            │
               ▼                            ▼                            ▼
┌─────────────────────────────┐ ┌─────────────────────────────┐ ┌─────────────────────────────┐
│    MEETING PARTICIPANTS     │ │    MEETING ACTION ITEMS     │ │       MEETING HISTORY       │
│  - Internal Staff Link      │ │  - Independent Lifecycle    │ │  - Immutable Audit Trail    │
│  - External Stakeholders    │ │  - Assigned Staff & Due Date│ │  - Lifecycle & State Events │
│  - Attendance Status        │ │  - Progress & Overdue Calc  │ │  - Append-Only Protection   │
└─────────────────────────────┘ └─────────────────────────────┘ └─────────────────────────────┘
                                            │
                                            ▼
                                ┌─────────────────────────────┐
                                │  MEETING DAILY ACTIVITIES   │
                                │   (DAR Association Junction)│
                                │   - Multi-Meeting Support   │
                                │   - Multi-Staff Attribution │
                                └─────────────────────────────┘
```

---

### 2. Core Entities & Data Architecture

#### 2.1 Meetings Master Table (`public.meetings`)
Primary record of all scheduled and completed meetings across project and geographic scopes.

| Column | Type | Nullable | Constraints & Description |
| :--- | :--- | :--- | :--- |
| `id` | UUID | NO | Primary Key, `DEFAULT gen_random_uuid()` |
| `meeting_type` | TEXT | NO | `CHECK (meeting_type IN ('INTERNAL', 'EXTERNAL'))` |
| `title` | TEXT | NO | Meeting title / subject |
| `scheduled_at` | TIMESTAMPTZ | NO | Scheduled start date & time |
| `duration_minutes` | INTEGER | YES | `CHECK (duration_minutes > 0)` |
| `meeting_mode` | TEXT | NO | `DEFAULT 'IN_PERSON' CHECK (meeting_mode IN ('IN_PERSON', 'VIRTUAL', 'HYBRID'))` |
| `location` | TEXT | YES | Physical venue or video conferencing URL |
| `purpose` | TEXT | YES | Purpose and objectives |
| `agenda` | TEXT | YES | Key discussion points |
| `discussion_notes` | TEXT | YES | Detailed meeting minutes |
| `outcomes` | TEXT | YES | Documented results / deliverables |
| `decisions` | TEXT | YES | Formal resolutions |
| `status` | TEXT | NO | `DEFAULT 'SCHEDULED' CHECK (status IN ('DRAFT', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'))` |
| `project_id` | UUID | NO | FK `projects(id) ON DELETE RESTRICT` |
| `district_id` | UUID | NO | FK `geographic_districts(id) ON DELETE RESTRICT` |
| `block_id` | UUID | YES | FK `geographic_blocks(id) ON DELETE SET NULL` |
| `community_institution_id` | UUID | YES | Optional FK `community_institutions(id) ON DELETE SET NULL` |
| `created_by_id` | UUID | NO | FK `employees(id) ON DELETE RESTRICT` |
| `created_at` | TIMESTAMPTZ | NO | `DEFAULT CURRENT_TIMESTAMP` |
| `updated_at` | TIMESTAMPTZ | NO | Maintained by trigger `trg_set_updated_at_meetings` |
| `closed_at` | TIMESTAMPTZ | YES | Stamped automatically on closure |
| `closed_by_id` | UUID | YES | FK `employees(id)` - manager who closed meeting |
| `closure_notes` | TEXT | YES | Mandatory formal minutes upon closure |
| `reopened_at` | TIMESTAMPTZ | YES | Stamped on authorized reopening |
| `reopened_by_id` | UUID | YES | FK `employees(id)` - manager who reopened meeting |
| `reopening_notes` | TEXT | YES | Mandatory rationale for reopening |
| `client_mutation_id` | UUID | YES | Idempotency key with partial unique index |

#### 2.2 Meeting Participants (`public.meeting_participants`)
Tracks both internal BAIF staff and external institutional stakeholders.

| Column | Type | Nullable | Constraints & Description |
| :--- | :--- | :--- | :--- |
| `id` | UUID | NO | Primary Key |
| `meeting_id` | UUID | NO | FK `meetings(id) ON DELETE CASCADE` |
| `participant_type` | TEXT | NO | `CHECK (participant_type IN ('INTERNAL', 'EXTERNAL'))` |
| `employee_id` | UUID | YES | FK `employees(id)` (mandatory if `participant_type = 'INTERNAL'`) |
| `external_name` | TEXT | YES | Contact full name (mandatory if `participant_type = 'EXTERNAL'`) |
| `external_organization`| TEXT | YES | Partner department / organization name |
| `external_designation` | TEXT | YES | Official designation / title |
| `external_contact_phone`| TEXT | YES | Official telephone number |
| `external_email` | TEXT | YES | Official email address |
| `attendance_status` | TEXT | NO | `DEFAULT 'ATTENDED' CHECK (attendance_status IN ('INVITED', 'ATTENDED', 'ABSENT', 'EXCUSED'))` |
| `created_at` | TIMESTAMPTZ | NO | `DEFAULT CURRENT_TIMESTAMP` |

**Deduplication Rules:**
1. Internal employees cannot be added twice to the same meeting (`UNIQUE (meeting_id, employee_id)`).
2. External stakeholders cannot be added twice with the same case-insensitive name and organization (`UNIQUE (meeting_id, lower(trim(external_name)), lower(trim(external_organization)))`).

#### 2.3 Meeting Action Items (`public.meeting_action_items`)
Tracks independent tasks, deliverables, and commitments arising from meetings.

| Column | Type | Nullable | Constraints & Description |
| :--- | :--- | :--- | :--- |
| `id` | UUID | NO | Primary Key |
| `meeting_id` | UUID | NO | FK `meetings(id) ON DELETE CASCADE` |
| `action_description` | TEXT | NO | Clear, measurable deliverable description |
| `assigned_employee_id` | UUID | NO | FK `employees(id)` (must be active staff) |
| `assigned_by_id` | UUID | NO | FK `employees(id)` |
| `due_date` | DATE | NO | Action commitment target completion date |
| `priority` | TEXT | NO | `DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT'))` |
| `status` | TEXT | NO | `DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED'))` |
| `progress_notes` | TEXT | YES | Updates logged by assigned staff or managers |
| `created_at` | TIMESTAMPTZ | NO | `DEFAULT CURRENT_TIMESTAMP` |
| `updated_at` | TIMESTAMPTZ | NO | Automatic update timestamp |
| `completed_at` | TIMESTAMPTZ | YES | Timestamp when status changed to `COMPLETED` |
| `completed_by_id` | UUID | YES | FK `employees(id)` who verified completion |
| `completion_notes` | TEXT | YES | Deliverable verification details |
| `client_mutation_id` | UUID | YES | Partial unique index for offline sync |

#### 2.4 Meeting History Audit Trail (`public.meeting_history`)
Append-only log recording all lifecycle and data mutations.

- **Event Types**: `CREATED`, `UPDATED`, `STATUS_CHANGED`, `PARTICIPANT_ADDED`, `PARTICIPANT_REMOVED`, `ACTION_CREATED`, `ACTION_REASSIGNED`, `ACTION_STATUS_CHANGED`, `CLOSED`, `REOPENED`, `CANCELLED`.
- **Tamper-Resistance**: Direct `UPDATE`, `DELETE`, and `TRUNCATE` operations are strictly revoked and blocked for ordinary users.

#### 2.5 Daily Activities Junction (`public.meeting_daily_activities`)
Connects meetings to Daily Activity (DAR) entries without duplicate rows:
- Multiple meetings can be linked to a single DAR entry.
- Multiple employees who attend the same meeting can link it in their respective DAR logs without cartesian duplication or artificial hour inflation.
- Constraint: `UNIQUE (meeting_id, daily_activity_id)`.

---

### 3. Business Rules & Integrity Guards

#### 3.1 Separation of Duties on Action Items
- **Assigned Employees**: Can update their assigned action item's `status`, `progress_notes`, and `completion_notes`.
- **Reassignment & Due Date Revisions**: Ordinary employees are **blocked** by database trigger `trg_meeting_action_item_guard` from reassigning items to peers or changing due dates. Managerial scope is strictly required.

#### 3.2 Action Item Independence
1. Creating action items does not close or alter the meeting status.
2. Completing all action items does not automatically close the parent meeting.
3. A meeting with zero action items remains in its active status until formally closed.
4. Action items continue their lifecycle even after the meeting is marked `COMPLETED`.

#### 3.3 Explicit Meeting Closure & Immutability
- Meeting closure is an explicit operation requiring `closed_at`, `closed_by_id`, and substantive `closure_notes` (minimum 3 characters).
- Closed or cancelled meetings become **immutable**. Direct modifications to meeting title, agenda, or date are blocked by trigger `trg_meeting_lifecycle`.
- Reopening requires authorized manager role (`SUPER_ADMIN`, `STATE_MANAGER`, `PROGRAMME_MANAGER`, `DISTRICT_MANAGER`) and mandatory `reopening_notes`.

---

### 4. Row Level Security (RLS) Policy Matrix

| Table | Operation | Super Admin / State Manager | Programme Manager | District Manager | Block Manager | Field Employee |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `meetings` | SELECT | All records | In-project records | In-district or in-project records | In-block or in-district records | Creator, participant, action assignee, or in-scope geo/project |
| `meetings` | INSERT | Any scope | In assigned projects | In assigned districts/projects | In assigned blocks/districts | In assigned project and assigned block/district |
| `meetings` | UPDATE | All records | In assigned projects | In assigned districts/projects | In assigned blocks/districts | Own created meetings only |
| `meetings` | DELETE | Allowed | In assigned projects | Denied | Denied | Denied |
| `meeting_participants` | ALL | Full access | In-project meetings | In-district meetings | In-block meetings | Meeting creator only |
| `meeting_action_items` | SELECT | All records | In-project meetings | In-district meetings | In-block meetings | Assignee, assigner, or meeting viewer |
| `meeting_action_items` | UPDATE | Full access | Full in-project | Full in-district | Full in-block | Assigned employee (progress/status only) |
| `meeting_history` | SELECT | All records | In-project meetings | In-district meetings | In-block meetings | If parent meeting is visible |
| `meeting_history` | UPDATE/DELETE | Blocked | Blocked | Blocked | Blocked | Blocked (Revoked) |
| `meeting_daily_activities`| ALL | Full access | In-scope | In-scope | In-scope | Own DAR entries or meeting creator |

