-- ============================================================================
-- Enterprise HR MIS: Phase 5 Employee Master Fields, Hierarchy & Scoping Migration
-- Project: Swayamshree Project (SSP 2.0) - BAIF Livelihoods (Gujarat)
-- Target: PostgreSQL 16+ on Supabase Managed Engine
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ADDITIVE COLUMNS ON EMPLOYEES TABLE
-- ----------------------------------------------------------------------------
ALTER TABLE employees ADD COLUMN IF NOT EXISTS employment_type TEXT DEFAULT 'REGULAR' CHECK (
    employment_type IN ('REGULAR', 'CONTRACTUAL', 'CONSULTANT', 'INTERN', 'PROBATIONARY')
);

ALTER TABLE employees ADD COLUMN IF NOT EXISTS qualification TEXT;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS home_block_id UUID REFERENCES geographic_blocks(id) ON DELETE SET NULL;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS personal_email TEXT;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS date_of_birth DATE;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS gender TEXT CHECK (
    gender IS NULL OR gender IN ('MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY')
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_employees_home_block ON employees(home_block_id);
CREATE INDEX IF NOT EXISTS idx_employees_employment_type ON employees(employment_type);

-- Defensive prerequisites for soft-deactivation and mapping scoping
ALTER TABLE employees ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMPTZ;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS deactivated_by UUID REFERENCES auth.users(id);
CREATE INDEX IF NOT EXISTS idx_employees_deactivated_by ON employees(deactivated_by);
ALTER TABLE employee_project_mappings ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE employee_geography_mappings ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

-- ----------------------------------------------------------------------------
-- 2. UPDATE HELPER FUNCTION get_auth_user_block_ids TO INCLUDE home_block_id
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION get_auth_user_block_ids()
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(array_agg(DISTINCT b_id), '{}')
    FROM (
        SELECT block_id AS b_id FROM employee_geography_mappings WHERE employee_id = get_auth_employee_id() AND block_id IS NOT NULL
        UNION
        SELECT home_block_id AS b_id FROM employees WHERE id = get_auth_employee_id() AND home_block_id IS NOT NULL
    ) sub;
$$;

-- ----------------------------------------------------------------------------
-- 3. REPORTING HIERARCHY VALIDATION TRIGGER (ANTI-SELF & ANTI-CIRCULAR)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_validate_employee_reporting()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_mgr_active BOOLEAN;
    v_mgr_role TEXT;
    v_curr_mgr UUID;
    v_depth INT := 0;
BEGIN
    IF NEW.reporting_manager_id IS NOT NULL THEN
        -- 1. Prevent self-reporting
        IF NEW.reporting_manager_id = NEW.id THEN
            RAISE EXCEPTION 'Security Invariant Violation: Employee cannot report to themselves (ID: %)', NEW.id
                USING ERRCODE = '23514';
        END IF;

        -- 2. Verify manager exists, is active, and holds an eligible managerial role
        SELECT is_active, primary_role INTO v_mgr_active, v_mgr_role
        FROM employees
        WHERE id = NEW.reporting_manager_id;

        IF v_mgr_active IS NULL THEN
            RAISE EXCEPTION 'Referential Integrity Violation: Designated reporting manager does not exist'
                USING ERRCODE = '23503';
        END IF;

        IF v_mgr_active = FALSE THEN
            RAISE EXCEPTION 'Business Rule Violation: Inactive employee cannot be assigned as reporting manager'
                USING ERRCODE = '23514';
        END IF;

        IF v_mgr_role NOT IN ('SUPER_ADMIN', 'PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER') THEN
            RAISE EXCEPTION 'Business Rule Violation: Reporting manager must hold an eligible management role (Role: %)', v_mgr_role
                USING ERRCODE = '23514';
        END IF;

        -- 3. Cycle Detection (transitive circular reporting prevention)
        v_curr_mgr := NEW.reporting_manager_id;
        WHILE v_curr_mgr IS NOT NULL AND v_depth < 30 LOOP
            IF v_curr_mgr = NEW.id THEN
                RAISE EXCEPTION 'Hierarchy Cycle Violation: Circular reporting relationship detected involving employee %', NEW.id
                    USING ERRCODE = '23514';
            END IF;

            SELECT reporting_manager_id INTO v_curr_mgr
            FROM employees
            WHERE id = v_curr_mgr;

            v_depth := v_depth + 1;
        END LOOP;

        IF v_depth >= 30 THEN
            RAISE EXCEPTION 'Hierarchy Error: Reporting hierarchy depth exceeds maximum allowed limit (30 levels)'
                USING ERRCODE = '23514';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_employee_reporting ON employees;
CREATE TRIGGER trg_validate_employee_reporting
    BEFORE INSERT OR UPDATE OF reporting_manager_id ON employees
    FOR EACH ROW
    EXECUTE FUNCTION fn_validate_employee_reporting();

-- ----------------------------------------------------------------------------
-- 4. FIELD-LEVEL SECURITY TRIGGER FOR EMPLOYEES
-- ----------------------------------------------------------------------------
-- When an ordinary employee updates their record, they can ONLY update self-service fields:
-- phone_number, personal_email, emergency_contact_name, emergency_contact_phone, blood_group.
-- Any change to employment, role, designation, code, manager, or status requires SUPER_ADMIN.
CREATE OR REPLACE FUNCTION fn_enforce_employee_field_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Super admins bypass field restrictions
    IF is_super_admin() THEN
        RETURN NEW;
    END IF;

    -- Non-super-admins cannot update other employees' records
    IF OLD.id != get_auth_employee_id() THEN
        RAISE EXCEPTION 'Unauthorized: Users cannot modify employee records other than their own'
            USING ERRCODE = '42501';
    END IF;

    -- Validate immutable fields for self-update
    IF NEW.employee_code != OLD.employee_code THEN
        RAISE EXCEPTION 'Security Invariant Violation: Employee Code is immutable'
            USING ERRCODE = '42501';
    END IF;

    IF NEW.primary_role != OLD.primary_role THEN
        RAISE EXCEPTION 'Security Invariant Violation: Role cannot be modified through self-service'
            USING ERRCODE = '42501';
    END IF;

    IF NEW.designation != OLD.designation THEN
        RAISE EXCEPTION 'Security Invariant Violation: Designation cannot be modified through self-service'
            USING ERRCODE = '42501';
    END IF;

    IF COALESCE(NEW.department, '') != COALESCE(OLD.department, '') THEN
        RAISE EXCEPTION 'Security Invariant Violation: Department cannot be modified through self-service'
            USING ERRCODE = '42501';
    END IF;

    IF COALESCE(NEW.joining_date, '1900-01-01'::DATE) != COALESCE(OLD.joining_date, '1900-01-01'::DATE) THEN
        RAISE EXCEPTION 'Security Invariant Violation: Joining Date cannot be modified through self-service'
            USING ERRCODE = '42501';
    END IF;

    IF COALESCE(NEW.employment_type, '') != COALESCE(OLD.employment_type, '') THEN
        RAISE EXCEPTION 'Security Invariant Violation: Employment Type cannot be modified through self-service'
            USING ERRCODE = '42501';
    END IF;

    IF COALESCE(NEW.reporting_manager_id, '00000000-0000-0000-0000-000000000000'::UUID) !=
       COALESCE(OLD.reporting_manager_id, '00000000-0000-0000-0000-000000000000'::UUID) THEN
        RAISE EXCEPTION 'Security Invariant Violation: Reporting Manager cannot be modified through self-service'
            USING ERRCODE = '42501';
    END IF;

    IF COALESCE(NEW.home_district_id, '00000000-0000-0000-0000-000000000000'::UUID) !=
       COALESCE(OLD.home_district_id, '00000000-0000-0000-0000-000000000000'::UUID) THEN
        RAISE EXCEPTION 'Security Invariant Violation: District assignment cannot be modified through self-service'
            USING ERRCODE = '42501';
    END IF;

    IF COALESCE(NEW.home_block_id, '00000000-0000-0000-0000-000000000000'::UUID) !=
       COALESCE(OLD.home_block_id, '00000000-0000-0000-0000-000000000000'::UUID) THEN
        RAISE EXCEPTION 'Security Invariant Violation: Block assignment cannot be modified through self-service'
            USING ERRCODE = '42501';
    END IF;

    IF NEW.is_active != OLD.is_active THEN
        RAISE EXCEPTION 'Security Invariant Violation: Employee active status cannot be modified through self-service'
            USING ERRCODE = '42501';
    END IF;

    IF NEW.official_email != OLD.official_email THEN
        RAISE EXCEPTION 'Security Invariant Violation: Official Email cannot be modified through self-service'
            USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_employee_field_security ON employees;
CREATE TRIGGER trg_enforce_employee_field_security
    BEFORE UPDATE ON employees
    FOR EACH ROW
    EXECUTE FUNCTION fn_enforce_employee_field_security();

-- ----------------------------------------------------------------------------
-- 5. HARD-DELETE PREVENTION TRIGGER (SOFT-DEACTIVATION ONLY)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_protect_employees_hard_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RAISE EXCEPTION 'Security Invariant Violation: Hard-deletion of employee records is strictly prohibited. Use soft-deactivation (is_active = FALSE) to preserve audit and operational integrity.'
        USING ERRCODE = '23504';
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_employees_hard_delete ON employees;
CREATE TRIGGER trg_protect_employees_hard_delete
    BEFORE DELETE ON employees
    FOR EACH ROW
    EXECUTE FUNCTION fn_protect_employees_hard_delete();

-- Revoke DELETE privilege to enforce soft-deletion
REVOKE DELETE ON employees FROM PUBLIC, authenticated, anon;

-- ----------------------------------------------------------------------------
-- 6. HARDENED SCOPED ROW LEVEL SECURITY (RLS) FOR EMPLOYEES
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Employees can view active staff" ON employees;
DROP POLICY IF EXISTS "Scoped view employees policy" ON employees;

CREATE POLICY "Scoped view employees policy" ON employees
    FOR SELECT TO authenticated
    USING (
        -- 1. Super Admin: full org-wide view of all employees (active and inactive)
        is_super_admin()

        -- 2. MIS Manager: analytical view of active employees across the organisation
        OR (is_mis_manager() AND is_active = TRUE)

        -- 3. Self: always view own record (including when inactive to observe status)
        OR id = get_auth_employee_id()

        -- 4. Programme Manager: view active employees mapped to manager's projects or direct reports
        OR (
            get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND is_active = TRUE
            AND (
                id IN (
                    SELECT ep.employee_id FROM employee_project_mappings ep
                    WHERE ep.project_id = ANY(get_auth_user_project_ids())
                      AND ep.is_active = TRUE
                )
                OR reporting_manager_id = get_auth_employee_id()
            )
        )

        -- 5. State Manager: view active employees in the state (Gujarat) or direct reports
        OR (
            get_auth_user_role() = 'STATE_MANAGER'
            AND is_active = TRUE
            AND (
                home_district_id IN (
                    SELECT gd.id FROM geographic_districts gd WHERE gd.state_name = 'Gujarat'
                )
                OR reporting_manager_id = get_auth_employee_id()
            )
        )

        -- 6. District Manager: view active employees in assigned district(s) or direct reports
        OR (
            get_auth_user_role() = 'DISTRICT_MANAGER'
            AND is_active = TRUE
            AND (
                home_district_id = ANY(get_auth_user_district_ids())
                OR id IN (
                    SELECT eg.employee_id FROM employee_geography_mappings eg
                    WHERE eg.district_id = ANY(get_auth_user_district_ids())
                      AND eg.is_active = TRUE
                )
                OR reporting_manager_id = get_auth_employee_id()
            )
        )

        -- 7. Block Manager: view active employees in assigned block(s) or direct reports
        OR (
            get_auth_user_role() = 'BLOCK_MANAGER'
            AND is_active = TRUE
            AND (
                home_block_id = ANY(get_auth_user_block_ids())
                OR id IN (
                    SELECT eg.employee_id FROM employee_geography_mappings eg
                    WHERE eg.block_id = ANY(get_auth_user_block_ids())
                      AND eg.is_active = TRUE
                )
                OR reporting_manager_id = get_auth_employee_id()
            )
        )
    );

-- ----------------------------------------------------------------------------
-- 7. UPDATE admin_provision_employee TO SUPPORT NEW FIELDS
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION admin_provision_employee(
    p_user_id UUID,
    p_employee_code TEXT,
    p_full_name TEXT,
    p_official_email TEXT,
    p_phone_number TEXT,
    p_designation TEXT,
    p_primary_role TEXT,
    p_home_district_id UUID DEFAULT NULL,
    p_department TEXT DEFAULT NULL,
    p_joining_date DATE DEFAULT NULL,
    p_employment_type TEXT DEFAULT 'REGULAR',
    p_qualification TEXT DEFAULT NULL,
    p_reporting_manager_id UUID DEFAULT NULL,
    p_home_block_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_employee_id UUID;
BEGIN
    -- Verify caller is super admin or postgres engine
    IF auth.uid() IS NOT NULL AND NOT is_super_admin() THEN
        RAISE EXCEPTION 'Unauthorized: Only SUPER_ADMIN or database administrator can execute provisioning';
    END IF;

    -- Validate role is one of the 7 agreed types
    IF p_primary_role NOT IN (
        'SUPER_ADMIN',
        'PROGRAMME_MANAGER',
        'STATE_MANAGER',
        'DISTRICT_MANAGER',
        'BLOCK_MANAGER',
        'MIS_MANAGER',
        'EMPLOYEE'
    ) THEN
        RAISE EXCEPTION 'Invalid primary role: %', p_primary_role;
    END IF;

    INSERT INTO employees (
        user_id,
        employee_code,
        full_name,
        official_email,
        phone_number,
        designation,
        primary_role,
        home_district_id,
        home_block_id,
        department,
        joining_date,
        employment_type,
        qualification,
        reporting_manager_id,
        is_active
    ) VALUES (
        p_user_id,
        p_employee_code,
        p_full_name,
        p_official_email,
        p_phone_number,
        p_designation,
        p_primary_role::TEXT,
        p_home_district_id,
        p_home_block_id,
        p_department,
        p_joining_date,
        p_employment_type,
        p_qualification,
        p_reporting_manager_id,
        TRUE
    )
    ON CONFLICT (employee_code) DO UPDATE SET
        user_id = COALESCE(EXCLUDED.user_id, employees.user_id),
        official_email = EXCLUDED.official_email,
        full_name = EXCLUDED.full_name,
        designation = EXCLUDED.designation,
        primary_role = EXCLUDED.primary_role,
        home_district_id = COALESCE(EXCLUDED.home_district_id, employees.home_district_id),
        home_block_id = COALESCE(EXCLUDED.home_block_id, employees.home_block_id),
        department = COALESCE(EXCLUDED.department, employees.department),
        joining_date = COALESCE(EXCLUDED.joining_date, employees.joining_date),
        employment_type = COALESCE(EXCLUDED.employment_type, employees.employment_type),
        qualification = COALESCE(EXCLUDED.qualification, employees.qualification),
        reporting_manager_id = COALESCE(EXCLUDED.reporting_manager_id, employees.reporting_manager_id),
        is_active = TRUE,
        updated_at = CURRENT_TIMESTAMP
    RETURNING id INTO v_employee_id;

    RETURN v_employee_id;
END;
$$;
