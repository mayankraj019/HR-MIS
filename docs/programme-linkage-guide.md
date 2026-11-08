# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
## Programme Linkage, Community Institutions & Beneficiary Management Guide

---

### 1. Architectural Overview & Context

The **Programme Linkage** module connects the core operational entities of the BAIF Swayamshree Project 2.0 (SSP 2.0) across three distinct dimensions:
1. **Organizational Dimension**: Employee-to-project mappings and geographic coverage (district/block).
2. **Community Dimension**: Community-based institutions (Self Help Groups, Farmer Producer Organizations, Village Organizations, Farmer Clubs, Cluster Federations) and individual rural beneficiaries.
3. **Operational Dimension**: Activity-to-beneficiary linkages connecting Field Visits, Daily Activities (DAR), and Training Sessions to the rural participants they serve.

```
                    ┌───────────────────────────────┐
                    │            PROJECTS           │
                    │   (SSP 2.0, Watershed, etc.)  │
                    └───────────────┬───────────────┘
                                    │
           ┌────────────────────────┼────────────────────────┐
           │                        │                        │
           ▼                        ▼                        ▼
┌─────────────────────┐  ┌─────────────────────┐  ┌─────────────────────┐
│  EMPLOYEE PROJECT   │  │COMMUNITY INSTITUTION│  │    BENEFICIARIES    │
│      MAPPINGS       │  │ (SHG, FPO, VO, etc.)│  │   (Non-sensitive)   │
└──────────┬──────────┘  └──────────┬──────────┘  └──────────┬──────────┘
           │                        │                        │
           │                        └──────────┬─────────────┘
           │                                   │
           ▼                                   ▼
┌─────────────────────┐             ┌─────────────────────┐
│ EMPLOYEE GEOGRAPHY  │             │ACTIVITY BENEFICIARY │
│      MAPPINGS       │             │      LINKAGES       │
│  (District / Block) │             │ (Polymorphic Parent)│
└─────────────────────┘             └──────────┬──────────┘
                                               │
                   ┌───────────────────────────┼───────────────────────────┐
                   ▼                           ▼                           ▼
          ┌─────────────────┐         ┌─────────────────┐         ┌─────────────────┐
          │  FIELD VISITS   │         │DAILY ACTIVITIES │         │    TRAININGS    │
          │ (direct link +  │         │ (DAR link +     │         │ (community link │
          │  junction link) │         │  junction link) │         │  + participant) │
          └─────────────────┘         └─────────────────┘         └─────────────────┘
```

---

### 2. Core Entities & Approved Data Model

#### 2.1 Beneficiaries Master (`public.beneficiaries`)
Stores operational records of rural beneficiaries participating in BAIF livelihoods initiatives.

| Column | Type | Nullable | Constraints & Description |
| :--- | :--- | :--- | :--- |
| `id` | UUID | NO | Primary Key, `DEFAULT gen_random_uuid()` |
| `beneficiary_code` | TEXT | NO | Unique code (e.g., `BEN-GJ-DAH-001`) |
| `full_name` | TEXT | NO | Full name of the beneficiary |
| `project_id` | UUID | NO | FK `projects(id) ON DELETE RESTRICT` |
| `district_id` | UUID | NO | FK `geographic_districts(id) ON DELETE RESTRICT` |
| `block_id` | UUID | NO | FK `geographic_blocks(id) ON DELETE RESTRICT` |
| `village_id` | UUID | YES | FK `geographic_villages(id) ON DELETE SET NULL` |
| `community_institution_id`| UUID | YES | FK `community_institutions(id) ON DELETE SET NULL` |
| `contact_phone` | TEXT | YES | Operational telephone contact |
| `gender` | TEXT | YES | `CHECK (gender IN ('FEMALE', 'MALE', 'OTHER'))` |
| `category` | TEXT | NO | `CHECK (category IN ('LIVELIHOODS', 'AGRICULTURE', 'LIVESTOCK', 'WATERSHED', 'WOMEN_EMPOWERMENT', 'SKILL_DEVELOPMENT'))` |
| `is_active` | BOOLEAN | NO | `DEFAULT TRUE` |
| `created_by_id` | UUID | YES | FK `employees(id) ON DELETE SET NULL` |
| `created_at` | TIMESTAMPTZ | NO | Audit timestamp |
| `updated_at` | TIMESTAMPTZ | NO | Updated via trigger `fn_set_updated_at()` |

