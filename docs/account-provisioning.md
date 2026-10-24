# BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
## Account Provisioning & Identity Lifecycle Governance

---

### 1. Architectural Principles & Governance Boundary

Account provisioning in the BAIF HR MIS operates under **strict administrative control**. In accordance with enterprise HR security policies, **public self-registration is strictly disabled**. No user can self-create an account or assign themselves a role.

All identities originate from verified employee master records, ensuring full accountability and integration with BAIF Gujarat HR payroll and operational structures.

```
       +-----------------------------------------------------------+
       |             PUBLIC SELF-REGISTRATION: DISABLED            |
       +-----------------------------------------------------------+
                                     |
               +---------------------+---------------------+
               |                                           |
               v                                           v
    [Controlled Bootstrap]                       [Field Access Request]
 Initial Super Admin provisioned              Field personnel submit details
 via secure administrative CLI /               via Login Gateway modal for
 backend seed (Never via UI)                     Super Admin review
               |                                           |
               +---------------------+---------------------+
                                     |
                                     v
                  +-------------------------------------+
                  |   SUPER ADMIN IAM & PROVISIONING    |
                  |          (/admin/accounts)          |
                  +-------------------------------------+
                                     |
         +---------------------------+---------------------------+
         |                           |                           |
         v                           v                           v
[Provision Master Record]   [Link Auth UID]             [Account Lifecycle]
Create employee code,       Map auth.users.id           Activate / Suspend
name, email, 7-type role    to employees.user_id        scope assignments
```

---

### 2. Initial Super Admin Bootstrap (Controlled Provisioning)

#### Strict Security Constraint:
> **Public Super Admin Registration Prohibited**: Under no circumstances is an open or unprotected Super Admin registration flow exposed in the web portal or mobile app.

The initial Super Admin identity is established strictly through one of two controlled procedures:

#### Method A: Direct Database Seed via Migration / SQL Script
The initial Super Admin is provisioned directly into Supabase PostgreSQL using the security-definer helper function `admin_provision_employee`:

```sql
-- Executed solely by Database Administrator or Initial Cloud Setup Script
SELECT admin_provision_employee(
    p_user_id           := '00000000-0000-0000-0000-000000000001'::UUID, -- Auth user UUID
    p_employee_code     := 'BAIF-GUJ-1000',
    p_full_name         := 'Lead System Administrator',
    p_official_email    := 'superadmin@baif-ssp.org.in',
    p_phone_number      := '+91 98765 00000',
    p_designation       := 'Enterprise HR MIS Architect',
    p_primary_role      := 'SUPER_ADMIN',
    p_home_district_id  := NULL
);
```

#### Method B: Supabase CLI Administrative Invite
Using the Supabase CLI or management dashboard:
1. Administrator executes: `supabase auth invite superadmin@baif-ssp.org.in`.
2. The user receives a cryptographically signed email invite and sets their secure password.
3. The resulting `auth.users.id` is mapped to the `public.employees` record via the database administration console.

---

### 3. Approved-User Provisioning Portal (`/admin/accounts`)

The Super Admin manages the complete workforce lifecycle through the dedicated administration portal at `/admin/accounts`, guarded by:
```tsx
<ProtectedRoute allowedRoles={["SUPER_ADMIN"]}>
```

#### Core Capabilities:
1. **Employee Master Directory**:
   - Real-time search across Employee Code, Legal Name, and Official Email.
   - Filter by Role (the 7 agreed account types) and Account Status (`ACTIVE` / `SUSPENDED`).
2. **Account Status Control**:
   - Instant suspension and reactivation toggles for any employee profile.
3. **Role Assignment**:
   - Reassigns roles across the 7 verified types.
4. **Auth Account Mapping**:
   - Maps external Supabase Auth UIDs to pre-existing employee master records.
5. **Manual Master Provisioning**:
   - Direct form to provision new employees with verified employee codes.

---

### 4. Connecting Employee Accounts to the Employee Master

To satisfy business compliance rules and prevent unverified accounts from interacting with field operations:

#### 4.1 Two-Step Identity Linkage:
1. **Step 1: Employee Master Entry**: An HR coordinator or Super Admin records the employee's details in `public.employees` (Full Name, Employee Code, Designation, Primary Role, Home District).
2. **Step 2: Authentication Mapping**:
   - When the employee registers their credentials or accepts an administrative invitation in Supabase Auth, a record in `auth.users` is generated with a unique UUID.
   - The Super Admin links `auth.users.id` to `public.employees.user_id`.

