# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
## Phase 2: Organisation & Data Scoping Architecture

**Document Reference**: `docs/organisation-and-data-scope.md`  
**Version**: 2.0.0-PROPOSED  
**Author**: Senior HR MIS Business Analyst & Enterprise Application Architect  
**Organization**: BAIF Livelihoods (Gujarat) / BAIF Development Research Foundation  
**Status**: Ready for Stakeholder Review  
**Date**: October 2026  

---

### Executive Summary

In enterprise human resource management for multi-tiered rural development projects, **having a management role must never grant unrestricted, organization-wide access to data**. A District Manager must not see another district’s field logs; a Programme Manager for Swayamshree Project 2.0 must not access another project’s budget advances.

This document establishes the independent **Project & Geographic Scope Model** for the BAIF SSP 2.0 HR MIS. It defines how data boundaries are modeled in the database, how employee assignments are managed, how records inherit scope attributes, and how PostgreSQL Row Level Security (RLS) policies enforce scoping boundaries mathematically.

---

### 1. Organizational & Programme Structure

The organizational hierarchy reflects the governance model of BAIF Development Research Foundation:

```mermaid
graph TD
    A["Central Organization: BAIF Development Research Foundation (Pune)"] --> B["Regional Unit: BAIF Livelihoods (Gujarat)"]
    B --> C["State Programmes & Donors"]
    C --> D1["Swayamshree Project 2.0 (SSP 2.0)"]
    C --> D2["Wadi / Tribal Livelihoods Programme"]
    C --> D3["Livestock & Dairy Development (CDP)"]
    D1 --> E1["District Dahod"]
    D1 --> E2["District Panchmahal"]
    D1 --> E3["District Chhota Udepur"]
    E1 --> F1["Block Limkheda"]
    E1 --> F2["Block Jhalod"]
    F1 --> G1["Village Cluster A (5-8 Villages)"]
    F1 --> G2["Village Cluster B (5-8 Villages)"]
```

#### 1.1 Scope Entity Taxonomy
1. **Organization**: `BAIF Livelihoods (Gujarat)`. Apex legal and operational entity.
2. **Programme / Project**: `Swayamshree Project 2.0 (SSP 2.0)`. Dedicated funding charter aimed at women's economic empowerment through livelihoods and community institutions (SHGs/FPOs).
3. **State**: `Gujarat` (Code: `GJ`). State administrative territory.
4. **District**: Core administrative operational unit (e.g. `Dahod`, `Panchmahal`, `Chhota Udepur`). Mapped in `public.geographic_districts`.
5. **Block / Taluka**: Sub-district operational unit (e.g. `Limkheda`, `Jhalod`, `Fatepura`). Mapped in `public.geographic_blocks`.
6. **Village / Gram Panchayat**: Micro field implementation unit where SHGs and community beneficiaries reside. Mapped in `public.geographic_villages`.

---

### 2. Employee Scope Assignment Models

Scope is assigned to employees via explicit database join entities. An employee’s role defines **what actions** they can perform; their scope mappings define **where and on what** they can perform those actions.

#### 2.1 Database Schema Entities

```sql
-- 1. Project Mapping (Many-to-Many with Primary Flag)
CREATE TABLE IF NOT EXISTS employee_project_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
    is_primary BOOLEAN NOT NULL DEFAULT TRUE,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    assigned_by UUID REFERENCES employees(id),
    UNIQUE (employee_id, project_id)
);

-- 2. Geographic Mapping (State / District / Block Scoping)
CREATE TABLE IF NOT EXISTS employee_geography_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    district_id UUID NOT NULL REFERENCES geographic_districts(id) ON DELETE RESTRICT,
    block_id UUID REFERENCES geographic_blocks(id) ON DELETE RESTRICT,
    is_primary BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by UUID REFERENCES employees(id),
    UNIQUE(employee_id, district_id, block_id)
);
```

#### 2.2 Scoping Rules by Role

| System Role | Permitted Project Scope | Permitted Geographic Scope | Enforcement Boundary |
| :--- | :--- | :--- | :--- |
| **`SUPER_ADMIN`** | All active projects | All states, districts, and blocks | Bypass RLS via `is_super_admin()` for global administration |
| **`PROGRAMME_MANAGER`** | Assigned Project(s) (e.g. SSP 2.0) | All districts and blocks mapped to assigned project | `project_id IN (SELECT project_id FROM employee_project_mappings WHERE employee_id = get_auth_employee_id())` |
| **`STATE_MANAGER`** | All projects active within the state | All districts within assigned state (Gujarat) | `district_id IN (SELECT id FROM geographic_districts WHERE state = 'Gujarat')` |
| **`DISTRICT_MANAGER`** | Assigned project(s) in district | Assigned District(s) only (all blocks within district) | `district_id IN (SELECT district_id FROM employee_geography_mappings WHERE employee_id = get_auth_employee_id())` |
| **`BLOCK_MANAGER`** | Assigned project(s) in block | Assigned Block(s) only (all villages within block) | `block_id IN (SELECT block_id FROM employee_geography_mappings WHERE employee_id = get_auth_employee_id())` |
| **`MIS_MANAGER`** | All projects (or assigned programme) | All districts (read-only analytical view) | Read-only RLS policy across all records in assigned project |
| **`EMPLOYEE`** | Assigned project | Assigned home cluster / block | `employee_id = get_auth_employee_id()` (Self only) |

---

### 3. Record Scope Inheritance & Denormalization