#### 2.2 Activity-to-Beneficiary Linkage (`public.activity_beneficiary_linkages`)
Polymorphic junction connecting activities with multiple participants.

| Column | Type | Nullable | Constraints & Description |
| :--- | :--- | :--- | :--- |
| `id` | UUID | NO | Primary Key, `DEFAULT gen_random_uuid()` |
| `activity_type` | TEXT | NO | `CHECK (activity_type IN ('FIELD_VISIT', 'DAILY_ACTIVITY', 'TRAINING'))` |
| `field_visit_id` | UUID | YES | FK `field_visits(id) ON DELETE CASCADE` |
| `daily_activity_id`| UUID | YES | FK `daily_activities(id) ON DELETE CASCADE` |
| `training_id` | UUID | YES | FK `trainings(id) ON DELETE CASCADE` |
| `beneficiary_id` | UUID | NO | FK `beneficiaries(id) ON DELETE CASCADE` |
| `engagement_type` | TEXT | NO | `CHECK (engagement_type IN ('DIRECT_INTERACTION', 'TRAINING_PARTICIPATION', 'FARM_INPUT_DISTRIBUTION', 'SHG_MEETING', 'ADVISORY_SUPPORT'))` |
| `notes` | TEXT | YES | Operational observations or outcomes |
| `recorded_by_id` | UUID | NO | FK `employees(id) ON DELETE RESTRICT` |
| `created_at` | TIMESTAMPTZ | NO | Timestamp |

**Polymorphic Integrity Constraint (`chk_activity_parent_link`)**:
```sql
CONSTRAINT chk_activity_parent_link CHECK (
    (activity_type = 'FIELD_VISIT' AND field_visit_id IS NOT NULL) OR
    (activity_type = 'DAILY_ACTIVITY' AND daily_activity_id IS NOT NULL) OR
    (activity_type = 'TRAINING' AND training_id IS NOT NULL)
)
```

**Deduplication Partial Indexes**:
```sql
CREATE UNIQUE INDEX uq_link_field_visit_beneficiary 
    ON public.activity_beneficiary_linkages (field_visit_id, beneficiary_id) 
    WHERE field_visit_id IS NOT NULL;

CREATE UNIQUE INDEX uq_link_daily_activity_beneficiary 
    ON public.activity_beneficiary_linkages (daily_activity_id, beneficiary_id) 
    WHERE daily_activity_id IS NOT NULL;

CREATE UNIQUE INDEX uq_link_training_beneficiary 
    ON public.activity_beneficiary_linkages (training_id, beneficiary_id) 
    WHERE training_id IS NOT NULL;
```

#### 2.3 Community Institutions (`public.community_institutions`)
Tracks grassroots institutions formed or nurtured under BAIF programmes.
- Types supported: `SHG` (Self-Help Group), `FPO` (Farmer Producer Organization), `VO` (Village Organization), `FARMER_CLUB`, `CLUSTER`.
- Uniqueness enforced: `UNIQUE (registration_code)`.

---

### 3. Data Protection & Rural Privacy Guidelines

> [!IMPORTANT]
> **Strict Rural Data Protection Policy**
> Under BAIF SSP 2.0 operational standards, no sensitive personal attributes are collected or stored in `public.beneficiaries`.
> The table strictly **omits**:
> - Aadhaar numbers and Identity card numbers
> - Permanent Account Numbers (PAN)
> - Bank account, IFSC, or payment details
> - Religious affiliation or Caste classifications
> - Personal medical or health records

Only non-sensitive, program-essential attributes are stored:
- `beneficiary_code` (unique administrative identifier)
- `full_name` (display name for field workers)
- Geographic location (`project_id`, `district_id`, `block_id`, `village_id`)
- Institutional membership (`community_institution_id`)
- Operational contact number (`contact_phone`)
- Livelihood stream category (`category`)

---

### 4. Row-Level Security (RLS) & Geographic Scope Matrix