#### 4.2 Handling Unlinked Accounts (`UNLINKED` State):
- If a user successfully logs into Supabase Auth but their `auth.users.id` does *not* exist in `public.employees`:
  1. `AuthContext.tsx` transitions status to `UNLINKED`.
  2. `ProtectedRoute.tsx` intercepts the user, displaying the **Account Setup Pending** screen.
  3. The user sees their authenticated email and their unique Auth User ID.
  4. Operational modules (GPS attendance, DAR, field visits, leaves) remain completely inaccessible.
  5. The Super Admin uses the `/admin/accounts` portal to paste the user's Auth User ID into their employee master record.
  6. Upon clicking "Re-check", the status immediately transitions to `AUTHENTICATED`.

---

### 5. Pending Account Requests Workflow

For field staff who have joined BAIF but have not yet received credentials from central administration:

#### Workflow Steps:
1. **Request Submission**:
   - On `/login`, field staff click **"Request Account Access"**.
   - They provide their Employee Code, Full Legal Name, Official Email, Mobile Phone, Designation, and Requested Role.
   - Submits to `public.account_requests` table with status `PENDING`.
2. **Row Level Security Enforcement**:
   - PostgreSQL policy allows unauthenticated/anon users to `INSERT` account requests with `status = 'PENDING'`.
   - `SELECT` and `UPDATE` permissions on `account_requests` are strictly restricted to `is_super_admin()`. Public users cannot view others' requests.
3. **Super Admin Review in `/admin/accounts`**:
   - Super Admin reviews pending requests in the "Pending Account Requests" tab.
   - **Approve**: Automatically creates the employee master row in `public.employees` and marks the request as `APPROVED`.
   - **Reject**: Super Admin enters an official reason (e.g. "Code not found in current payroll roster"); marks request `REJECTED`.
4. **Audit Logging**:
   - All approvals and rejections trigger `trg_audit_account_requests`, permanently recording the reviewer ID, action, and timestamp.

---

### 6. Account Activation & Suspension Lifecycle

#### 6.1 Immediate Lockout (`is_active = FALSE`):
- When an employee is suspended or exits BAIF:
  1. Super Admin toggles status to "Suspend" in `/admin/accounts`.
  2. Database updates `public.employees.is_active = FALSE`.
  3. In real-time:
     - `AuthContext.tsx` marks status as `INACTIVE`.
     - `ProtectedRoute.tsx` immediately blocks navigation and displays the **Account Deactivated** warning.
     - Offline cache for that user is removed from `localStorage`.
     - PostgreSQL RLS policies evaluate `is_active = TRUE`, immediately rejecting all SELECT, INSERT, and UPDATE queries from that user's JWT.

#### 6.2 Self-Role Escalation Protection Trigger:
To prevent unauthorized users or compromised tokens from reactivating accounts or modifying roles:
```sql
CREATE OR REPLACE FUNCTION fn_prevent_self_role_escalation()
RETURNS TRIGGER AS $$
BEGIN
    IF (OLD.primary_role IS DISTINCT FROM NEW.primary_role OR
        OLD.is_active IS DISTINCT FROM NEW.is_active OR
        OLD.user_id IS DISTINCT FROM NEW.user_id) THEN
        IF NOT is_super_admin() THEN
            RAISE EXCEPTION 'Unauthorized: Only SUPER_ADMIN can modify account roles or activation status';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```
*Even if an active employee executes an update against their own employee record, changing `is_active` or `primary_role` throws an immediate PostgreSQL exception.*

---

### 7. Project & Geographic Scope Assignment

To enforce geographic and programme data segregation across Gujarat districts and blocks:

#### 7.1 Project Scope (`employee_project_mappings`):
- Connects an employee to one or more project codes (e.g. `PRJ-SSP-2.0`).
- Managed by `SUPER_ADMIN` and `PROGRAMME_MANAGER`.
- RLS function `get_auth_user_project_ids()` filters project-level summaries and tour plans.

#### 7.2 Geographic Scope (`employee_geography_mappings`):
- Assigns specific administrative districts (e.g. Dahod, Panchmahal) and blocks (e.g. Jhalod, Fatepura, Limkheda) to managers.
- Managed by `SUPER_ADMIN` and `STATE_MANAGER`.
- RLS functions `get_auth_user_district_ids()` and `get_auth_user_block_ids()` filter:
  - Attendance punch inspection
  - DAR review queues
  - Field visit evidence photos
  - Team approval requests
- Cross-district approval attempts are strictly rejected by PostgreSQL RLS.