To ensure high-performance filtering without executing deep, multi-table joins on every PostgreSQL query, transactional records inherit scope keys at creation:

```mermaid
classDiagram
    class FieldVisit {
        +UUID id
        +UUID employee_id
        +UUID project_id
        +UUID district_id
        +UUID block_id
        +UUID village_id
        +TIMESTAMPTZ server_received_at
    }
    class DailyActivity {
        +UUID id
        +UUID employee_id
        +UUID project_id
        +DATE activity_date
        +TIMESTAMPTZ server_received_at
    }
    class AttendanceRecord {
        +UUID id
        +UUID employee_id
        +DATE attendance_date
        +NUMERIC latitude
        +NUMERIC longitude
        +TIMESTAMPTZ server_received_at
    }
```

#### Scope Inheritance Invariants:
1. **Creation Binding**: When an employee submits a Field Visit (`field_visits`) or DAR (`daily_activities`), the record must capture `project_id`, `district_id`, and `block_id`.
2. **Server-Side Validation**: The backend validates that the submitted `district_id` and `block_id` have a valid parent-child relationship (Block $B$ belongs to District $D$).
3. **Immutability of Scope**: Once submitted and accepted by Supabase, the `district_id`, `block_id`, and `project_id` become immutable. They cannot be altered to transfer records to another district without an explicit audit event.

---

### 4. Overlapping Assignments & Scope Transitions

#### 4.1 Multiple & Overlapping Assignments
- **Dual Project Mapping**: A District Manager may be mapped to both `SSP 2.0` (primary) and a secondary watershed project. When submitting or approving, the manager selects the active project filter context.
- **Multiple District Oversight**: A senior District Manager covering Dahod and neighboring Panchmahal is mapped to both districts in `employee_geography_mappings`. Their dashboard displays records for both districts.

#### 4.2 Handling Scope Changes & Transfers
When an employee is transferred from Block $X$ to Block $Y$ or District $A$ to District $B$:
1. **Historical Records**: All past attendance punches, field visits, and DAR records created in District $A$ **remain permanently tagged with District $A$**. They do not follow the employee to District $B$.
2. **Pending Approvals**: Any pending leave or tour requests submitted by the employee before the transfer must be resolved by the old manager or reassigned to the new manager (see [docs/approval-rules.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/approval-rules.md)).
3. **Auditing**: Updating `employee_geography_mappings` automatically generates an audit record in `system_activity_logs` documenting `old_district_id`, `new_district_id`, and the executing administrator.

---

### 5. Cross-Project & Cross-District Reporting Controls

To maintain data integrity and project compliance:
1. **Cross-Project Isolation**: Programme Managers and donors can view data strictly for their funded project. A Programme Manager for SSP 2.0 cannot export or aggregate data for BAIF’s separate Wadi programmes.
2. **Cross-District Isolation**: A District Manager attempting to filter an export report by an unmapped district will receive an empty dataset. PostgreSQL RLS enforces:
   ```sql
   CREATE POLICY "District Manager Scoped Select" ON field_visits
       FOR SELECT TO authenticated
       USING (
           district_id IN (
               SELECT district_id FROM employee_geography_mappings 
               WHERE employee_id = get_auth_employee_id()
           )
           OR employee_id = get_auth_employee_id()
           OR is_super_admin()
       );
   ```
3. **MIS Manager Exception**: The `MIS_MANAGER` role possesses organization-wide read access for M&E analysis, but is strictly prohibited from executing mutations or regularisations.

---

### 6. Concrete Scoping Demonstration: Why Role != Universal Access

To illustrate why a role alone does not grant access, consider these concrete operational scenarios:

#### Case Study 1: Two District Managers
- **Manager A**: Sunita (`DISTRICT_MANAGER`, Dahod District).
- **Manager B**: Vikram (`DISTRICT_MANAGER`, Panchmahal District).
- **Action**: Both Sunita and Vikram hold the identical role title (`DISTRICT_MANAGER`).
- **Access Boundary**:
  - Sunita queries the Field Visits endpoint: The query returns only Dahod visits (42 visits).
  - Vikram queries the Field Visits endpoint: The query returns only Panchmahal visits (38 visits).
  - Sunita manually attempts to fetch a specific Panchmahal visit UUID: **PostgreSQL RLS rejects the query, returning HTTP 404 / 403**.
- **Conclusion**: Sunita and Vikram have identical permissions, but completely disjoint data scopes.

#### Case Study 2: Programme Manager vs. State Manager
- **Manager C**: Rajesh (`PROGRAMME_MANAGER`, SSP 2.0).
- **Manager D**: Kirit (`STATE_MANAGER`, Gujarat).
- **Access Boundary**:
  - Rajesh sees Dahod, Panchmahal, and Chhota Udepur, but **strictly for SSP 2.0 activities**.
  - Kirit sees Dahod, Panchmahal, and Chhota Udepur across **all BAIF projects within Gujarat**, but cannot see SSP 2.0 activities in other states (e.g. Maharashtra).
- **Conclusion**: Project scoping cuts horizontally across geographies; State scoping cuts vertically down into all projects within a state.

---

### 7. Implementation Cross-References

This data scoping model integrates with:
1. **[docs/functional-specification.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/functional-specification.md)**: Module data models and field inventories.
2. **[docs/role-permission-matrix.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/role-permission-matrix.md)**: Granular action codes.
3. **[docs/approval-rules.md](file:///Users/MAYANKRAJ/Desktop/HRMIS/docs/approval-rules.md)**: Subordinate scoping for approval workflows.