| Role | Community Institutions | Beneficiaries | Activity Linkages | Project/Geo Mappings |
| :--- | :--- | :--- | :--- | :--- |
| **SUPER_ADMIN** | Full Access (SELECT, INSERT, UPDATE, DELETE) | Full Access (SELECT, INSERT, UPDATE, DELETE) | Full Access (SELECT, INSERT, UPDATE, DELETE) | Full Access |
| **STATE_MANAGER** | State-wide Access | State-wide Access (including DELETE) | State-wide Access | Full Access |
| **PROGRAMME_MANAGER** | Scoped to assigned `project_id` | Scoped to assigned `project_id` (including DELETE) | Scoped to assigned `project_id` | Manage project mappings for assigned project |
| **DISTRICT_MANAGER** | Scoped to assigned `district_id` | Scoped to assigned `district_id` (SELECT, INSERT, UPDATE) | Scoped to assigned `district_id` | Manage geography mappings for assigned district |
| **BLOCK_MANAGER** | Scoped to assigned `block_id` | Scoped to assigned `block_id` (SELECT, INSERT, UPDATE) | Scoped to assigned `block_id` | Read-only |
| **EMPLOYEE** | Scoped to assigned project & geography | Scoped to assigned project & geography (INSERT, UPDATE) | Scoped to recorded entries & block | Read-only |

#### Security Defense Guarantees:
1. **Multi-Project Access**: Handled via `public.get_auth_user_project_ids()`, resolving all active project mappings for the employee.
2. **Multi-Geographic Access**: Handled via `public.get_auth_user_district_ids()` and `public.get_auth_user_block_ids()`, resolving all assigned districts and blocks.
3. **Deletion Protection**: Ordinary `EMPLOYEE` accounts are explicitly denied `DELETE` access to beneficiaries; only `SUPER_ADMIN`, `STATE_MANAGER`, and `PROGRAMME_MANAGER` can delete beneficiary records.

---

### 5. Multi-Project & Multi-Geography Mechanics

In rural development projects, field specialists frequently work across multiple grants or administrative blocks. The database model supports:
- **Employee-to-Project**: Supported via `public.employee_project_mappings` with `UNIQUE (employee_id, project_id)`. An employee can have associations with multiple active projects (e.g. SSP 2.0 and Tribal Watershed) while preventing duplicate active links.
- **Employee-to-Geography**: Supported via `public.employee_geography_mappings` with `UNIQUE (employee_id, district_id, block_id)`. An employee can be assigned to multiple blocks or an entire district.

---

### 6. Accurate Reporting & Aggregation Formulae

To ensure reports avoid cartesian row explosion when joining activities, institutions, and staff, aggregations are executed with strict set-level scoping:

$$\text{Total Staff} = \text{COUNT}(\text{DISTINCT employee\_project\_mappings.employee\_id})$$
$$\text{Covered Districts} = \text{COUNT}(\text{DISTINCT community\_institutions.district\_id} \cup \text{beneficiaries.district\_id})$$
$$\text{Total Institutions} = \sum_{\text{type} \in \{\text{SHG, FPO, VO, FC, CLUSTER}\}} \text{COUNT}(\text{type})$$
$$\text{Activity Linkages} = \sum_{\text{b} \in \text{Project Beneficiaries}} \text{COUNT}(\text{activity\_beneficiary\_linkages(b)})$$

---

### 7. Data Ownership & Unresolved Programme Requirements

#### 7.1 Data Ownership Matrix
- **Projects & Donor Mandates**: Owned by BAIF State / Central Project Office. Modifiable only by Super Admin and State Managers.
- **Geographic Hierarchies (Districts, Blocks, Census Villages)**: Master data managed by MIS Manager and Super Admin based on standard Government of India census/LGD codes.
- **Community Institutions (SHGs, FPOs)**: Jointly owned by the facilitating Project Team and District/Block Managers. Registration codes follow standardized district naming (e.g., `SHG-GJ-DAH-JHA-001`).
- **Beneficiary Records**: Registered by Field Officers and Block Managers. Maintained under BAIF Rural Livelihoods data governance.
- **Activity Linkages**: Recorded by the primary field worker executing the visit, training, or demonstration; auditable through `system_activity_logs`.

#### 7.2 Open Policy Decisions & Stakeholder Clarifications Required
1. **LGD (Local Government Directory) Sync**: Stakeholder confirmation is pending on whether village census codes should auto-sync with the national LGD API or remain managed via manual CSV imports.
2. **FPO Sub-Shareholders**: Clarification is pending whether individual farmers belonging to an FPO should have a secondary junction table linking them to the FPO entity beyond the primary `community_institution_id`.
3. **Cross-Programme Beneficiary Deduplication**: When a beneficiary receives interventions from both SSP 2.0 and Watershed programs, should the record be merged into a single state-wide beneficiary ID or maintained per project? Current implementation supports linking the beneficiary to multiple activities across programs.
4. **Direct Interventions vs. SHG Interventions**: Policy confirmation is required regarding whether farm input distribution records mandate SHG resolution or allow independent direct individual distribution.

