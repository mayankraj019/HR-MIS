-- ============================================================================
-- BAIF Swayamshree Project (SSP 2.0) HR MIS
-- COMPLETE LIVE DATABASE SETUP (One-Click Migration & Seed)
-- Target: PostgreSQL 16+ on Supabase Managed Engine
-- ============================================================================
-- Instructions:
-- 1. Open your Supabase Dashboard: https://supabase.com/dashboard
-- 2. Go to SQL Editor (the >_ icon on the left navigation)
-- 3. Click "New Query"
-- 4. Copy and paste this entire script and click "Run" (or Ctrl/Cmd + Enter)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. EXTENSIONS
-- ----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 2. GEOGRAPHIC & ADMINISTRATIVE MASTER TABLES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS geographic_districts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    state_name TEXT NOT NULL DEFAULT 'Gujarat',
    district_name TEXT NOT NULL,
    district_code TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS geographic_blocks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    district_id UUID NOT NULL REFERENCES geographic_districts(id) ON DELETE CASCADE,
    block_name TEXT NOT NULL,
    block_code TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS geographic_villages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    block_id UUID NOT NULL REFERENCES geographic_blocks(id) ON DELETE CASCADE,
    village_name TEXT NOT NULL,
    census_code TEXT UNIQUE,
    latitude NUMERIC(10, 7),
    longitude NUMERIC(10, 7),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 3. PROJECTS MASTER
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_code TEXT NOT NULL UNIQUE,
    project_name TEXT NOT NULL,
    donor_agency TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'COMPLETED', 'ON_HOLD')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 4. EMPLOYEE MASTER (7 AGREED ROLES)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS employees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    employee_code TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    official_email TEXT NOT NULL UNIQUE,
    phone_number TEXT NOT NULL,
    designation TEXT NOT NULL,
    primary_role TEXT NOT NULL DEFAULT 'EMPLOYEE' CHECK (
        primary_role IN (
            'SUPER_ADMIN',
            'PROGRAMME_MANAGER',
            'STATE_MANAGER',
            'DISTRICT_MANAGER',
            'BLOCK_MANAGER',
            'MIS_MANAGER',
            'EMPLOYEE'
        )
    ),
    reporting_manager_id UUID REFERENCES employees(id) ON DELETE SET NULL,
    home_district_id UUID REFERENCES geographic_districts(id) ON DELETE SET NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Ensure user_id allows NULL for pre-provisioned/pending-auth employee records
ALTER TABLE employees ALTER COLUMN user_id DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_employees_user_id ON employees(user_id);
CREATE INDEX IF NOT EXISTS idx_employees_role ON employees(primary_role);
CREATE INDEX IF NOT EXISTS idx_employees_district ON employees(home_district_id);

-- Employee Project Mappings
CREATE TABLE IF NOT EXISTS employee_project_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    role_in_project TEXT NOT NULL DEFAULT 'STAFF',
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (employee_id, project_id)
);

-- Employee Geographic Mappings
CREATE TABLE IF NOT EXISTS employee_geography_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    district_id UUID NOT NULL REFERENCES geographic_districts(id) ON DELETE RESTRICT,
    block_id UUID REFERENCES geographic_blocks(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (employee_id, district_id, block_id)
);

-- ----------------------------------------------------------------------------
-- 5. ATTENDANCE, OPERATIONS & ACTIVITIES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS attendance_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    attendance_date DATE NOT NULL,
    attendance_type TEXT NOT NULL CHECK (attendance_type IN ('MORNING_CHECKIN', 'EVENING_CHECKOUT', 'FIELD_LOCATION')),
    status TEXT NOT NULL DEFAULT 'PRESENT' CHECK (status IN ('PRESENT', 'LATE', 'HALF_DAY', 'ABSENT', 'ON_LEAVE', 'ON_TOUR')),
    check_in_time TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    latitude NUMERIC(10, 7) NOT NULL,
    longitude NUMERIC(10, 7) NOT NULL,
    accuracy_radius_meters NUMERIC(6, 2) NOT NULL DEFAULT 0.0,
    is_mock_location BOOLEAN NOT NULL DEFAULT FALSE,
    device_id TEXT NOT NULL DEFAULT 'UNKNOWN_DEVICE',
    network_status_at_capture TEXT NOT NULL DEFAULT 'ONLINE' CHECK (network_status_at_capture IN ('ONLINE', 'OFFLINE')),
    client_mutation_id UUID UNIQUE,
    sync_retry_count INT NOT NULL DEFAULT 0,
    server_received_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_attendance_punch UNIQUE (employee_id, attendance_date, attendance_type)
);

CREATE INDEX IF NOT EXISTS idx_attendance_emp_date ON attendance_records(employee_id, attendance_date);

CREATE TABLE IF NOT EXISTS field_visits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
    visit_date DATE NOT NULL,
    village_id UUID REFERENCES geographic_villages(id) ON DELETE RESTRICT,
    purpose TEXT NOT NULL,
    beneficiaries_met_count INT NOT NULL DEFAULT 0,
    qualitative_observations TEXT,
    action_points TEXT,
    evidence_photo_url TEXT,
    latitude NUMERIC(10, 7) NOT NULL,
    longitude NUMERIC(10, 7) NOT NULL,
    accuracy_radius_meters NUMERIC(6, 2) NOT NULL DEFAULT 0.0,
    client_mutation_id UUID UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS daily_activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
    activity_date DATE NOT NULL,
    activity_type TEXT NOT NULL,
    duration_hours NUMERIC(4, 2) NOT NULL CHECK (duration_hours > 0 AND duration_hours <= 24),
    location_description TEXT NOT NULL,
    quantifiable_output TEXT NOT NULL,
    latitude NUMERIC(10, 7),
    longitude NUMERIC(10, 7),
    photo_storage_path TEXT,
    client_mutation_id UUID UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tour_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
    purpose TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    destinations TEXT[] NOT NULL,
    estimated_budget NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
    status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK (status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED')),
    approved_by UUID REFERENCES employees(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ,
    rejection_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tour_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tour_plan_id UUID NOT NULL UNIQUE REFERENCES tour_plans(id) ON DELETE RESTRICT,
    actual_start_date DATE NOT NULL,
    actual_end_date DATE NOT NULL,
    executive_summary TEXT NOT NULL,
    outcomes_achieved TEXT NOT NULL,
    total_expenses_claimed NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK (status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED')),
    approved_by UUID REFERENCES employees(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ,
    rejection_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 6. LEAVE MANAGEMENT & LEDGER
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS leave_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    annual_quota INT NOT NULL DEFAULT 0,
    carry_forward_allowed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS leave_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    leave_type_id UUID NOT NULL REFERENCES leave_types(id) ON DELETE RESTRICT,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    days_count NUMERIC(4, 1) NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK (status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED')),
    approved_by UUID REFERENCES employees(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ,
    rejection_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS leave_ledger (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    leave_type_id UUID NOT NULL REFERENCES leave_types(id) ON DELETE RESTRICT,
    transaction_type TEXT NOT NULL CHECK (transaction_type IN ('ALLOCATION', 'DEBIT', 'CREDIT', 'EXPIRY')),
    days NUMERIC(4, 1) NOT NULL,
    reference_id UUID,
    remarks TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 7. AUDIT LOGS, ROLE QUARANTINE & ACCOUNT REQUESTS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS system_activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    table_name TEXT NOT NULL,
    record_id UUID NOT NULL,
    action TEXT NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
    old_data JSONB,
    new_data JSONB,
    performed_by_user_id UUID,
    performed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_system_logs_table_record ON system_activity_logs(table_name, record_id);
CREATE INDEX IF NOT EXISTS idx_system_logs_performed_at ON system_activity_logs(performed_at);

CREATE TABLE IF NOT EXISTS unrecognized_role_quarantine (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    employee_id UUID REFERENCES employees(id) ON DELETE CASCADE,
    submitted_role TEXT NOT NULL,
    ip_address TEXT,
    user_agent TEXT,
    quarantined_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_by_user_id UUID REFERENCES employees(id) ON DELETE SET NULL,
    resolution_notes TEXT
);

CREATE TABLE IF NOT EXISTS account_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    employee_code TEXT,
    full_name TEXT,
    official_email TEXT NOT NULL,
    phone_number TEXT,
    requested_role TEXT NOT NULL DEFAULT 'EMPLOYEE' CHECK (
        requested_role IN (
            'SUPER_ADMIN',
            'PROGRAMME_MANAGER',
            'STATE_MANAGER',
            'DISTRICT_MANAGER',
            'BLOCK_MANAGER',
            'MIS_MANAGER',
            'EMPLOYEE'
        )
    ),
    district_id UUID REFERENCES geographic_districts(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    reviewed_by UUID REFERENCES employees(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    rejection_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Idempotent schema upgrades for existing installations
ALTER TABLE account_requests ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE account_requests ALTER COLUMN employee_code DROP NOT NULL;
ALTER TABLE account_requests ALTER COLUMN full_name DROP NOT NULL;
ALTER TABLE account_requests ALTER COLUMN phone_number DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_account_requests_status ON account_requests(status);
CREATE INDEX IF NOT EXISTS idx_account_requests_user_id ON account_requests(user_id);

-- ----------------------------------------------------------------------------
-- 8. SECURITY DEFINER HELPER FUNCTIONS
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION get_auth_employee_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT id FROM employees WHERE user_id = auth.uid() AND is_active = TRUE LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION get_auth_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT primary_role FROM employees WHERE user_id = auth.uid() AND is_active = TRUE LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM employees
        WHERE user_id = auth.uid()
          AND primary_role = 'SUPER_ADMIN'
          AND is_active = TRUE
    );
$$;

CREATE OR REPLACE FUNCTION is_mis_manager()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM employees
        WHERE user_id = auth.uid()
          AND primary_role = 'MIS_MANAGER'
          AND is_active = TRUE
    );
$$;

CREATE OR REPLACE FUNCTION get_auth_user_project_ids()
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(array_agg(project_id), '{}')
    FROM employee_project_mappings
    WHERE employee_id = get_auth_employee_id();
$$;

CREATE OR REPLACE FUNCTION get_auth_user_district_ids()
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(array_agg(DISTINCT d_id), '{}')
    FROM (
        SELECT district_id AS d_id FROM employee_geography_mappings WHERE employee_id = get_auth_employee_id()
        UNION
        SELECT home_district_id AS d_id FROM employees WHERE id = get_auth_employee_id() AND home_district_id IS NOT NULL
    ) sub;
$$;

CREATE OR REPLACE FUNCTION get_auth_user_block_ids()
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(array_agg(DISTINCT block_id), '{}')
    FROM employee_geography_mappings
    WHERE employee_id = get_auth_employee_id() AND block_id IS NOT NULL;
$$;

-- Controlled helper to provision or link an employee record
CREATE OR REPLACE FUNCTION admin_provision_employee(
    p_user_id UUID,
    p_employee_code TEXT,
    p_full_name TEXT,
    p_official_email TEXT,
    p_phone_number TEXT,
    p_designation TEXT,
    p_primary_role TEXT,
    p_home_district_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_employee_id UUID;
BEGIN
    IF auth.uid() IS NOT NULL AND NOT is_super_admin() THEN
        RAISE EXCEPTION 'Unauthorized: Only SUPER_ADMIN can execute employee provisioning';
    END IF;

    IF p_primary_role NOT IN (
        'SUPER_ADMIN', 'PROGRAMME_MANAGER', 'STATE_MANAGER',
        'DISTRICT_MANAGER', 'BLOCK_MANAGER', 'MIS_MANAGER', 'EMPLOYEE'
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
        is_active
    ) VALUES (
        p_user_id,
        p_employee_code,
        p_full_name,
        p_official_email,
        p_phone_number,
        p_designation,
        p_primary_role,
        p_home_district_id,
        TRUE
    )
    ON CONFLICT (employee_code) DO UPDATE SET
        user_id = COALESCE(EXCLUDED.user_id, employees.user_id),
        official_email = EXCLUDED.official_email,
        full_name = EXCLUDED.full_name,
        designation = EXCLUDED.designation,
        primary_role = EXCLUDED.primary_role,
        is_active = TRUE,
        updated_at = CURRENT_TIMESTAMP
    RETURNING id INTO v_employee_id;

    RETURN v_employee_id;
END;
$$;

-- Complete user erase helper: Removes user from employees, account_requests, and auth.users
CREATE OR REPLACE FUNCTION admin_delete_user_completely(p_email TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    v_user_id UUID;
BEGIN
    IF auth.uid() IS NOT NULL AND NOT is_super_admin() THEN
        RAISE EXCEPTION 'Unauthorized: Only SUPER_ADMIN can execute complete user deletion';
    END IF;

    -- Safety check: Prevent Super Admin from deleting their own active session
    IF auth.uid() IS NOT NULL THEN
        SELECT id INTO v_user_id FROM auth.users WHERE LOWER(email) = LOWER(p_email);
        IF v_user_id = auth.uid() THEN
            RAISE EXCEPTION 'Safety Violation: Super Admin cannot erase their own active session account.';
        END IF;
    END IF;

    -- 1. Locate auth user id if exists
    SELECT id INTO v_user_id FROM auth.users WHERE LOWER(email) = LOWER(p_email);

    -- 2. Delete from employees (cascades mappings, attendance, etc.)
    DELETE FROM employees WHERE LOWER(official_email) = LOWER(p_email);

    -- 3. Delete from account_requests
    DELETE FROM account_requests WHERE LOWER(official_email) = LOWER(p_email);

    -- 4. Delete from auth.users (erases credentials, password, and session completely!)
    IF v_user_id IS NOT NULL THEN
        DELETE FROM auth.users WHERE id = v_user_id;
    END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION admin_delete_user_completely(TEXT) TO authenticated, service_role;


-- ----------------------------------------------------------------------------
-- 9. TRIGGERS (SELF-ROLE PROTECTION & AUDIT LOGGING)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_prevent_self_role_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
$$;

DROP TRIGGER IF EXISTS trg_prevent_self_role_escalation ON employees;
CREATE TRIGGER trg_prevent_self_role_escalation
    BEFORE UPDATE ON employees
    FOR EACH ROW EXECUTE FUNCTION fn_prevent_self_role_escalation();

CREATE OR REPLACE FUNCTION fn_record_audit_log()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_record_id UUID;
    v_old_data JSONB := NULL;
    v_new_data JSONB := NULL;
BEGIN
    BEGIN
        v_user_id := auth.uid();
    EXCEPTION WHEN OTHERS THEN
        v_user_id := NULL;
    END;

    IF TG_OP = 'INSERT' THEN
        v_record_id := NEW.id;
        v_new_data := to_jsonb(NEW);
    ELSIF TG_OP = 'UPDATE' THEN
        v_record_id := NEW.id;
        v_old_data := to_jsonb(OLD);
        v_new_data := to_jsonb(NEW);
    ELSIF TG_OP = 'DELETE' THEN
        v_record_id := OLD.id;
        v_old_data := to_jsonb(OLD);
    END IF;

    -- Redact sensitive fields if any
    IF v_new_data IS NOT NULL THEN
        v_new_data := v_new_data - 'password' - 'access_token' - 'token';
    END IF;
    IF v_old_data IS NOT NULL THEN
        v_old_data := v_old_data - 'password' - 'access_token' - 'token';
    END IF;

    INSERT INTO system_activity_logs (
        table_name,
        record_id,
        action,
        old_data,
        new_data,
        performed_by_user_id,
        performed_at
    ) VALUES (
        TG_TABLE_NAME::TEXT,
        v_record_id,
        TG_OP,
        v_old_data,
        v_new_data,
        v_user_id,
        CURRENT_TIMESTAMP
    );

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    ELSE
        RETURN NEW;
    END IF;
END;
$$;

-- Attach audit triggers
DROP TRIGGER IF EXISTS trg_audit_employees ON employees;
CREATE TRIGGER trg_audit_employees AFTER INSERT OR UPDATE OR DELETE ON employees FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_attendance ON attendance_records;
CREATE TRIGGER trg_audit_attendance AFTER INSERT OR UPDATE OR DELETE ON attendance_records FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_field_visits ON field_visits;
CREATE TRIGGER trg_audit_field_visits AFTER INSERT OR UPDATE OR DELETE ON field_visits FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_daily_activities ON daily_activities;
CREATE TRIGGER trg_audit_daily_activities AFTER INSERT OR UPDATE OR DELETE ON daily_activities FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_leave_requests ON leave_requests;
CREATE TRIGGER trg_audit_leave_requests AFTER INSERT OR UPDATE OR DELETE ON leave_requests FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_account_requests ON account_requests;
CREATE TRIGGER trg_audit_account_requests AFTER INSERT OR UPDATE OR DELETE ON account_requests FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

REVOKE UPDATE, DELETE ON system_activity_logs FROM PUBLIC, authenticated, anon;

-- ----------------------------------------------------------------------------
-- 10. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------
ALTER TABLE geographic_districts ENABLE ROW LEVEL SECURITY;
ALTER TABLE geographic_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE geographic_villages ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE employee_project_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE employee_geography_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE field_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE tour_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE tour_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE leave_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE leave_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE leave_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE account_requests ENABLE ROW LEVEL SECURITY;

-- Master Tables: Read by all authenticated users; modified only by SUPER_ADMIN
CREATE POLICY "Public read geography districts" ON geographic_districts FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin modify geography districts" ON geographic_districts FOR ALL TO authenticated USING (is_super_admin()) WITH CHECK (is_super_admin());

CREATE POLICY "Public read geography blocks" ON geographic_blocks FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin modify geography blocks" ON geographic_blocks FOR ALL TO authenticated USING (is_super_admin()) WITH CHECK (is_super_admin());

CREATE POLICY "Public read geography villages" ON geographic_villages FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin modify geography villages" ON geographic_villages FOR ALL TO authenticated USING (is_super_admin()) WITH CHECK (is_super_admin());

CREATE POLICY "Public read projects" ON projects FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin modify projects" ON projects FOR ALL TO authenticated USING (is_super_admin()) WITH CHECK (is_super_admin());

CREATE POLICY "Public read leave types" ON leave_types FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin modify leave types" ON leave_types FOR ALL TO authenticated USING (is_super_admin()) WITH CHECK (is_super_admin());

-- Employees Directory
CREATE POLICY "Employees can view active staff" ON employees FOR SELECT TO authenticated
    USING (is_active = TRUE OR is_super_admin() OR id = get_auth_employee_id());

CREATE POLICY "Super Admin can insert employees" ON employees FOR INSERT TO authenticated
    WITH CHECK (is_super_admin());

CREATE POLICY "Employee profile update policy" ON employees FOR UPDATE TO authenticated
    USING (id = get_auth_employee_id() OR is_super_admin())
    WITH CHECK (id = get_auth_employee_id() OR is_super_admin());

CREATE POLICY "Super Admin delete employees" ON employees FOR DELETE TO authenticated
    USING (is_super_admin());

-- Mappings
CREATE POLICY "View project mappings" ON employee_project_mappings FOR SELECT TO authenticated USING (true);
CREATE POLICY "Manage project mappings" ON employee_project_mappings FOR ALL TO authenticated
    USING (is_super_admin() OR get_auth_user_role() = 'PROGRAMME_MANAGER')
    WITH CHECK (is_super_admin() OR get_auth_user_role() = 'PROGRAMME_MANAGER');

CREATE POLICY "View geography mappings" ON employee_geography_mappings FOR SELECT TO authenticated USING (true);
CREATE POLICY "Manage geography mappings" ON employee_geography_mappings FOR ALL TO authenticated
    USING (is_super_admin() OR get_auth_user_role() = 'STATE_MANAGER')
    WITH CHECK (is_super_admin() OR get_auth_user_role() = 'STATE_MANAGER');

-- Attendance Records
CREATE POLICY "Attendance select policy" ON attendance_records FOR SELECT TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
        OR is_mis_manager()
        OR get_auth_user_role() = 'STATE_MANAGER'
        OR (get_auth_user_role() = 'PROGRAMME_MANAGER' AND employee_id IN (
            SELECT ep.employee_id FROM employee_project_mappings ep WHERE ep.project_id = ANY(get_auth_user_project_ids())
        ))
        OR (get_auth_user_role() = 'DISTRICT_MANAGER' AND employee_id IN (
            SELECT e.id FROM employees e WHERE e.home_district_id = ANY(get_auth_user_district_ids())
        ))
        OR (get_auth_user_role() = 'BLOCK_MANAGER' AND employee_id IN (
            SELECT e.id FROM employees e WHERE e.reporting_manager_id = get_auth_employee_id()
        ))
    );

CREATE POLICY "Attendance insert policy" ON attendance_records FOR INSERT TO authenticated
    WITH CHECK (employee_id = get_auth_employee_id() AND is_mock_location = FALSE);

-- Field Visits
CREATE POLICY "Field visits select policy" ON field_visits FOR SELECT TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
        OR is_mis_manager()
        OR get_auth_user_role() = 'STATE_MANAGER'
        OR (get_auth_user_role() = 'DISTRICT_MANAGER' AND employee_id IN (
            SELECT e.id FROM employees e WHERE e.home_district_id = ANY(get_auth_user_district_ids())
        ))
        OR (get_auth_user_role() = 'BLOCK_MANAGER' AND employee_id IN (
            SELECT e.id FROM employees e WHERE e.reporting_manager_id = get_auth_employee_id()
        ))
    );

CREATE POLICY "Field visits insert policy" ON field_visits FOR INSERT TO authenticated
    WITH CHECK (employee_id = get_auth_employee_id());

-- Daily Activities (DAR)
CREATE POLICY "Daily activities select policy" ON daily_activities FOR SELECT TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
        OR is_mis_manager()
        OR get_auth_user_role() = 'STATE_MANAGER'
        OR (get_auth_user_role() = 'DISTRICT_MANAGER' AND employee_id IN (
            SELECT e.id FROM employees e WHERE e.home_district_id = ANY(get_auth_user_district_ids())
        ))
        OR (get_auth_user_role() = 'BLOCK_MANAGER' AND employee_id IN (
            SELECT e.id FROM employees e WHERE e.reporting_manager_id = get_auth_employee_id()
        ))
    );

CREATE POLICY "Daily activities insert policy" ON daily_activities FOR INSERT TO authenticated
    WITH CHECK (employee_id = get_auth_employee_id());

-- Leave Requests
CREATE POLICY "Leave select policy" ON leave_requests FOR SELECT TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
        OR (get_auth_user_role() IN ('BLOCK_MANAGER', 'DISTRICT_MANAGER', 'STATE_MANAGER', 'PROGRAMME_MANAGER') AND employee_id IN (
            SELECT e.id FROM employees e WHERE e.reporting_manager_id = get_auth_employee_id()
        ))
    );

CREATE POLICY "Leave insert policy" ON leave_requests FOR INSERT TO authenticated
    WITH CHECK (employee_id = get_auth_employee_id());

-- System Audit Logs
CREATE POLICY "Audit logs select policy" ON system_activity_logs FOR SELECT TO authenticated
    USING (is_super_admin() OR is_mis_manager());

-- Account Requests
CREATE POLICY "Public can submit account requests" ON account_requests FOR INSERT TO anon, authenticated
    WITH CHECK (status = 'PENDING');

CREATE POLICY "Super Admin can view account requests" ON account_requests FOR SELECT TO authenticated
    USING (is_super_admin());

CREATE POLICY "Super Admin can update account requests" ON account_requests FOR UPDATE TO authenticated
    USING (is_super_admin()) WITH CHECK (is_super_admin());

CREATE POLICY "Super Admin can delete account requests" ON account_requests FOR DELETE TO authenticated
    USING (is_super_admin());

-- ----------------------------------------------------------------------------
-- 11. INITIAL SEED DATA (GUJARAT HIERARCHY, PROJECT SSP 2.0 & LEAVE TYPES)
-- ----------------------------------------------------------------------------
INSERT INTO geographic_districts (id, state_name, district_name, district_code)
VALUES
    ('d0000001-0000-0000-0000-000000000001', 'Gujarat', 'Dahod', 'GJ-DAH'),
    ('d0000001-0000-0000-0000-000000000002', 'Gujarat', 'Panchmahal', 'GJ-PAN'),
    ('d0000001-0000-0000-0000-000000000003', 'Gujarat', 'Chhotaudepur', 'GJ-CHO')
ON CONFLICT (district_code) DO NOTHING;

INSERT INTO geographic_blocks (id, district_id, block_name, block_code)
VALUES
    ('b0000001-0000-0000-0000-000000000001', 'd0000001-0000-0000-0000-000000000001', 'Garbada', 'GJ-DAH-GAR'),
    ('b0000001-0000-0000-0000-000000000002', 'd0000001-0000-0000-0000-000000000001', 'Jhalod', 'GJ-DAH-JHA'),
    ('b0000001-0000-0000-0000-000000000003', 'd0000001-0000-0000-0000-000000000002', 'Godhra', 'GJ-PAN-GOD')
ON CONFLICT (block_code) DO NOTHING;

INSERT INTO geographic_villages (id, block_id, village_name, census_code, latitude, longitude)
VALUES
    ('c0000001-0000-0000-0000-000000000001', 'b0000001-0000-0000-0000-000000000001', 'Gangardi', '519821', 22.8423100, 74.3124500),
    ('c0000001-0000-0000-0000-000000000002', 'b0000001-0000-0000-0000-000000000001', 'Patungri', '519822', 22.8512000, 74.3241000),
    ('c0000001-0000-0000-0000-000000000003', 'b0000001-0000-0000-0000-000000000002', 'Limdi', '519830', 22.8876000, 74.2891000)
ON CONFLICT (census_code) DO NOTHING;

INSERT INTO projects (id, project_code, project_name, donor_agency, start_date, end_date, status)
VALUES
    ('e0000001-0000-0000-0000-000000000001', 'BAIF-SSP-2.0', 'Swayamshree Project (SSP 2.0)', 'BAIF Development Research Foundation', '2024-04-01', '2027-03-31', 'ACTIVE')
ON CONFLICT (project_code) DO NOTHING;

INSERT INTO leave_types (id, code, name, annual_quota, carry_forward_allowed)
VALUES
    ('f0000001-0000-0000-0000-000000000001', 'CL', 'Casual Leave', 12, FALSE),
    ('f0000001-0000-0000-0000-000000000002', 'SL', 'Sick Leave', 10, FALSE),
    ('f0000001-0000-0000-0000-000000000003', 'EL', 'Earned Leave', 18, TRUE)
ON CONFLICT (code) DO NOTHING;

-- ============================================================================
-- 12. PHASE 2 FOUNDATION: UPDATED_AT TRIGGER & CORE CONVENTIONS
-- ============================================================================
CREATE OR REPLACE FUNCTION fn_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;

-- Employees Enhancements & Conventions
ALTER TABLE employees ADD COLUMN IF NOT EXISTS department TEXT;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS joining_date DATE;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS base_location TEXT;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS emergency_contact_name TEXT;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS emergency_contact_phone TEXT;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS blood_group TEXT;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMPTZ;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS deactivated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

DROP TRIGGER IF EXISTS trg_set_updated_at_employees ON employees;
CREATE TRIGGER trg_set_updated_at_employees
    BEFORE UPDATE ON employees
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- Master Timestamps & Attribution
ALTER TABLE geographic_districts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE geographic_blocks ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE geographic_villages ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

DROP TRIGGER IF EXISTS trg_set_updated_at_projects ON projects;
CREATE TRIGGER trg_set_updated_at_projects
    BEFORE UPDATE ON projects
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- Mappings Enhancements
ALTER TABLE employee_project_mappings ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE employee_project_mappings ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE employee_project_mappings ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE employee_project_mappings ADD COLUMN IF NOT EXISTS assigned_by_id UUID REFERENCES employees(id) ON DELETE SET NULL;

ALTER TABLE employee_geography_mappings ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE employee_geography_mappings ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE employee_geography_mappings ADD COLUMN IF NOT EXISTS assigned_by_id UUID REFERENCES employees(id) ON DELETE SET NULL;

-- Attendance Records Enhancements & Physical Constraints
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS check_out_time TIMESTAMPTZ;
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS total_hours NUMERIC(4,2);
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS is_regularised BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS regularised_by_id UUID REFERENCES employees(id) ON DELETE SET NULL;
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS regularised_at TIMESTAMPTZ;
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS regularisation_reason TEXT;
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE attendance_records DROP CONSTRAINT IF EXISTS chk_attendance_checkout_after_checkin;
ALTER TABLE attendance_records ADD CONSTRAINT chk_attendance_checkout_after_checkin
    CHECK (check_out_time IS NULL OR check_out_time >= check_in_time);

ALTER TABLE attendance_records DROP CONSTRAINT IF EXISTS chk_attendance_total_hours;
ALTER TABLE attendance_records ADD CONSTRAINT chk_attendance_total_hours
    CHECK (total_hours IS NULL OR (total_hours >= 0 AND total_hours <= 24.0));

ALTER TABLE attendance_records DROP CONSTRAINT IF EXISTS chk_attendance_coordinates;
ALTER TABLE attendance_records ADD CONSTRAINT chk_attendance_coordinates
    CHECK (latitude BETWEEN -90.0 AND 90.0 AND longitude BETWEEN -180.0 AND 180.0 AND accuracy_radius_meters >= 0);

DROP TRIGGER IF EXISTS trg_set_updated_at_attendance ON attendance_records;
CREATE TRIGGER trg_set_updated_at_attendance
    BEFORE UPDATE ON attendance_records
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- Field Visits Enhancements
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'SUBMITTED';
ALTER TABLE field_visits DROP CONSTRAINT IF EXISTS chk_field_visits_approval_status;
ALTER TABLE field_visits ADD CONSTRAINT chk_field_visits_approval_status
    CHECK (approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED', 'RETURNED_FOR_CORRECTION'));

ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS reviewed_by_id UUID REFERENCES employees(id) ON DELETE SET NULL;
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS review_remarks TEXT;
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS location_name TEXT;
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS community_institution_id UUID REFERENCES community_institutions(id) ON DELETE SET NULL;
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS beneficiary_details TEXT;
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS planned_activity_id UUID REFERENCES planned_activities(id) ON DELETE SET NULL;
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS tour_report_id UUID;
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS location_capture_status TEXT NOT NULL DEFAULT 'CAPTURED'
    CHECK (location_capture_status IN ('CAPTURED', 'PERMISSION_DENIED', 'UNAVAILABLE', 'SKIPPED'));
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS photo_caption TEXT;
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS archived_by_id UUID REFERENCES employees(id) ON DELETE SET NULL;
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

DROP TRIGGER IF EXISTS trg_set_updated_at_field_visits ON field_visits;
CREATE TRIGGER trg_set_updated_at_field_visits
    BEFORE UPDATE ON field_visits
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- Daily Activities Enhancements
ALTER TABLE daily_activities ADD COLUMN IF NOT EXISTS is_late_submission BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE daily_activities ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'SUBMITTED';
ALTER TABLE daily_activities DROP CONSTRAINT IF EXISTS chk_daily_activities_approval_status;
ALTER TABLE daily_activities ADD CONSTRAINT chk_daily_activities_approval_status
    CHECK (approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED'));

ALTER TABLE daily_activities ADD COLUMN IF NOT EXISTS reviewed_by_id UUID REFERENCES employees(id) ON DELETE SET NULL;
ALTER TABLE daily_activities ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE daily_activities ADD COLUMN IF NOT EXISTS review_remarks TEXT;
ALTER TABLE daily_activities ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE daily_activities ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE daily_activities ADD COLUMN IF NOT EXISTS archived_by_id UUID REFERENCES employees(id) ON DELETE SET NULL;
ALTER TABLE daily_activities ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE daily_activities ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE daily_activities DROP CONSTRAINT IF EXISTS chk_daily_activities_duration;
ALTER TABLE daily_activities ADD CONSTRAINT chk_daily_activities_duration
    CHECK (duration_hours > 0 AND duration_hours <= 24.0);

DROP TRIGGER IF EXISTS trg_set_updated_at_daily_activities ON daily_activities;
CREATE TRIGGER trg_set_updated_at_daily_activities
    BEFORE UPDATE ON daily_activities
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- Tour Plans & Reports Enhancements
ALTER TABLE tour_plans ADD COLUMN IF NOT EXISTS project_id UUID REFERENCES projects(id) ON DELETE RESTRICT;
ALTER TABLE tour_plans ADD COLUMN IF NOT EXISTS district_id UUID REFERENCES geographic_districts(id) ON DELETE RESTRICT;
ALTER TABLE tour_plans ADD COLUMN IF NOT EXISTS destinations TEXT[];
ALTER TABLE tour_plans ADD COLUMN IF NOT EXISTS estimated_budget NUMERIC(10,2) NOT NULL DEFAULT 0.00;
ALTER TABLE tour_plans DROP CONSTRAINT IF EXISTS chk_tour_plans_budget;
ALTER TABLE tour_plans ADD CONSTRAINT chk_tour_plans_budget CHECK (estimated_budget >= 0);

ALTER TABLE tour_plans DROP CONSTRAINT IF EXISTS chk_tour_plans_dates;
ALTER TABLE tour_plans ADD CONSTRAINT chk_tour_plans_dates CHECK (start_date <= end_date);

ALTER TABLE tour_plans DROP CONSTRAINT IF EXISTS tour_plans_approval_status_check;
ALTER TABLE tour_plans DROP CONSTRAINT IF EXISTS chk_tour_plans_approval_status;
ALTER TABLE tour_plans ADD CONSTRAINT chk_tour_plans_approval_status
    CHECK (approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED', 'RETURNED_FOR_CORRECTION'));

ALTER TABLE tour_plans ADD COLUMN IF NOT EXISTS review_remarks TEXT;
ALTER TABLE tour_plans ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ;
ALTER TABLE tour_plans ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE tour_plans ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE tour_plans ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

DROP TRIGGER IF EXISTS trg_set_updated_at_tour_plans ON tour_plans;
CREATE TRIGGER trg_set_updated_at_tour_plans
    BEFORE UPDATE ON tour_plans
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

ALTER TABLE tour_reports ADD COLUMN IF NOT EXISTS project_id UUID REFERENCES projects(id) ON DELETE RESTRICT;
ALTER TABLE tour_reports ADD COLUMN IF NOT EXISTS district_id UUID REFERENCES geographic_districts(id) ON DELETE RESTRICT;
ALTER TABLE tour_reports ADD COLUMN IF NOT EXISTS actual_start_date DATE;
ALTER TABLE tour_reports ADD COLUMN IF NOT EXISTS actual_end_date DATE;
ALTER TABLE tour_reports ADD COLUMN IF NOT EXISTS differences_from_plan TEXT;
ALTER TABLE tour_reports ADD COLUMN IF NOT EXISTS expense_breakdown JSONB DEFAULT '[]'::jsonb;
ALTER TABLE tour_reports ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'SUBMITTED';
ALTER TABLE tour_reports DROP CONSTRAINT IF EXISTS chk_tour_reports_approval_status;
ALTER TABLE tour_reports ADD CONSTRAINT chk_tour_reports_approval_status
    CHECK (approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'RETURNED_FOR_CORRECTION'));

ALTER TABLE tour_reports ADD COLUMN IF NOT EXISTS approved_by_id UUID REFERENCES employees(id) ON DELETE SET NULL;
ALTER TABLE tour_reports ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE tour_reports ADD COLUMN IF NOT EXISTS review_remarks TEXT;
ALTER TABLE tour_reports ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ;
ALTER TABLE tour_reports ADD COLUMN IF NOT EXISTS location_capture_status TEXT NOT NULL DEFAULT 'CAPTURED'
    CHECK (location_capture_status IN ('CAPTURED', 'PERMISSION_DENIED', 'UNAVAILABLE', 'SKIPPED'));
ALTER TABLE tour_reports DROP CONSTRAINT IF EXISTS chk_tour_reports_expenses;
ALTER TABLE tour_reports ADD CONSTRAINT chk_tour_reports_expenses CHECK (total_expenses_claimed >= 0);

ALTER TABLE tour_reports ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE tour_reports ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

DROP TRIGGER IF EXISTS trg_set_updated_at_tour_reports ON tour_reports;
CREATE TRIGGER trg_set_updated_at_tour_reports
    BEFORE UPDATE ON tour_reports
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- Leave Requests & Ledger Enhancements
ALTER TABLE leave_requests ADD COLUMN IF NOT EXISTS approved_by_id UUID REFERENCES employees(id) ON DELETE SET NULL;
ALTER TABLE leave_requests ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE leave_requests ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
ALTER TABLE leave_requests ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE leave_requests ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE leave_requests DROP CONSTRAINT IF EXISTS chk_leave_requests_dates;
ALTER TABLE leave_requests ADD CONSTRAINT chk_leave_requests_dates CHECK (start_date <= end_date AND total_days > 0);

DROP TRIGGER IF EXISTS trg_set_updated_at_leave_requests ON leave_requests;
CREATE TRIGGER trg_set_updated_at_leave_requests
    BEFORE UPDATE ON leave_requests
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

ALTER TABLE leave_ledger ADD COLUMN IF NOT EXISTS balance_after NUMERIC(5,2);
ALTER TABLE leave_ledger ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE leave_ledger DROP CONSTRAINT IF EXISTS chk_leave_ledger_days_nonzero;
ALTER TABLE leave_ledger ADD CONSTRAINT chk_leave_ledger_days_nonzero CHECK (days != 0);

ALTER TABLE leave_ledger DROP CONSTRAINT IF EXISTS chk_leave_ledger_balance_nonnegative;
ALTER TABLE leave_ledger ADD CONSTRAINT chk_leave_ledger_balance_nonnegative
    CHECK (balance_after IS NULL OR balance_after >= 0);

-- ============================================================================
-- 13. PHASE 2 FOUNDATION: MISSING MODULE ENTITIES
-- ============================================================================

-- Attendance Regularisations (Module 3)
CREATE TABLE IF NOT EXISTS attendance_regularisations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attendance_record_id UUID REFERENCES attendance_records(id) ON DELETE SET NULL,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    attendance_date DATE NOT NULL,
    requested_check_in TIMESTAMPTZ,
    requested_check_out TIMESTAMPTZ,
    reason TEXT NOT NULL,
    approval_status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK (approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED')),
    approved_by_id UUID REFERENCES employees(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    rejection_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_regularisation_times CHECK (
        requested_check_in IS NULL OR requested_check_out IS NULL OR requested_check_in < requested_check_out
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_regularisation_active_punch
    ON attendance_regularisations (employee_id, attendance_date)
    WHERE approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED');

ALTER TABLE attendance_regularisations ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_regularisations ON attendance_regularisations;
CREATE TRIGGER trg_set_updated_at_regularisations
    BEFORE UPDATE ON attendance_regularisations
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- Capacity Building & Training (Module 8)
CREATE TABLE IF NOT EXISTS trainings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    description TEXT,
    project_id UUID REFERENCES projects(id) ON DELETE RESTRICT,
    organizer TEXT NOT NULL,
    trainer_name TEXT,
    venue TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
    max_participants INTEGER,
    training_category TEXT,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_training_dates CHECK (start_date <= end_date)
);

ALTER TABLE trainings ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_trainings ON trainings;
CREATE TRIGGER trg_set_updated_at_trainings
    BEFORE UPDATE ON trainings
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

CREATE TABLE IF NOT EXISTS training_nominations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    training_id UUID NOT NULL REFERENCES trainings(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    nominated_by_id UUID REFERENCES employees(id) ON DELETE SET NULL,
    justification TEXT,
    status TEXT NOT NULL DEFAULT 'NOMINATED' CHECK (status IN ('NOMINATED', 'APPROVED', 'REJECTED', 'ATTENDED', 'WITHDRAWN')),
    reviewed_by_id UUID REFERENCES employees(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_training_nomination UNIQUE (training_id, employee_id)
);

ALTER TABLE training_nominations ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_training_nominations ON training_nominations;
CREATE TRIGGER trg_set_updated_at_training_nominations
    BEFORE UPDATE ON training_nominations
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

CREATE TABLE IF NOT EXISTS training_participations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    training_id UUID NOT NULL REFERENCES trainings(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    attendance_status TEXT NOT NULL DEFAULT 'PRESENT' CHECK (attendance_status IN ('PRESENT', 'ABSENT', 'PARTIAL')),
    completion_grade TEXT,
    feedback TEXT,
    certificate_storage_path TEXT,
    verified_by_id UUID REFERENCES employees(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_training_participation UNIQUE (training_id, employee_id)
);

ALTER TABLE training_participations ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_training_participations ON training_participations;
CREATE TRIGGER trg_set_updated_at_training_participations
    BEFORE UPDATE ON training_participations
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- Assigned Tasks (Module 10)
CREATE TABLE IF NOT EXISTS assigned_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    assigned_by_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    project_id UUID REFERENCES projects(id) ON DELETE RESTRICT,
    title TEXT NOT NULL,
    description TEXT,
    priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE', 'CANCELLED')),
    due_date DATE NOT NULL,
    completed_at TIMESTAMPTZ,
    completion_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE assigned_tasks ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_assigned_tasks ON assigned_tasks;
CREATE TRIGGER trg_set_updated_at_assigned_tasks
    BEFORE UPDATE ON assigned_tasks
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- Community Institutions (Module 11)
CREATE TABLE IF NOT EXISTS community_institutions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
    district_id UUID NOT NULL REFERENCES geographic_districts(id) ON DELETE RESTRICT,
    block_id UUID REFERENCES geographic_blocks(id) ON DELETE RESTRICT,
    village_id UUID REFERENCES geographic_villages(id) ON DELETE SET NULL,
    institution_type TEXT NOT NULL CHECK (institution_type IN ('SHG', 'FPO', 'VO', 'FARMER_CLUB', 'CLUSTER')),
    institution_name TEXT NOT NULL,
    registration_code TEXT NOT NULL UNIQUE,
    formation_date DATE,
    total_members INTEGER DEFAULT 0 CHECK (total_members >= 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE community_institutions ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_community_institutions ON community_institutions;
CREATE TRIGGER trg_set_updated_at_community_institutions
    BEFORE UPDATE ON community_institutions
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- HR Document Repository (Module 13)
CREATE TABLE IF NOT EXISTS employee_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    document_type TEXT NOT NULL CHECK (document_type IN (
        'APPOINTMENT_LETTER', 'IDENTITY_PROOF', 'ACADEMIC_CREDENTIAL',
        'CONTRACT', 'APPRAISAL_LETTER', 'EXIT_CLEARANCE', 'DISCIPLINARY', 'OTHER'
    )),
    document_title TEXT NOT NULL,
    file_storage_path TEXT NOT NULL,
    file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 15728640),
    mime_type TEXT NOT NULL,
    classification_tier TEXT NOT NULL DEFAULT 'TIER_2_INTERNAL' CHECK (classification_tier IN (
        'TIER_1_PUBLIC', 'TIER_2_INTERNAL', 'TIER_3_CONFIDENTIAL', 'TIER_4_HIGHLY_RESTRICTED'
    )),
    uploaded_by_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    archived_at TIMESTAMPTZ,
    archived_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE employee_documents ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_employee_documents ON employee_documents;
CREATE TRIGGER trg_set_updated_at_employee_documents
    BEFORE UPDATE ON employee_documents
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- Master Administrative Configuration (Module 20)
CREATE TABLE IF NOT EXISTS system_configurations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    config_key TEXT NOT NULL UNIQUE,
    config_value JSONB NOT NULL,
    description TEXT,
    is_sensitive BOOLEAN NOT NULL DEFAULT FALSE,
    updated_by_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE system_configurations ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_system_configurations ON system_configurations;
CREATE TRIGGER trg_set_updated_at_system_configurations
    BEFORE UPDATE ON system_configurations
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- ============================================================================
-- 14. IMMUTABLE AUDIT TRAIL HARDENING & COMPREHENSIVE PII REDACTION
-- ============================================================================

-- Least privilege: Revoke TRUNCATE privilege from all non-superuser application roles
REVOKE TRUNCATE, UPDATE, DELETE ON system_activity_logs FROM PUBLIC, authenticated, anon;

CREATE OR REPLACE FUNCTION fn_protect_audit_logs()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RAISE EXCEPTION 'Security Invariant Violation: System activity logs are permanently immutable and cannot be updated, deleted, or truncated.';
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_system_activity_logs ON system_activity_logs;
CREATE TRIGGER trg_protect_system_activity_logs
    BEFORE UPDATE OR DELETE ON system_activity_logs
    FOR EACH ROW EXECUTE FUNCTION fn_protect_audit_logs();

DROP TRIGGER IF EXISTS trg_protect_truncate_system_activity_logs ON system_activity_logs;
CREATE TRIGGER trg_protect_truncate_system_activity_logs
    BEFORE TRUNCATE ON system_activity_logs
    FOR EACH STATEMENT EXECUTE FUNCTION fn_protect_audit_logs();

CREATE OR REPLACE FUNCTION fn_record_audit_log()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_record_id UUID;
    v_old_data JSONB := NULL;
    v_new_data JSONB := NULL;
BEGIN
    BEGIN
        v_user_id := auth.uid();
    EXCEPTION WHEN OTHERS THEN
        v_user_id := NULL;
    END;

    IF TG_OP = 'INSERT' THEN
        v_record_id := NEW.id;
        v_new_data := to_jsonb(NEW);
    ELSIF TG_OP = 'UPDATE' THEN
        v_record_id := NEW.id;
        v_old_data := to_jsonb(OLD);
        v_new_data := to_jsonb(NEW);
    ELSIF TG_OP = 'DELETE' THEN
        v_record_id := OLD.id;
        v_old_data := to_jsonb(OLD);
    END IF;

    -- Comprehensive Secret and Sensitive PII Redaction
    IF v_new_data IS NOT NULL THEN
        v_new_data := v_new_data
            - 'password'
            - 'access_token'
            - 'token'
            - 'service_role_key'
            - 'refresh_token'
            - 'secret'
            - 'secret_key'
            - 'aadhaar_number'
            - 'pan_number'
            - 'bank_account_number'
            - 'ifsc_code'
            - 'salary';
    END IF;
    IF v_old_data IS NOT NULL THEN
        v_old_data := v_old_data
            - 'password'
            - 'access_token'
            - 'token'
            - 'service_role_key'
            - 'refresh_token'
            - 'secret'
            - 'secret_key'
            - 'aadhaar_number'
            - 'pan_number'
            - 'bank_account_number'
            - 'ifsc_code'
            - 'salary';
    END IF;

    INSERT INTO system_activity_logs (
        table_name,
        record_id,
        action,
        old_data,
        new_data,
        performed_by_user_id,
        performed_at
    ) VALUES (
        TG_TABLE_NAME::TEXT,
        v_record_id,
        TG_OP,
        v_old_data,
        v_new_data,
        v_user_id,
        CURRENT_TIMESTAMP
    );

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    ELSE
        RETURN NEW;
    END IF;
END;
$$;

-- Attach Audit Triggers
DROP TRIGGER IF EXISTS trg_audit_account_requests ON account_requests;
CREATE TRIGGER trg_audit_account_requests
    AFTER INSERT OR UPDATE OR DELETE ON account_requests
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_leave_ledger ON leave_ledger;
CREATE TRIGGER trg_audit_leave_ledger
    AFTER INSERT OR UPDATE OR DELETE ON leave_ledger
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_regularisations ON attendance_regularisations;
CREATE TRIGGER trg_audit_regularisations
    AFTER INSERT OR UPDATE OR DELETE ON attendance_regularisations
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_trainings ON trainings;
CREATE TRIGGER trg_audit_trainings
    AFTER INSERT OR UPDATE OR DELETE ON trainings
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_training_nominations ON training_nominations;
CREATE TRIGGER trg_audit_training_nominations
    AFTER INSERT OR UPDATE OR DELETE ON training_nominations
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_assigned_tasks ON assigned_tasks;
CREATE TRIGGER trg_audit_assigned_tasks
    AFTER INSERT OR UPDATE OR DELETE ON assigned_tasks
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_community_institutions ON community_institutions;
CREATE TRIGGER trg_audit_community_institutions
    AFTER INSERT OR UPDATE OR DELETE ON community_institutions
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_employee_documents ON employee_documents;
CREATE TRIGGER trg_audit_employee_documents
    AFTER INSERT OR UPDATE OR DELETE ON employee_documents
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_system_configurations ON system_configurations;
CREATE TRIGGER trg_audit_system_configurations
    AFTER INSERT OR UPDATE OR DELETE ON system_configurations
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

-- ============================================================================
-- 15. HIGH-PERFORMANCE QUERY INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_employees_user_id ON employees(user_id);
CREATE INDEX IF NOT EXISTS idx_employees_employee_code ON employees(employee_code);
CREATE INDEX IF NOT EXISTS idx_employees_official_email ON employees(official_email);
CREATE INDEX IF NOT EXISTS idx_employees_reporting_manager ON employees(reporting_manager_id);
CREATE INDEX IF NOT EXISTS idx_employees_role_active ON employees(primary_role, is_active);
CREATE INDEX IF NOT EXISTS idx_employees_home_district ON employees(home_district_id);

CREATE INDEX IF NOT EXISTS idx_emp_project_mappings ON employee_project_mappings(employee_id, project_id);
CREATE INDEX IF NOT EXISTS idx_emp_geography_mappings ON employee_geography_mappings(employee_id, district_id, block_id);

CREATE INDEX IF NOT EXISTS idx_attendance_records_lookup ON attendance_records(employee_id, attendance_date DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_records_date_status ON attendance_records(attendance_date, status);
CREATE INDEX IF NOT EXISTS idx_regularisations_lookup ON attendance_regularisations(employee_id, attendance_date DESC);
CREATE INDEX IF NOT EXISTS idx_regularisations_approval ON attendance_regularisations(approval_status, approved_by_id);

CREATE INDEX IF NOT EXISTS idx_field_visits_lookup ON field_visits(employee_id, visit_date DESC);
CREATE INDEX IF NOT EXISTS idx_field_visits_scope ON field_visits(project_id, district_id, visit_date DESC);
CREATE INDEX IF NOT EXISTS idx_field_visits_status ON field_visits(approval_status);

CREATE INDEX IF NOT EXISTS idx_daily_activities_lookup ON daily_activities(employee_id, activity_date DESC);
CREATE INDEX IF NOT EXISTS idx_daily_activities_project ON daily_activities(project_id, activity_date DESC);
CREATE INDEX IF NOT EXISTS idx_daily_activities_status ON daily_activities(approval_status);

CREATE INDEX IF NOT EXISTS idx_tour_plans_lookup ON tour_plans(employee_id, start_date DESC);
CREATE INDEX IF NOT EXISTS idx_tour_plans_approval ON tour_plans(approval_status, approved_by_id);
CREATE INDEX IF NOT EXISTS idx_tour_reports_lookup ON tour_reports(employee_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tour_reports_plan ON tour_reports(tour_plan_id);

CREATE INDEX IF NOT EXISTS idx_leave_requests_lookup ON leave_requests(employee_id, start_date DESC);
CREATE INDEX IF NOT EXISTS idx_leave_requests_approval ON leave_requests(approval_status, approved_by_id);
CREATE INDEX IF NOT EXISTS idx_leave_ledger_lookup ON leave_ledger(employee_id, leave_type_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_employee_docs_lookup ON employee_documents(employee_id, document_type);
CREATE INDEX IF NOT EXISTS idx_employee_docs_tier ON employee_documents(classification_tier);
CREATE INDEX IF NOT EXISTS idx_assigned_tasks_lookup ON assigned_tasks(employee_id, status, due_date);
CREATE INDEX IF NOT EXISTS idx_community_institutions_scope ON community_institutions(project_id, district_id, block_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_record ON system_activity_logs(table_name, record_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON system_activity_logs(performed_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON system_activity_logs(performed_by_user_id);

-- ============================================================================
-- 16. ROW LEVEL SECURITY (RLS) FOR NEW MODULES
-- ============================================================================

-- Attendance Regularisations RLS (SEC-03, DAT-02)
DROP POLICY IF EXISTS "Regularisations read own or scoped management" ON attendance_regularisations;
CREATE POLICY "Regularisations read own or scoped management" ON attendance_regularisations
    FOR SELECT TO authenticated
    USING (
        -- Self ownership
        employee_id = get_auth_employee_id()
        OR is_super_admin()
        OR is_mis_manager()
        -- Programme Manager: restricted to employees in assigned projects
        OR (
            get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND employee_id IN (
                SELECT ep.employee_id FROM employee_project_mappings ep
                WHERE ep.project_id = ANY(get_auth_user_project_ids())
                  AND ep.is_active = TRUE
            )
        )
        -- State, District, and Block Managers: restricted to reporting chain or assigned geography
        OR (
            get_auth_user_role() IN ('STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            AND (
                employee_id IN (
                    SELECT id FROM employees WHERE reporting_manager_id = get_auth_employee_id()
                )
                OR employee_id IN (
                    SELECT id FROM employees WHERE home_district_id = ANY(get_auth_user_district_ids())
                )
            )
        )
    );

DROP POLICY IF EXISTS "Regularisations insert own" ON attendance_regularisations;
CREATE POLICY "Regularisations insert own" ON attendance_regularisations
    FOR INSERT TO authenticated
    WITH CHECK (employee_id = get_auth_employee_id());

DROP POLICY IF EXISTS "Regularisations update own draft or cancel" ON attendance_regularisations;
CREATE POLICY "Regularisations update own draft or cancel" ON attendance_regularisations
    FOR UPDATE TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        AND approval_status IN ('DRAFT', 'REJECTED')
    )
    WITH CHECK (
        employee_id = get_auth_employee_id()
        AND approval_status IN ('DRAFT', 'SUBMITTED', 'CANCELLED')
    );

DROP POLICY IF EXISTS "Regularisations update approver or admin" ON attendance_regularisations;
CREATE POLICY "Regularisations update approver or admin" ON attendance_regularisations
    FOR UPDATE TO authenticated
    USING (
        is_super_admin()
        OR (
            -- Cannot approve own regularisation request
            employee_id != get_auth_employee_id()
            AND get_auth_user_role() IN ('DISTRICT_MANAGER', 'BLOCK_MANAGER', 'PROGRAMME_MANAGER', 'STATE_MANAGER')
            AND (
                employee_id IN (
                    SELECT id FROM employees WHERE reporting_manager_id = get_auth_employee_id()
                )
                OR employee_id IN (
                    SELECT id FROM employees WHERE home_district_id = ANY(get_auth_user_district_ids())
                )
            )
        )
    )
    WITH CHECK (
        is_super_admin()
        OR (
            employee_id != get_auth_employee_id()
            AND get_auth_user_role() IN ('DISTRICT_MANAGER', 'BLOCK_MANAGER', 'PROGRAMME_MANAGER', 'STATE_MANAGER')
        )
    );

-- Trainings RLS
DROP POLICY IF EXISTS "Trainings public authenticated read" ON trainings;
CREATE POLICY "Trainings public authenticated read" ON trainings
    FOR SELECT TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Trainings manage super admin and programme manager" ON trainings;
CREATE POLICY "Trainings manage super admin and programme manager" ON trainings
    FOR ALL TO authenticated
    USING (is_super_admin() OR get_auth_user_role() = 'PROGRAMME_MANAGER')
    WITH CHECK (is_super_admin() OR get_auth_user_role() = 'PROGRAMME_MANAGER');

-- Training Nominations RLS (SEC-01)
DROP POLICY IF EXISTS "Nominations read own or management" ON training_nominations;
CREATE POLICY "Nominations read own or management" ON training_nominations
    FOR SELECT TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR nominated_by_id = get_auth_employee_id()
        OR is_super_admin()
        OR is_mis_manager()
        OR (
            get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            AND (
                employee_id IN (
                    SELECT id FROM employees WHERE reporting_manager_id = get_auth_employee_id()
                )
                OR employee_id IN (
                    SELECT id FROM employees WHERE home_district_id = ANY(get_auth_user_district_ids())
                )
            )
        )
    );

DROP POLICY IF EXISTS "Nominations insert managers" ON training_nominations;
CREATE POLICY "Nominations insert managers" ON training_nominations
    FOR INSERT TO authenticated
    WITH CHECK (
        is_super_admin()
        OR (
            get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            AND nominated_by_id = get_auth_employee_id()
            AND (
                employee_id IN (
                    SELECT id FROM employees WHERE reporting_manager_id = get_auth_employee_id()
                )
                OR employee_id IN (
                    SELECT id FROM employees WHERE home_district_id = ANY(get_auth_user_district_ids())
                )
            )
        )
    );

DROP POLICY IF EXISTS "Nominations update managers" ON training_nominations;
CREATE POLICY "Nominations update managers" ON training_nominations
    FOR UPDATE TO authenticated
    USING (
        is_super_admin()
        OR (
            employee_id != get_auth_employee_id()
            AND get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
            AND (
                employee_id IN (
                    SELECT id FROM employees WHERE reporting_manager_id = get_auth_employee_id()
                )
                OR employee_id IN (
                    SELECT id FROM employees WHERE home_district_id = ANY(get_auth_user_district_ids())
                )
            )
        )
    )
    WITH CHECK (
        is_super_admin()
        OR (
            employee_id != get_auth_employee_id()
            AND get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
        )
    );

DROP POLICY IF EXISTS "Nominations withdraw own" ON training_nominations;
CREATE POLICY "Nominations withdraw own" ON training_nominations
    FOR UPDATE TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        AND status = 'NOMINATED'
    )
    WITH CHECK (
        employee_id = get_auth_employee_id()
        AND status = 'WITHDRAWN'
    );

-- Training Participations RLS (SEC-01)
DROP POLICY IF EXISTS "Participations read own or management" ON training_participations;
CREATE POLICY "Participations read own or management" ON training_participations
    FOR SELECT TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
        OR is_mis_manager()
        OR (
            get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            AND (
                employee_id IN (
                    SELECT id FROM employees WHERE reporting_manager_id = get_auth_employee_id()
                )
                OR employee_id IN (
                    SELECT id FROM employees WHERE home_district_id = ANY(get_auth_user_district_ids())
                )
            )
        )
    );

DROP POLICY IF EXISTS "Participations insert managers" ON training_participations;
CREATE POLICY "Participations insert managers" ON training_participations
    FOR INSERT TO authenticated
    WITH CHECK (
        is_super_admin()
        OR get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    );

DROP POLICY IF EXISTS "Participations update managers" ON training_participations;
CREATE POLICY "Participations update managers" ON training_participations
    FOR UPDATE TO authenticated
    USING (
        is_super_admin()
        OR get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    );

DROP POLICY IF EXISTS "Participations update own feedback" ON training_participations;
CREATE POLICY "Participations update own feedback" ON training_participations
    FOR UPDATE TO authenticated
    USING (
        employee_id = get_auth_employee_id()
    )
    WITH CHECK (
        employee_id = get_auth_employee_id()
    );

-- Assigned Tasks RLS (SEC-02)
DROP POLICY IF EXISTS "Tasks read own or assigner or admin" ON assigned_tasks;
CREATE POLICY "Tasks read own or assigner or admin" ON assigned_tasks
    FOR SELECT TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR assigned_by_id = get_auth_employee_id()
        OR is_super_admin()
        OR is_mis_manager()
        OR (
            get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            AND (
                employee_id IN (
                    SELECT id FROM employees WHERE reporting_manager_id = get_auth_employee_id()
                )
                OR employee_id IN (
                    SELECT id FROM employees WHERE home_district_id = ANY(get_auth_user_district_ids())
                )
            )
        )
    );

DROP POLICY IF EXISTS "Tasks insert managers" ON assigned_tasks;
CREATE POLICY "Tasks insert managers" ON assigned_tasks
    FOR INSERT TO authenticated
    WITH CHECK (
        is_super_admin()
        OR (
            -- Assigner must be authenticated as self and hold a managerial role
            assigned_by_id = get_auth_employee_id()
            AND get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            -- Assignee must be in direct reporting hierarchy or within manager's district/project scope
            AND (
                employee_id IN (
                    SELECT id FROM employees WHERE reporting_manager_id = get_auth_employee_id()
                )
                OR employee_id IN (
                    SELECT id FROM employees WHERE home_district_id = ANY(get_auth_user_district_ids())
                )
                OR employee_id IN (
                    SELECT ep.employee_id FROM employee_project_mappings ep
                    WHERE ep.project_id = ANY(get_auth_user_project_ids())
                      AND ep.is_active = TRUE
                )
            )
        )
    );

DROP POLICY IF EXISTS "Tasks update assignee status or manager" ON assigned_tasks;
CREATE POLICY "Tasks update assignee status or manager" ON assigned_tasks
    FOR UPDATE TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR assigned_by_id = get_auth_employee_id()
        OR is_super_admin()
    )
    WITH CHECK (
        employee_id = get_auth_employee_id()
        OR assigned_by_id = get_auth_employee_id()
        OR is_super_admin()
    );

-- Community Institutions RLS
DROP POLICY IF EXISTS "Community institutions read authenticated" ON community_institutions;
CREATE POLICY "Community institutions read authenticated" ON community_institutions
    FOR SELECT TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Community institutions manage scoped" ON community_institutions;
CREATE POLICY "Community institutions manage scoped" ON community_institutions
    FOR ALL TO authenticated
    USING (
        is_super_admin()
        OR get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
        OR (get_auth_user_role() = 'DISTRICT_MANAGER' AND district_id = ANY(get_auth_user_district_ids()))
        OR (get_auth_user_role() = 'BLOCK_MANAGER' AND block_id = ANY(get_auth_user_block_ids()))
    );

-- Employee Documents RLS (SEC-05)
DROP POLICY IF EXISTS "Documents read own or super admin" ON employee_documents;
DROP POLICY IF EXISTS "Documents read own or managers in scope" ON employee_documents;
CREATE POLICY "Documents read own or managers in scope" ON employee_documents
    FOR SELECT TO authenticated
    USING (
        (employee_id = get_auth_employee_id() AND is_archived = FALSE)
        OR is_super_admin()
        OR (
            classification_tier IN ('TIER_1_PUBLIC', 'TIER_2_INTERNAL')
            AND is_archived = FALSE
            AND (
                employee_id IN (
                    SELECT id FROM employees WHERE reporting_manager_id = get_auth_employee_id()
                )
                OR employee_id IN (
                    SELECT id FROM employees WHERE home_district_id = ANY(get_auth_user_district_ids())
                )
            )
        )
    );

DROP POLICY IF EXISTS "Documents insert own or super admin" ON employee_documents;
CREATE POLICY "Documents insert own or super admin" ON employee_documents
    FOR INSERT TO authenticated
    WITH CHECK (
        is_super_admin()
        OR (
            employee_id = get_auth_employee_id()
            AND uploaded_by_user_id = auth.uid()
            AND document_type IN ('IDENTITY_PROOF', 'ACADEMIC_CREDENTIAL', 'OTHER')
            AND classification_tier IN ('TIER_2_INTERNAL', 'TIER_3_CONFIDENTIAL')
        )
    );

DROP POLICY IF EXISTS "Documents update super admin only" ON employee_documents;
CREATE POLICY "Documents update super admin only" ON employee_documents
    FOR UPDATE TO authenticated
    USING (is_super_admin());

-- System Configurations RLS
DROP POLICY IF EXISTS "Configurations read public authenticated non-sensitive" ON system_configurations;
CREATE POLICY "Configurations read public authenticated non-sensitive" ON system_configurations
    FOR SELECT TO authenticated
    USING (is_sensitive = FALSE OR is_super_admin());

DROP POLICY IF EXISTS "Configurations manage super admin only" ON system_configurations;
CREATE POLICY "Configurations manage super admin only" ON system_configurations
    FOR ALL TO authenticated
    USING (is_super_admin())
    WITH CHECK (is_super_admin());

-- ============================================================================
-- 17. INITIAL SYNTHETIC SEED EXTENSIONS
-- ============================================================================
INSERT INTO system_configurations (config_key, config_value, description, is_sensitive)
VALUES
    ('ATTENDANCE_GEOFENCE_RADIUS_METERS', '150'::jsonb, 'Permissible radius in meters from village centroid for on-site attendance marking', false),
    ('ATTENDANCE_LATE_THRESHOLD_MINUTES', '15'::jsonb, 'Grace period in minutes after scheduled start before attendance is flagged as late', false),
    ('OFFLINE_SYNC_MAX_BATCH_SIZE', '50'::jsonb, 'Maximum number of offline mutations processed in a single synchronization cycle', false)
ON CONFLICT (config_key) DO NOTHING;

-- ============================================================================
-- 18. PHASE 5 EMPLOYEE MASTER EXTENSIONS & SCOPED POLICIES
-- ============================================================================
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

CREATE INDEX IF NOT EXISTS idx_employees_home_block ON employees(home_block_id);
CREATE INDEX IF NOT EXISTS idx_employees_employment_type ON employees(employment_type);

-- Defensive prerequisites for soft-deactivation and mapping scoping
ALTER TABLE employees ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMPTZ;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS deactivated_by UUID REFERENCES auth.users(id);
CREATE INDEX IF NOT EXISTS idx_employees_deactivated_by ON employees(deactivated_by);
ALTER TABLE employee_project_mappings ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE employee_geography_mappings ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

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
        IF NEW.reporting_manager_id = NEW.id THEN
            RAISE EXCEPTION 'Security Invariant Violation: Employee cannot report to themselves (ID: %)', NEW.id
                USING ERRCODE = '23514';
        END IF;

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

CREATE OR REPLACE FUNCTION fn_enforce_employee_field_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF is_super_admin() THEN
        RETURN NEW;
    END IF;

    IF OLD.id != get_auth_employee_id() THEN
        RAISE EXCEPTION 'Unauthorized: Users cannot modify employee records other than their own'
            USING ERRCODE = '42501';
    END IF;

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

REVOKE DELETE ON employees FROM PUBLIC, authenticated, anon;

DROP POLICY IF EXISTS "Employees can view active staff" ON employees;
DROP POLICY IF EXISTS "Scoped view employees policy" ON employees;

CREATE POLICY "Scoped view employees policy" ON employees
    FOR SELECT TO authenticated
    USING (
        is_super_admin()
        OR (is_mis_manager() AND is_active = TRUE)
        OR id = get_auth_employee_id()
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
    );

-- ============================================================================
-- 18. PHASE 6: ATTENDANCE MODULE EXPANSION & GEOFENCING
-- ============================================================================
ALTER TABLE public.attendance_records
    ADD COLUMN IF NOT EXISTS work_location_type TEXT NOT NULL DEFAULT 'OFFICE',
    ADD COLUMN IF NOT EXISTS is_within_geofence BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS distance_from_office_meters NUMERIC(8, 2),
    ADD COLUMN IF NOT EXISTS check_out_latitude NUMERIC(10, 7),
    ADD COLUMN IF NOT EXISTS check_out_longitude NUMERIC(10, 7),
    ADD COLUMN IF NOT EXISTS check_out_accuracy_meters NUMERIC(6, 2),
    ADD COLUMN IF NOT EXISTS verification_notes TEXT;

ALTER TABLE public.attendance_records DROP CONSTRAINT IF EXISTS chk_attendance_work_location_type;
ALTER TABLE public.attendance_records ADD CONSTRAINT chk_attendance_work_location_type
    CHECK (work_location_type IN ('OFFICE', 'FIELD'));

ALTER TABLE public.attendance_records DROP CONSTRAINT IF EXISTS chk_attendance_checkout_coordinates;
ALTER TABLE public.attendance_records ADD CONSTRAINT chk_attendance_checkout_coordinates
    CHECK (
        (check_out_latitude IS NULL AND check_out_longitude IS NULL) OR
        (check_out_latitude >= -90 AND check_out_latitude <= 90 AND check_out_longitude >= -180 AND check_out_longitude <= 180)
    );

ALTER TABLE public.attendance_regularisations
    ADD COLUMN IF NOT EXISTS work_location_type TEXT NOT NULL DEFAULT 'OFFICE';

ALTER TABLE public.attendance_regularisations DROP CONSTRAINT IF EXISTS chk_regularisation_work_location_type;
ALTER TABLE public.attendance_regularisations ADD CONSTRAINT chk_regularisation_work_location_type
    CHECK (work_location_type IN ('OFFICE', 'FIELD'));

CREATE OR REPLACE FUNCTION public.fn_calc_attendance_hours()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.check_out_time IS NOT NULL AND NEW.check_in_time IS NOT NULL THEN
        NEW.total_hours := ROUND(EXTRACT(EPOCH FROM (NEW.check_out_time - NEW.check_in_time)) / 3600.0, 2);
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_calc_attendance_hours ON public.attendance_records;
CREATE TRIGGER trg_calc_attendance_hours
    BEFORE INSERT OR UPDATE OF check_in_time, check_out_time ON public.attendance_records
    FOR EACH ROW
    EXECUTE FUNCTION public.fn_calc_attendance_hours();

CREATE OR REPLACE FUNCTION public.fn_apply_approved_attendance_regularisation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    v_record_id UUID;
    v_default_in TIMESTAMPTZ;
    v_default_out TIMESTAMPTZ;
BEGIN
    IF NEW.approval_status = 'APPROVED' AND (OLD.approval_status IS NULL OR OLD.approval_status != 'APPROVED') THEN
        NEW.reviewed_at := COALESCE(NEW.reviewed_at, CURRENT_TIMESTAMP);
        v_default_in := COALESCE(NEW.requested_check_in, (NEW.attendance_date::TEXT || ' 09:30:00+05:30')::TIMESTAMPTZ);
        v_default_out := COALESCE(NEW.requested_check_out, (NEW.attendance_date::TEXT || ' 17:30:00+05:30')::TIMESTAMPTZ);

        SELECT id INTO v_record_id
        FROM public.attendance_records
        WHERE employee_id = NEW.employee_id
          AND attendance_date = NEW.attendance_date
        LIMIT 1;

        IF v_record_id IS NOT NULL THEN
            UPDATE public.attendance_records
            SET status = 'PRESENT',
                is_regularised = TRUE,
                regularised_by_id = NEW.approved_by_id,
                regularised_at = CURRENT_TIMESTAMP,
                regularisation_reason = NEW.reason,
                work_location_type = COALESCE(NEW.work_location_type, work_location_type),
                check_in_time = COALESCE(check_in_time, v_default_in),
                check_out_time = COALESCE(NEW.requested_check_out, check_out_time, v_default_out),
                verification_notes = COALESCE(verification_notes || '; ', '') || 'Regularised by manager: ' || NEW.reason,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = v_record_id;
            
            NEW.attendance_record_id := v_record_id;
        ELSE
            INSERT INTO public.attendance_records (
                employee_id,
                attendance_date,
                attendance_type,
                status,
                check_in_time,
                check_out_time,
                work_location_type,
                latitude,
                longitude,
                accuracy_radius_meters,
                is_mock_location,
                is_within_geofence,
                device_id,
                network_status_at_capture,
                is_regularised,
                regularised_by_id,
                regularised_at,
                regularisation_reason,
                verification_notes
            ) VALUES (
                NEW.employee_id,
                NEW.attendance_date,
                'MORNING_CHECKIN',
                'PRESENT',
                v_default_in,
                v_default_out,
                COALESCE(NEW.work_location_type, 'OFFICE'),
                0.0,
                0.0,
                0.0,
                FALSE,
                TRUE,
                'REGULARISATION_APPROVAL_ENGINE',
                'ONLINE',
                TRUE,
                NEW.approved_by_id,
                CURRENT_TIMESTAMP,
                NEW.reason,
                'Created via approved attendance regularisation request: ' || NEW.reason
            ) RETURNING id INTO v_record_id;

            NEW.attendance_record_id := v_record_id;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_apply_attendance_regularisation ON public.attendance_regularisations;
CREATE TRIGGER trg_apply_attendance_regularisation
    BEFORE UPDATE ON public.attendance_regularisations
    FOR EACH ROW
    EXECUTE FUNCTION public.fn_apply_approved_attendance_regularisation();

CREATE INDEX IF NOT EXISTS idx_attendance_work_location ON public.attendance_records(work_location_type);
CREATE INDEX IF NOT EXISTS idx_attendance_is_regularised ON public.attendance_records(is_regularised) WHERE is_regularised = TRUE;
CREATE INDEX IF NOT EXISTS idx_attendance_geofence_status ON public.attendance_records(is_within_geofence) WHERE is_within_geofence = FALSE;
CREATE INDEX IF NOT EXISTS idx_regularisations_pending_approval ON public.attendance_regularisations(approval_status) WHERE approval_status = 'SUBMITTED';

DROP TRIGGER IF EXISTS trg_audit_attendance_records ON public.attendance_records;
CREATE TRIGGER trg_audit_attendance_records
    AFTER INSERT OR UPDATE OR DELETE ON public.attendance_records
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

-- ============================================================================
-- 19. PHASE 7: WORK PLANNING, TASK MANAGEMENT & DAILY ACTIVITIES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.work_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    project_id UUID REFERENCES public.projects(id) ON DELETE RESTRICT,
    district_id UUID REFERENCES public.geographic_districts(id) ON DELETE RESTRICT,
    block_id UUID REFERENCES public.geographic_blocks(id) ON DELETE RESTRICT,
    title TEXT NOT NULL,
    plan_type TEXT NOT NULL CHECK (plan_type IN ('WEEKLY', 'MONTHLY')),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    objectives TEXT,
    approval_status TEXT NOT NULL DEFAULT 'DRAFT' 
        CHECK (approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'RETURNED_FOR_CORRECTION', 'REJECTED', 'CANCELLED')),
    submitted_at TIMESTAMPTZ,
    reviewed_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    review_remarks TEXT,
    client_mutation_id UUID UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_work_plans_dates CHECK (end_date >= start_date)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_work_plan_active_period 
    ON public.work_plans (employee_id, plan_type, start_date) 
    WHERE approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED');

CREATE INDEX IF NOT EXISTS idx_work_plans_employee_dates ON public.work_plans(employee_id, start_date DESC);
CREATE INDEX IF NOT EXISTS idx_work_plans_status ON public.work_plans(approval_status);
CREATE INDEX IF NOT EXISTS idx_work_plans_project ON public.work_plans(project_id);
CREATE INDEX IF NOT EXISTS idx_work_plans_district ON public.work_plans(district_id);

CREATE TABLE IF NOT EXISTS public.planned_activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    work_plan_id UUID NOT NULL REFERENCES public.work_plans(id) ON DELETE CASCADE,
    assigned_task_id UUID REFERENCES public.assigned_tasks(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    activity_type TEXT NOT NULL,
    planned_date DATE NOT NULL,
    planned_end_date DATE,
    target_metric TEXT,
    expected_output TEXT NOT NULL,
    location_description TEXT,
    status TEXT NOT NULL DEFAULT 'PLANNED' 
        CHECK (status IN ('PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'DEFERRED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_planned_activities_plan ON public.planned_activities(work_plan_id);
CREATE INDEX IF NOT EXISTS idx_planned_activities_task ON public.planned_activities(assigned_task_id);

ALTER TABLE public.assigned_tasks
    ADD COLUMN IF NOT EXISTS start_date DATE,
    ADD COLUMN IF NOT EXISTS district_id UUID REFERENCES public.geographic_districts(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS block_id UUID REFERENCES public.geographic_blocks(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS expected_output TEXT,
    ADD COLUMN IF NOT EXISTS completion_criteria TEXT,
    ADD COLUMN IF NOT EXISTS completion_evidence_url TEXT,
    ADD COLUMN IF NOT EXISTS reviewed_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS review_remarks TEXT,
    ADD COLUMN IF NOT EXISTS client_mutation_id UUID UNIQUE;

ALTER TABLE public.assigned_tasks DROP CONSTRAINT IF EXISTS assigned_tasks_status_check;
ALTER TABLE public.assigned_tasks DROP CONSTRAINT IF EXISTS chk_assigned_tasks_status;
ALTER TABLE public.assigned_tasks ADD CONSTRAINT chk_assigned_tasks_status 
    CHECK (status IN ('PENDING', 'IN_PROGRESS', 'ON_HOLD', 'SUBMITTED_FOR_REVIEW', 'RETURNED_FOR_CORRECTION', 'COMPLETED', 'OVERDUE', 'CANCELLED'));

CREATE INDEX IF NOT EXISTS idx_assigned_tasks_district ON public.assigned_tasks(district_id);
CREATE INDEX IF NOT EXISTS idx_assigned_tasks_due_date ON public.assigned_tasks(due_date);

CREATE TABLE IF NOT EXISTS public.task_progress_updates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id UUID NOT NULL REFERENCES public.assigned_tasks(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    progress_percentage INTEGER NOT NULL CHECK (progress_percentage >= 0 AND progress_percentage <= 100),
    work_performed TEXT NOT NULL,
    blockers TEXT,
    notes TEXT,
    attachment_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_task_progress_task ON public.task_progress_updates(task_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_task_progress_employee ON public.task_progress_updates(employee_id);

ALTER TABLE public.daily_activities
    ADD COLUMN IF NOT EXISTS work_plan_id UUID REFERENCES public.work_plans(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS planned_activity_id UUID REFERENCES public.planned_activities(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS assigned_task_id UUID REFERENCES public.assigned_tasks(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS field_visit_id UUID REFERENCES public.field_visits(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS tour_plan_id UUID REFERENCES public.tour_plans(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS district_id UUID REFERENCES public.geographic_districts(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS block_id UUID REFERENCES public.geographic_blocks(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS remarks TEXT;

CREATE INDEX IF NOT EXISTS idx_daily_activities_plan ON public.daily_activities(work_plan_id);
CREATE INDEX IF NOT EXISTS idx_daily_activities_task ON public.daily_activities(assigned_task_id);
CREATE INDEX IF NOT EXISTS idx_daily_activities_visit ON public.daily_activities(field_visit_id);
CREATE INDEX IF NOT EXISTS idx_daily_activities_tour ON public.daily_activities(tour_plan_id);

DROP TRIGGER IF EXISTS trg_set_updated_at_work_plans ON public.work_plans;
CREATE TRIGGER trg_set_updated_at_work_plans
    BEFORE UPDATE ON public.work_plans
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

DROP TRIGGER IF EXISTS trg_set_updated_at_planned_activities ON public.planned_activities;
CREATE TRIGGER trg_set_updated_at_planned_activities
    BEFORE UPDATE ON public.planned_activities
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

DROP TRIGGER IF EXISTS trg_audit_work_plans ON public.work_plans;
CREATE TRIGGER trg_audit_work_plans
    AFTER INSERT OR UPDATE OR DELETE ON public.work_plans
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_planned_activities ON public.planned_activities;
CREATE TRIGGER trg_audit_planned_activities
    AFTER INSERT OR UPDATE OR DELETE ON public.planned_activities
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_task_progress ON public.task_progress_updates;
CREATE TRIGGER trg_audit_task_progress
    AFTER INSERT OR UPDATE OR DELETE ON public.task_progress_updates
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

ALTER TABLE public.work_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planned_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_progress_updates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Work plans select policy" ON public.work_plans;
CREATE POLICY "Work plans select policy" ON public.work_plans
    FOR SELECT TO authenticated
    USING (
        employee_id = public.get_auth_employee_id()
        OR public.is_super_admin()
        OR public.is_mis_manager()
        OR (public.get_auth_user_role() = 'STATE_MANAGER')
        OR (public.get_auth_user_role() = 'PROGRAMME_MANAGER' AND employee_id IN (
            SELECT ep.employee_id FROM public.employee_project_mappings ep
            WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
              AND ep.is_active = TRUE
        ))
        OR (public.get_auth_user_role() IN ('DISTRICT_MANAGER', 'BLOCK_MANAGER') AND (
            employee_id IN (SELECT id FROM public.employees WHERE reporting_manager_id = public.get_auth_employee_id())
            OR employee_id IN (SELECT id FROM public.employees WHERE home_district_id = ANY(public.get_auth_user_district_ids()))
        ))
    );

DROP POLICY IF EXISTS "Work plans insert policy" ON public.work_plans;
CREATE POLICY "Work plans insert policy" ON public.work_plans
    FOR INSERT TO authenticated
    WITH CHECK (
        employee_id = public.get_auth_employee_id()
        OR public.is_super_admin()
    );

DROP POLICY IF EXISTS "Work plans update policy" ON public.work_plans;
CREATE POLICY "Work plans update policy" ON public.work_plans
    FOR UPDATE TO authenticated
    USING (
        (employee_id = public.get_auth_employee_id() AND approval_status IN ('DRAFT', 'RETURNED_FOR_CORRECTION'))
        OR public.is_super_admin()
        OR (
            employee_id != public.get_auth_employee_id()
            AND public.get_auth_user_role() IN ('BLOCK_MANAGER', 'DISTRICT_MANAGER', 'PROGRAMME_MANAGER', 'STATE_MANAGER')
            AND (
                employee_id IN (SELECT id FROM public.employees WHERE reporting_manager_id = public.get_auth_employee_id())
                OR employee_id IN (SELECT id FROM public.employees WHERE home_district_id = ANY(public.get_auth_user_district_ids()))
                OR (public.get_auth_user_role() = 'PROGRAMME_MANAGER' AND employee_id IN (
                    SELECT ep.employee_id FROM public.employee_project_mappings ep
                    WHERE ep.project_id = ANY(public.get_auth_user_project_ids()) AND ep.is_active = TRUE
                ))
            )
        )
    )
    WITH CHECK (
        (employee_id = public.get_auth_employee_id() AND approval_status IN ('DRAFT', 'SUBMITTED', 'CANCELLED'))
        OR public.is_super_admin()
        OR (
            employee_id != public.get_auth_employee_id()
            AND public.get_auth_user_role() IN ('BLOCK_MANAGER', 'DISTRICT_MANAGER', 'PROGRAMME_MANAGER', 'STATE_MANAGER')
        )
    );

DROP POLICY IF EXISTS "Work plans delete policy" ON public.work_plans;
CREATE POLICY "Work plans delete policy" ON public.work_plans
    FOR DELETE TO authenticated
    USING (
        public.is_super_admin()
        OR (employee_id = public.get_auth_employee_id() AND approval_status = 'DRAFT')
    );

DROP POLICY IF EXISTS "Planned activities select policy" ON public.planned_activities;
CREATE POLICY "Planned activities select policy" ON public.planned_activities
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.work_plans wp
            WHERE wp.id = planned_activities.work_plan_id
        )
    );

DROP POLICY IF EXISTS "Planned activities insert policy" ON public.planned_activities;
CREATE POLICY "Planned activities insert policy" ON public.planned_activities
    FOR INSERT TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.work_plans wp
            WHERE wp.id = planned_activities.work_plan_id
              AND (wp.employee_id = public.get_auth_employee_id() OR public.is_super_admin())
              AND wp.approval_status IN ('DRAFT', 'RETURNED_FOR_CORRECTION')
        )
    );

DROP POLICY IF EXISTS "Planned activities update policy" ON public.planned_activities;
CREATE POLICY "Planned activities update policy" ON public.planned_activities
    FOR UPDATE TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.work_plans wp
            WHERE wp.id = planned_activities.work_plan_id
              AND (wp.employee_id = public.get_auth_employee_id() OR public.is_super_admin())
              AND wp.approval_status IN ('DRAFT', 'RETURNED_FOR_CORRECTION')
        )
    );

DROP POLICY IF EXISTS "Planned activities delete policy" ON public.planned_activities;
CREATE POLICY "Planned activities delete policy" ON public.planned_activities
    FOR DELETE TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.work_plans wp
            WHERE wp.id = planned_activities.work_plan_id
              AND (wp.employee_id = public.get_auth_employee_id() OR public.is_super_admin())
              AND wp.approval_status IN ('DRAFT', 'RETURNED_FOR_CORRECTION')
        )
    );

DROP POLICY IF EXISTS "Task progress select policy" ON public.task_progress_updates;
CREATE POLICY "Task progress select policy" ON public.task_progress_updates
    FOR SELECT TO authenticated
    USING (
        employee_id = public.get_auth_employee_id()
        OR public.is_super_admin()
        OR public.is_mis_manager()
        OR EXISTS (
            SELECT 1 FROM public.assigned_tasks t
            WHERE t.id = task_progress_updates.task_id
              AND (t.employee_id = public.get_auth_employee_id() OR t.assigned_by_id = public.get_auth_employee_id())
        )
        OR (public.get_auth_user_role() IN ('BLOCK_MANAGER', 'DISTRICT_MANAGER', 'PROGRAMME_MANAGER', 'STATE_MANAGER') AND employee_id IN (
            SELECT id FROM public.employees WHERE reporting_manager_id = public.get_auth_employee_id()
        ))
    );

DROP POLICY IF EXISTS "Task progress insert policy" ON public.task_progress_updates;
CREATE POLICY "Task progress insert policy" ON public.task_progress_updates
    FOR INSERT TO authenticated
    WITH CHECK (
        employee_id = public.get_auth_employee_id()
        OR public.is_super_admin()
        OR EXISTS (
            SELECT 1 FROM public.assigned_tasks t
            WHERE t.id = task_progress_updates.task_id
              AND t.assigned_by_id = public.get_auth_employee_id()
        )
-- 19.4 ASSIGNED TASKS HARDENED RLS POLICIES (ANTI-SELF-COMPLETION APPROVAL)
DROP POLICY IF EXISTS "Tasks update assignee status or manager" ON public.assigned_tasks;
CREATE POLICY "Tasks update assignee status or manager" ON public.assigned_tasks
    FOR UPDATE TO authenticated
    USING (
        employee_id = public.get_auth_employee_id()
        OR assigned_by_id = public.get_auth_employee_id()
        OR public.is_super_admin()
        OR (public.get_auth_user_role() IN ('BLOCK_MANAGER', 'DISTRICT_MANAGER', 'PROGRAMME_MANAGER', 'STATE_MANAGER') AND employee_id IN (
            SELECT id FROM public.employees WHERE reporting_manager_id = public.get_auth_employee_id()
        ))
    )
    WITH CHECK (
        -- Assignee can progress or submit task for review, but CANNOT self-approve COMPLETED
        (
            employee_id = public.get_auth_employee_id()
            AND status IN ('IN_PROGRESS', 'ON_HOLD', 'SUBMITTED_FOR_REVIEW')
        )
        OR assigned_by_id = public.get_auth_employee_id()
        OR public.is_super_admin()
        OR (public.get_auth_user_role() IN ('BLOCK_MANAGER', 'DISTRICT_MANAGER', 'PROGRAMME_MANAGER', 'STATE_MANAGER') AND employee_id IN (
            SELECT id FROM public.employees WHERE reporting_manager_id = public.get_auth_employee_id()
        ))
    );

-- ============================================================================
-- 19.5 PHASE 7 REMEDIATION & SECURITY HARDENING
-- ============================================================================

-- SEC-07-01: Prevent task assignment to inactive employees
CREATE OR REPLACE FUNCTION public.fn_validate_assigned_task()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_active BOOLEAN;
BEGIN
    SELECT is_active INTO v_is_active
    FROM public.employees
    WHERE id = NEW.employee_id;

    IF v_is_active IS NULL THEN
        RAISE EXCEPTION 'Security Invariant Violation: Target assignee does not exist (employee_id: %).', NEW.employee_id
            USING ERRCODE = '23503';
    END IF;

    IF v_is_active = FALSE THEN
        RAISE EXCEPTION 'Security Invariant Violation: Tasks cannot be assigned to inactive or deactivated employees (employee_id: %).', NEW.employee_id
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_assigned_task ON public.assigned_tasks;
CREATE TRIGGER trg_validate_assigned_task
    BEFORE INSERT OR UPDATE OF employee_id ON public.assigned_tasks
    FOR EACH ROW EXECUTE FUNCTION public.fn_validate_assigned_task();

DROP POLICY IF EXISTS "Tasks insert managers" ON public.assigned_tasks;
CREATE POLICY "Tasks insert managers" ON public.assigned_tasks
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR (
            assigned_by_id = public.get_auth_employee_id()
            AND public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            AND EXISTS (
                SELECT 1 FROM public.employees target_e
                WHERE target_e.id = employee_id
                  AND target_e.is_active = TRUE
            )
            AND (
                employee_id IN (
                    SELECT id FROM public.employees 
                    WHERE reporting_manager_id = public.get_auth_employee_id() 
                      AND is_active = TRUE
                )
                OR (
                    public.get_auth_user_role() = 'DISTRICT_MANAGER'
                    AND employee_id IN (
                        SELECT id FROM public.employees 
                        WHERE home_district_id = ANY(public.get_auth_user_district_ids()) 
                          AND is_active = TRUE
                    )
                )
                OR (
                    public.get_auth_user_role() = 'BLOCK_MANAGER'
                    AND (
                        employee_id IN (
                            SELECT id FROM public.employees 
                            WHERE home_block_id = ANY(public.get_auth_user_block_ids()) 
                              AND is_active = TRUE
                        )
                        OR employee_id IN (
                            SELECT eg.employee_id FROM public.employee_geography_mappings eg
                            WHERE eg.block_id = ANY(public.get_auth_user_block_ids()) 
                              AND eg.is_active = TRUE
                        )
                    )
                )
                OR (
                    public.get_auth_user_role() = 'PROGRAMME_MANAGER'
                    AND employee_id IN (
                        SELECT ep.employee_id FROM public.employee_project_mappings ep
                        WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
                          AND ep.is_active = TRUE
                    )
                )
                OR (
                    public.get_auth_user_role() = 'STATE_MANAGER'
                )
            )
        )
    );

-- SEC-07-02: Enforce strict block-level work-plan isolation
DROP POLICY IF EXISTS "Work plans select policy" ON public.work_plans;
CREATE POLICY "Work plans select policy" ON public.work_plans
    FOR SELECT TO authenticated
    USING (
        employee_id = public.get_auth_employee_id()
        OR public.is_super_admin()
        OR public.is_mis_manager()
        OR (public.get_auth_user_role() = 'STATE_MANAGER')
        OR (public.get_auth_user_role() = 'PROGRAMME_MANAGER' AND employee_id IN (
            SELECT ep.employee_id FROM public.employee_project_mappings ep
            WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
              AND ep.is_active = TRUE
        ))
        OR (public.get_auth_user_role() = 'DISTRICT_MANAGER' AND (
            employee_id IN (SELECT id FROM public.employees WHERE reporting_manager_id = public.get_auth_employee_id())
            OR employee_id IN (SELECT id FROM public.employees WHERE home_district_id = ANY(public.get_auth_user_district_ids()))
            OR district_id = ANY(public.get_auth_user_district_ids())
        ))
        OR (public.get_auth_user_role() = 'BLOCK_MANAGER' AND (
            employee_id IN (SELECT id FROM public.employees WHERE reporting_manager_id = public.get_auth_employee_id())
            OR employee_id IN (
                SELECT id FROM public.employees 
                WHERE home_block_id = ANY(public.get_auth_user_block_ids())
                   OR id IN (
                       SELECT eg.employee_id FROM public.employee_geography_mappings eg
                       WHERE eg.block_id = ANY(public.get_auth_user_block_ids()) AND eg.is_active = TRUE
                   )
            )
            OR block_id = ANY(public.get_auth_user_block_ids())
        ))
    );

DROP POLICY IF EXISTS "Work plans update policy" ON public.work_plans;
CREATE POLICY "Work plans update policy" ON public.work_plans
    FOR UPDATE TO authenticated
    USING (
        (employee_id = public.get_auth_employee_id() AND approval_status IN ('DRAFT', 'RETURNED_FOR_CORRECTION'))
        OR public.is_super_admin()
        OR (
            employee_id != public.get_auth_employee_id()
            AND approval_status = 'SUBMITTED'
            AND (
                (public.get_auth_user_role() = 'STATE_MANAGER')
                OR (public.get_auth_user_role() = 'PROGRAMME_MANAGER' AND employee_id IN (
                    SELECT ep.employee_id FROM public.employee_project_mappings ep
                    WHERE ep.project_id = ANY(public.get_auth_user_project_ids()) AND ep.is_active = TRUE
                ))
                OR (public.get_auth_user_role() = 'DISTRICT_MANAGER' AND (
                    employee_id IN (SELECT id FROM public.employees WHERE reporting_manager_id = public.get_auth_employee_id())
                    OR employee_id IN (SELECT id FROM public.employees WHERE home_district_id = ANY(public.get_auth_user_district_ids()))
                    OR district_id = ANY(public.get_auth_user_district_ids())
                ))
                OR (public.get_auth_user_role() = 'BLOCK_MANAGER' AND (
                    employee_id IN (SELECT id FROM public.employees WHERE reporting_manager_id = public.get_auth_employee_id())
                    OR employee_id IN (
                        SELECT id FROM public.employees 
                        WHERE home_block_id = ANY(public.get_auth_user_block_ids())
                           OR id IN (
                               SELECT eg.employee_id FROM public.employee_geography_mappings eg
                               WHERE eg.block_id = ANY(public.get_auth_user_block_ids()) AND eg.is_active = TRUE
                           )
                    )
                    OR block_id = ANY(public.get_auth_user_block_ids())
                ))
            )
        )
    )
    WITH CHECK (
        (employee_id = public.get_auth_employee_id() AND approval_status IN ('DRAFT', 'SUBMITTED', 'CANCELLED'))
        OR public.is_super_admin()
        OR (
            employee_id != public.get_auth_employee_id()
            AND public.get_auth_user_role() IN ('BLOCK_MANAGER', 'DISTRICT_MANAGER', 'PROGRAMME_MANAGER', 'STATE_MANAGER')
            AND approval_status IN ('APPROVED', 'RETURNED_FOR_CORRECTION', 'REJECTED')
        )
    );

-- DAT-07-01: Approved work plan immutability trigger
CREATE OR REPLACE FUNCTION public.fn_protect_approved_work_plan()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF OLD.approval_status = 'APPROVED' THEN
        RAISE EXCEPTION 'Security Invariant Violation: Approved work plans are permanently immutable and cannot be updated (plan_id: %).', OLD.id
            USING ERRCODE = '23514';
    END IF;

    IF OLD.approval_status IN ('REJECTED', 'CANCELLED') AND NEW.approval_status NOT IN ('REJECTED', 'CANCELLED') THEN
        RAISE EXCEPTION 'Security Invariant Violation: Terminated work plans cannot be resurrected (plan_id: %).', OLD.id
            USING ERRCODE = '23514';
    END IF;

    IF NEW.approval_status = 'APPROVED' AND NEW.reviewed_by_id = NEW.employee_id THEN
        RAISE EXCEPTION 'Security Invariant Violation: Employees cannot approve their own work plans (employee_id: %).', NEW.employee_id
            USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_approved_work_plans ON public.work_plans;
CREATE TRIGGER trg_protect_approved_work_plans
    BEFORE UPDATE ON public.work_plans
    FOR EACH ROW EXECUTE FUNCTION public.fn_protect_approved_work_plan();

-- VAL-07-01: Enforce review remarks length constraint
ALTER TABLE public.work_plans DROP CONSTRAINT IF EXISTS chk_work_plans_review_remarks;
ALTER TABLE public.work_plans ADD CONSTRAINT chk_work_plans_review_remarks
    CHECK (
        approval_status NOT IN ('RETURNED_FOR_CORRECTION', 'REJECTED')
        OR (review_remarks IS NOT NULL AND length(trim(review_remarks)) >= 5)
    );

-- ============================================================================
-- PHASE 8 & PHASE 8.1: FIELD VISITS & TOUR MANAGEMENT REMEDIATION
-- ============================================================================

-- 1. Dual Approval Architecture for Tour Plans
ALTER TABLE public.tour_plans
    ADD COLUMN IF NOT EXISTS district_approved_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS district_approved_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS district_review_remarks TEXT,
    ADD COLUMN IF NOT EXISTS programme_approved_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS programme_approved_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS programme_review_remarks TEXT;

ALTER TABLE public.tour_plans DROP CONSTRAINT IF EXISTS tour_plans_approval_status_check;
ALTER TABLE public.tour_plans DROP CONSTRAINT IF EXISTS chk_tour_plans_approval_status;
ALTER TABLE public.tour_plans ADD CONSTRAINT chk_tour_plans_approval_status
    CHECK (approval_status IN (
        'DRAFT',
        'SUBMITTED',
        'PENDING_PROGRAMME_APPROVAL',
        'APPROVED',
        'REJECTED',
        'CANCELLED',
        'RETURNED_FOR_CORRECTION'
    ));

-- 2. Tour Plan Sequential Dual Approval Trigger Function
CREATE OR REPLACE FUNCTION public.fn_validate_tour_plan_approval()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_auth_role TEXT;
    v_auth_emp_id UUID;
    v_is_super BOOLEAN;
BEGIN
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();
    v_is_super := public.is_super_admin();

    IF NEW.approval_status = 'SUBMITTED' AND OLD.approval_status = 'RETURNED_FOR_CORRECTION' THEN
        NEW.district_approved_by_id := NULL;
        NEW.district_approved_at := NULL;
        NEW.programme_approved_by_id := NULL;
        NEW.programme_approved_at := NULL;
        NEW.approved_by_id := NULL;
        NEW.reviewed_at := NULL;
    END IF;

    IF NEW.approval_status = 'PENDING_PROGRAMME_APPROVAL' THEN
        IF NEW.estimated_budget <= 10000.00 THEN
            RAISE EXCEPTION 'Workflow Violation: Tour plans with budget <= ₹10,000 do not require dual approval.'
                USING ERRCODE = '23514';
        END IF;

        IF OLD.approval_status != 'SUBMITTED' AND NOT v_is_super THEN
            RAISE EXCEPTION 'Workflow Violation: Tier 1 approval can only be executed on SUBMITTED tour plans.'
                USING ERRCODE = '23514';
        END IF;

        IF NEW.district_approved_by_id IS NULL THEN
            NEW.district_approved_by_id := v_auth_emp_id;
        END IF;

        IF NEW.district_approved_by_id = NEW.employee_id THEN
            RAISE EXCEPTION 'Separation of Duties Violation: Employee cannot approve their own tour plan.'
                USING ERRCODE = '42501';
        END IF;

        IF NOT v_is_super AND v_auth_role NOT IN ('DISTRICT_MANAGER', 'STATE_MANAGER') THEN
            RAISE EXCEPTION 'Authorization Violation: Tier 1 approval for high budget tours requires District Manager or State Manager role.'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.district_approved_at IS NULL THEN
            NEW.district_approved_at := CURRENT_TIMESTAMP;
        END IF;

        IF NEW.review_remarks IS NOT NULL AND length(trim(NEW.review_remarks)) >= 5 THEN
            NEW.district_review_remarks := NEW.review_remarks;
        END IF;
    END IF;

    IF NEW.approval_status = 'APPROVED' THEN
        IF NEW.estimated_budget > 10000.00 THEN
            IF OLD.approval_status != 'PENDING_PROGRAMME_APPROVAL' AND NOT v_is_super THEN
                RAISE EXCEPTION 'High Budget Dual Approval Violation: Tour plan exceeding ₹10,000 must receive District Manager Tier 1 sign-off before final approval.'
                    USING ERRCODE = '23514';
            END IF;

            IF NEW.district_approved_by_id IS NULL THEN
                RAISE EXCEPTION 'High Budget Dual Approval Violation: Missing District Manager Tier 1 approval record.'
                    USING ERRCODE = '23514';
            END IF;

            IF NEW.programme_approved_by_id IS NULL THEN
                NEW.programme_approved_by_id := v_auth_emp_id;
            END IF;

            IF NEW.programme_approved_by_id IS NULL AND NOT v_is_super THEN
                RAISE EXCEPTION 'High Budget Dual Approval Violation: Missing Programme Manager Tier 2 approval record.'
                    USING ERRCODE = '23514';
            END IF;

            IF NOT v_is_super AND v_auth_role NOT IN ('PROGRAMME_MANAGER', 'STATE_MANAGER') THEN
                RAISE EXCEPTION 'Authorization Violation: Final Tier 2 approval for high budget tours requires Programme Manager or State Manager role.'
                    USING ERRCODE = '42501';
            END IF;

            IF NEW.programme_approved_by_id IS NOT NULL AND NEW.programme_approved_by_id = NEW.district_approved_by_id AND NOT v_is_super THEN
                RAISE EXCEPTION 'Governance Invariant Violation: High budget dual approvals must originate from distinct employee accounts (District Manager != Programme Manager).'
                    USING ERRCODE = '23514';
            END IF;

            IF NEW.programme_approved_by_id = NEW.employee_id THEN
                RAISE EXCEPTION 'Separation of Duties Violation: Submitting employee cannot approve their own tour plan.'
                    USING ERRCODE = '42501';
            END IF;

            IF NEW.programme_approved_at IS NULL THEN
                NEW.programme_approved_at := CURRENT_TIMESTAMP;
            END IF;

            NEW.approved_by_id := NEW.programme_approved_by_id;
            NEW.reviewed_at := NEW.programme_approved_at;
            IF NEW.programme_review_remarks IS NULL AND NEW.review_remarks IS NOT NULL THEN
                NEW.programme_review_remarks := NEW.review_remarks;
            END IF;
        ELSE
            IF NEW.approved_by_id IS NULL THEN
                NEW.approved_by_id := v_auth_emp_id;
            END IF;

            IF NEW.approved_by_id = NEW.employee_id THEN
                RAISE EXCEPTION 'Separation of Duties Violation: Employee cannot approve their own tour plan.'
                    USING ERRCODE = '42501';
            END IF;

            IF NOT v_is_super AND v_auth_role NOT IN ('BLOCK_MANAGER', 'DISTRICT_MANAGER', 'PROGRAMME_MANAGER', 'STATE_MANAGER') THEN
                RAISE EXCEPTION 'Authorization Violation: You do not possess approval authority for tour plans.'
                    USING ERRCODE = '42501';
            END IF;

            IF NEW.reviewed_at IS NULL THEN
                NEW.reviewed_at := CURRENT_TIMESTAMP;
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_tour_plan_approval ON public.tour_plans;
CREATE TRIGGER trg_validate_tour_plan_approval
    BEFORE UPDATE OF approval_status, estimated_budget, district_approved_by_id, programme_approved_by_id
    ON public.tour_plans
    FOR EACH ROW EXECUTE FUNCTION public.fn_validate_tour_plan_approval();

-- 3. Tour Report Expense Validation Trigger Function
CREATE OR REPLACE FUNCTION public.fn_validate_tour_report_expenses()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_item JSONB;
    v_item_cat TEXT;
    v_item_amount NUMERIC;
    v_sum NUMERIC(10, 2) := 0.00;
    v_count INT := 0;
BEGIN
    IF NEW.total_expenses_claimed IS NULL OR NEW.total_expenses_claimed < 0 THEN
        RAISE EXCEPTION 'Expense Validation Violation: total_expenses_claimed must be a non-negative numeric value.'
            USING ERRCODE = '23514';
    END IF;

    IF NEW.expense_breakdown IS NOT NULL THEN
        IF jsonb_typeof(NEW.expense_breakdown) != 'array' THEN
            RAISE EXCEPTION 'Expense Validation Violation: expense_breakdown must be a valid JSON array of expense items.'
                USING ERRCODE = '23514';
        END IF;

        FOR v_item IN SELECT * FROM jsonb_array_elements(NEW.expense_breakdown)
        LOOP
            v_count := v_count + 1;

            v_item_cat := v_item->>'category';
            IF v_item_cat IS NULL OR v_item_cat NOT IN ('TRAVEL', 'LODGING', 'FOOD', 'INCIDENTAL', 'OTHER') THEN
                RAISE EXCEPTION 'Expense Validation Violation: Item % has invalid category "%". Allowed categories: TRAVEL, LODGING, FOOD, INCIDENTAL, OTHER.',
                    v_count, COALESCE(v_item_cat, 'NULL')
                    USING ERRCODE = '23514';
            END IF;

            IF v_item->>'amount' IS NULL THEN
                RAISE EXCEPTION 'Expense Validation Violation: Item % is missing mandatory amount.', v_count
                    USING ERRCODE = '23514';
            END IF;

            BEGIN
                v_item_amount := (v_item->>'amount')::NUMERIC;
            EXCEPTION WHEN OTHERS THEN
                RAISE EXCEPTION 'Expense Validation Violation: Item % contains non-numeric amount: %',
                    v_count, v_item->>'amount'
                    USING ERRCODE = '23514';
            END;

            IF v_item_amount < 0 THEN
                RAISE EXCEPTION 'Expense Validation Violation: Item % contains negative amount: %',
                    v_count, v_item_amount
                    USING ERRCODE = '23514';
            END IF;

            v_sum := v_sum + ROUND(v_item_amount, 2);
        END LOOP;
    END IF;

    IF v_count > 0 THEN
        IF ROUND(NEW.total_expenses_claimed, 2) != ROUND(v_sum, 2) THEN
            RAISE EXCEPTION 'Expense Reconciliation Violation: Claimed total (₹%) does not match sum of itemized expenses (₹%).',
                NEW.total_expenses_claimed, v_sum
                USING ERRCODE = '23514';
        END IF;
    ELSE
        IF ROUND(NEW.total_expenses_claimed, 2) > 0 THEN
            RAISE EXCEPTION 'Expense Reconciliation Violation: Non-zero expense claim (₹%) requires itemized expense breakdown.',
                NEW.total_expenses_claimed
                USING ERRCODE = '23514';
        END IF;
    END IF;

    IF ROUND(NEW.total_expenses_claimed, 2) > 500.00 THEN
        IF NEW.expense_receipt_storage_path IS NULL OR trim(NEW.expense_receipt_storage_path) = '' THEN
            RAISE EXCEPTION 'Expense Policy Violation: Travel claims exceeding ₹500 mandate photo evidence of bills/receipts (Workflow 4).'
                USING ERRCODE = '23514';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_tour_report_expenses ON public.tour_reports;
CREATE TRIGGER trg_validate_tour_report_expenses
    BEFORE INSERT OR UPDATE OF total_expenses_claimed, expense_breakdown, expense_receipt_storage_path
    ON public.tour_reports
    FOR EACH ROW EXECUTE FUNCTION public.fn_validate_tour_report_expenses();

-- 4. Database-Level Immutability on Approved Records
CREATE OR REPLACE FUNCTION public.fn_protect_approved_tour_records()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF OLD.approval_status = 'APPROVED' THEN
        RAISE EXCEPTION 'Security Invariant Violation: Approved records are permanently immutable and cannot be updated or altered (record_id: %).', OLD.id
            USING ERRCODE = '23514';
    END IF;

    IF OLD.approval_status IN ('REJECTED', 'CANCELLED') AND NEW.approval_status NOT IN ('REJECTED', 'CANCELLED') THEN
        RAISE EXCEPTION 'Security Invariant Violation: Terminated or rejected records cannot be resurrected (record_id: %).', OLD.id
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_approved_field_visits ON public.field_visits;
CREATE TRIGGER trg_protect_approved_field_visits
    BEFORE UPDATE ON public.field_visits
    FOR EACH ROW EXECUTE FUNCTION public.fn_protect_approved_tour_records();

DROP TRIGGER IF EXISTS trg_protect_approved_tour_plans ON public.tour_plans;
CREATE TRIGGER trg_protect_approved_tour_plans
    BEFORE UPDATE ON public.tour_plans
    FOR EACH ROW EXECUTE FUNCTION public.fn_protect_approved_tour_records();

DROP TRIGGER IF EXISTS trg_protect_approved_tour_reports ON public.tour_reports;
CREATE TRIGGER trg_protect_approved_tour_reports
    BEFORE UPDATE ON public.tour_reports
    FOR EACH ROW EXECUTE FUNCTION public.fn_protect_approved_tour_records();

-- 5. Duplicate Prevention & Tour Linkage
CREATE UNIQUE INDEX IF NOT EXISTS uq_field_visit_emp_date_institution
    ON public.field_visits (employee_id, visit_date, community_institution_id)
    WHERE approval_status IN ('SUBMITTED', 'APPROVED') AND community_institution_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_field_visit_emp_date_freetext
    ON public.field_visits (employee_id, visit_date, lower(trim(location_name)))
    WHERE approval_status IN ('SUBMITTED', 'APPROVED') AND village_id IS NULL AND location_name IS NOT NULL AND trim(location_name) != '';

CREATE OR REPLACE FUNCTION public.fn_prevent_duplicate_field_visit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_duplicate_visit_id UUID;
    v_tour_report_id UUID;
    v_linked_report RECORD;
BEGIN
    IF NEW.community_institution_id IS NOT NULL AND NEW.approval_status IN ('SUBMITTED', 'APPROVED') THEN
        SELECT id INTO v_duplicate_visit_id
        FROM public.field_visits
        WHERE employee_id = NEW.employee_id
          AND visit_date = NEW.visit_date
          AND community_institution_id = NEW.community_institution_id
          AND id != COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::UUID)
          AND approval_status IN ('SUBMITTED', 'APPROVED')
        LIMIT 1;

        IF v_duplicate_visit_id IS NOT NULL THEN
            RAISE EXCEPTION 'Duplicate visit: A field visit for this community institution on % is already recorded (visit_id: %).',
                NEW.visit_date, v_duplicate_visit_id
                USING ERRCODE = '23505';
        END IF;
    END IF;

    IF NEW.village_id IS NULL AND NEW.location_name IS NOT NULL AND trim(NEW.location_name) != '' AND NEW.approval_status IN ('SUBMITTED', 'APPROVED') THEN
        SELECT id INTO v_duplicate_visit_id
        FROM public.field_visits
        WHERE employee_id = NEW.employee_id
          AND visit_date = NEW.visit_date
          AND village_id IS NULL
          AND lower(trim(location_name)) = lower(trim(NEW.location_name))
          AND id != COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::UUID)
          AND approval_status IN ('SUBMITTED', 'APPROVED')
        LIMIT 1;

        IF v_duplicate_visit_id IS NOT NULL THEN
            RAISE EXCEPTION 'Duplicate visit: A field visit for location "%" on % is already recorded (visit_id: %).',
                trim(NEW.location_name), NEW.visit_date, v_duplicate_visit_id
                USING ERRCODE = '23505';
        END IF;
    END IF;

    IF NEW.approval_status IN ('SUBMITTED', 'APPROVED') THEN
        IF NEW.tour_report_id IS NOT NULL THEN
            SELECT id, employee_id, actual_start_date, actual_end_date, approval_status
            INTO v_linked_report
            FROM public.tour_reports
            WHERE id = NEW.tour_report_id;

            IF v_linked_report.id IS NULL THEN
                RAISE EXCEPTION 'Invalid Tour Link: Referenced tour report % does not exist.', NEW.tour_report_id
                    USING ERRCODE = '23503';
            END IF;

            IF v_linked_report.employee_id != NEW.employee_id THEN
                RAISE EXCEPTION 'Invalid Tour Link: Referenced tour report belongs to a different employee.'
                    USING ERRCODE = '42501';
            END IF;

            IF v_linked_report.approval_status != 'APPROVED' THEN
                RAISE EXCEPTION 'Invalid Tour Link: Tour report % is not yet APPROVED (current status: %).',
                    NEW.tour_report_id, v_linked_report.approval_status
                    USING ERRCODE = '23514';
            END IF;

            IF NEW.visit_date < v_linked_report.actual_start_date OR NEW.visit_date > v_linked_report.actual_end_date THEN
                RAISE EXCEPTION 'Invalid Tour Link: Visit date % is outside the approved tour period (% to %).',
                    NEW.visit_date, v_linked_report.actual_start_date, v_linked_report.actual_end_date
                    USING ERRCODE = '23514';
            END IF;
        ELSE
            SELECT id INTO v_tour_report_id
            FROM public.tour_reports
            WHERE employee_id = NEW.employee_id
              AND actual_start_date IS NOT NULL
              AND actual_end_date IS NOT NULL
              AND NEW.visit_date BETWEEN actual_start_date AND actual_end_date
              AND approval_status = 'APPROVED'
            LIMIT 1;

            IF v_tour_report_id IS NOT NULL THEN
                RAISE EXCEPTION 'Cross-workflow conflict: Date % is already covered by approved Tour Report % for this employee. Link the visit via tour_report_id if conducted during the tour.',
                    NEW.visit_date, v_tour_report_id
                    USING ERRCODE = '23505';
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_duplicate_field_visit ON public.field_visits;
CREATE TRIGGER trg_prevent_duplicate_field_visit
    BEFORE INSERT OR UPDATE OF visit_date, village_id, community_institution_id, location_name, tour_report_id, approval_status
    ON public.field_visits
    FOR EACH ROW EXECUTE FUNCTION public.fn_prevent_duplicate_field_visit();

-- 6. Storage Schema & Object RLS Policies
CREATE SCHEMA IF NOT EXISTS storage;

CREATE TABLE IF NOT EXISTS storage.buckets (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    owner UUID,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    public BOOLEAN DEFAULT FALSE,
    avif_autodetection BOOLEAN DEFAULT FALSE,
    file_size_limit BIGINT,
    allowed_mime_types TEXT[]
);

CREATE TABLE IF NOT EXISTS storage.objects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket_id TEXT REFERENCES storage.buckets(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    owner UUID,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    last_accessed_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    metadata JSONB,
    path_tokens TEXT[] GENERATED ALWAYS AS (string_to_array(name, '/')) STORED
);

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES 
    ('receipts', 'receipts', false, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
    ('evidence_photos', 'evidence_photos', false, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 10485760;

ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Storage objects select policy" ON storage.objects;
CREATE POLICY "Storage objects select policy" ON storage.objects
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR public.is_mis_manager()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR name LIKE '%' || public.get_auth_employee_id() || '%'
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.home_district_id = ANY(public.get_auth_user_district_ids())
                  AND storage.objects.name LIKE '%' || e.id || '%'
            )
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_block_id = ANY(public.get_auth_user_block_ids()))
                  AND storage.objects.name LIKE '%' || e.id || '%'
            )
        )
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employee_project_mappings ep
                WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
                  AND storage.objects.name LIKE '%' || ep.employee_id || '%'
            )
        )
    );

DROP POLICY IF EXISTS "Storage objects insert policy" ON storage.objects;
CREATE POLICY "Storage objects insert policy" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id IN ('receipts', 'evidence_photos')
        AND (
            public.is_super_admin()
            OR name LIKE '%' || public.get_auth_employee_id() || '%'
        )
    );

DROP POLICY IF EXISTS "Storage objects update policy" ON storage.objects;
CREATE POLICY "Storage objects update policy" ON storage.objects
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR (
            bucket_id IN ('receipts', 'evidence_photos')
            AND name LIKE '%' || public.get_auth_employee_id() || '%'
        )
    );

DROP POLICY IF EXISTS "Storage objects delete policy" ON storage.objects;
CREATE POLICY "Storage objects delete policy" ON storage.objects
    FOR DELETE TO authenticated
    USING (
        public.is_super_admin()
        OR (
            bucket_id IN ('receipts', 'evidence_photos')
            AND name LIKE '%' || public.get_auth_employee_id() || '%'
        )
    );

-- Storage Grants for App Roles
GRANT USAGE ON SCHEMA storage TO authenticated, anon, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA storage TO authenticated, anon, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA storage TO authenticated, anon, service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA storage TO authenticated, anon, service_role;

-- ----------------------------------------------------------------------------
-- LEAVE MANAGEMENT ENGINE & ATOMIC LEDGER
-- ----------------------------------------------------------------------------

ALTER TABLE public.leave_types
    ADD COLUMN IF NOT EXISTS description TEXT,
    ADD COLUMN IF NOT EXISTS max_consecutive_days INT DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS allow_half_day BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS allow_negative_balance BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS requires_approval BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS color_code TEXT DEFAULT '#3B82F6';

INSERT INTO public.leave_types (id, code, name, annual_quota, carry_forward_allowed, allow_half_day, allow_negative_balance, color_code, description)
VALUES
    ('f0000001-0000-0000-0000-000000000001', 'CL', 'Casual Leave', 12, FALSE, TRUE, FALSE, '#10B981', 'Annual casual leave for personal commitments'),
    ('f0000001-0000-0000-0000-000000000002', 'SL', 'Sick Leave', 10, FALSE, TRUE, FALSE, '#F59E0B', 'Medical illness or health recovery leave'),
    ('f0000001-0000-0000-0000-000000000003', 'EL', 'Earned Leave', 18, TRUE, FALSE, FALSE, '#3B82F6', 'Privilege leave accrued for long service'),
    ('f0000001-0000-0000-0000-000000000004', 'COMP_OFF', 'Compensatory Off', 0, FALSE, TRUE, FALSE, '#8B5CF6', 'Compensatory off earned for working on weekends/holidays'),
    ('f0000001-0000-0000-0000-000000000005', 'LWP', 'Leave Without Pay', 0, FALSE, TRUE, TRUE, '#64748B', 'Unpaid leave when other quotas are exhausted')
ON CONFLICT (code) DO UPDATE SET
    annual_quota = EXCLUDED.annual_quota,
    carry_forward_allowed = EXCLUDED.carry_forward_allowed,
    allow_half_day = EXCLUDED.allow_half_day,
    allow_negative_balance = EXCLUDED.allow_negative_balance,
    color_code = EXCLUDED.color_code,
    description = EXCLUDED.description;

ALTER TABLE public.leave_requests
    ADD COLUMN IF NOT EXISTS is_half_day BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS half_day_session TEXT,
    ADD COLUMN IF NOT EXISTS is_regularisation BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS regularisation_reason TEXT;

ALTER TABLE public.leave_requests DROP CONSTRAINT IF EXISTS chk_leave_requests_half_day_session;
ALTER TABLE public.leave_requests ADD CONSTRAINT chk_leave_requests_half_day_session
    CHECK (half_day_session IS NULL OR half_day_session IN ('FIRST_HALF', 'SECOND_HALF'));

ALTER TABLE public.leave_requests DROP CONSTRAINT IF EXISTS chk_leave_requests_half_day_consistency;
ALTER TABLE public.leave_requests ADD CONSTRAINT chk_leave_requests_half_day_consistency
    CHECK (NOT is_half_day OR (start_date = end_date AND total_days = 0.5 AND half_day_session IS NOT NULL));

ALTER TABLE public.leave_requests DROP CONSTRAINT IF EXISTS leave_requests_approval_status_check;
ALTER TABLE public.leave_requests DROP CONSTRAINT IF EXISTS chk_leave_requests_approval_status;
ALTER TABLE public.leave_requests ADD CONSTRAINT chk_leave_requests_approval_status
    CHECK (approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED', 'REGULARISED'));

ALTER TABLE public.leave_requests DROP CONSTRAINT IF EXISTS chk_leave_requests_rejection_reason;
ALTER TABLE public.leave_requests ADD CONSTRAINT chk_leave_requests_rejection_reason
    CHECK (approval_status != 'REJECTED' OR (rejection_reason IS NOT NULL AND length(trim(rejection_reason)) >= 5));

ALTER TABLE public.leave_ledger DROP CONSTRAINT IF EXISTS chk_leave_ledger_balance_nonnegative;

CREATE OR REPLACE FUNCTION public.fn_prevent_conflicting_leave_requests()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_conflicting_id UUID;
    v_conflicting_start DATE;
    v_conflicting_end DATE;
BEGIN
    IF NEW.approval_status IN ('SUBMITTED', 'APPROVED', 'REGULARISED') THEN
        IF NEW.is_half_day THEN
            SELECT id, start_date, end_date
            INTO v_conflicting_id, v_conflicting_start, v_conflicting_end
            FROM public.leave_requests
            WHERE employee_id = NEW.employee_id
              AND id != COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::UUID)
              AND approval_status IN ('SUBMITTED', 'APPROVED', 'REGULARISED')
              AND NEW.start_date <= end_date
              AND NEW.end_date >= start_date
              AND (
                  is_half_day IS FALSE 
                  OR half_day_session = NEW.half_day_session
              )
            LIMIT 1;
        ELSE
            SELECT id, start_date, end_date
            INTO v_conflicting_id, v_conflicting_start, v_conflicting_end
            FROM public.leave_requests
            WHERE employee_id = NEW.employee_id
              AND id != COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::UUID)
              AND approval_status IN ('SUBMITTED', 'APPROVED', 'REGULARISED')
              AND NEW.start_date <= end_date
              AND NEW.end_date >= start_date
            LIMIT 1;
        END IF;

        IF v_conflicting_id IS NOT NULL THEN
            RAISE EXCEPTION 'Conflicting leave request: An active leave request already covers % to % (request_id: %).',
                v_conflicting_start, v_conflicting_end, v_conflicting_id
                USING ERRCODE = '23505';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_conflicting_leave_requests ON public.leave_requests;
CREATE TRIGGER trg_prevent_conflicting_leave_requests
    BEFORE INSERT OR UPDATE OF start_date, end_date, approval_status, is_half_day, half_day_session
    ON public.leave_requests
    FOR EACH ROW EXECUTE FUNCTION public.fn_prevent_conflicting_leave_requests();

CREATE OR REPLACE FUNCTION public.fn_process_leave_ledger_transaction()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_auth_emp_id UUID;
    v_auth_role TEXT;
    v_is_super BOOLEAN;
    v_current_balance NUMERIC(6, 2) := 0.00;
    v_allow_negative BOOLEAN := FALSE;
    v_new_balance NUMERIC(6, 2) := 0.00;
    v_existing_debit_id UUID;
BEGIN
    v_auth_emp_id := public.get_auth_employee_id();
    v_auth_role := public.get_auth_user_role();
    v_is_super := public.is_super_admin();

    IF OLD.approval_status != NEW.approval_status AND NEW.approval_status IN ('APPROVED', 'REGULARISED') THEN
        IF NEW.approved_by_id IS NULL THEN
            NEW.approved_by_id := v_auth_emp_id;
        END IF;

        IF NEW.approved_by_id = NEW.employee_id AND NOT v_is_super THEN
            RAISE EXCEPTION 'Separation of Duties Violation: You cannot approve your own leave request.'
                USING ERRCODE = '42501';
        END IF;

        IF NOT v_is_super AND v_auth_role NOT IN ('BLOCK_MANAGER', 'DISTRICT_MANAGER', 'PROGRAMME_MANAGER', 'STATE_MANAGER') THEN
            RAISE EXCEPTION 'Authorization Violation: You do not possess approval authority for leave requests.'
                USING ERRCODE = '42501';
        END IF;

        SELECT COALESCE(SUM(CASE WHEN transaction_type IN ('ALLOCATION', 'CREDIT') THEN days ELSE -days END), 0.00)
        INTO v_current_balance
        FROM public.leave_ledger
        WHERE employee_id = NEW.employee_id AND leave_type_id = NEW.leave_type_id;

        SELECT allow_negative_balance INTO v_allow_negative
        FROM public.leave_types
        WHERE id = NEW.leave_type_id;

        IF NOT COALESCE(v_allow_negative, FALSE) AND v_current_balance < NEW.total_days THEN
            RAISE EXCEPTION 'Insufficient leave balance: Available balance is % days, but % days were requested.',
                v_current_balance, NEW.total_days
                USING ERRCODE = '23514';
        END IF;

        v_new_balance := v_current_balance - NEW.total_days;

        INSERT INTO public.leave_ledger (
            employee_id,
            leave_type_id,
            transaction_type,
            days,
            balance_after,
            reference_id,
            notes,
            created_by
        ) VALUES (
            NEW.employee_id,
            NEW.leave_type_id,
            'DEBIT',
            NEW.total_days,
            v_new_balance,
            NEW.id,
            CASE WHEN NEW.approval_status = 'REGULARISED' THEN 'Leave regularisation approved deduction' ELSE 'Approved leave deduction' END,
            auth.uid()
        );

        NEW.reviewed_at := CURRENT_TIMESTAMP;
    END IF;

    IF OLD.approval_status IN ('APPROVED', 'REGULARISED') AND NEW.approval_status = 'CANCELLED' THEN
        SELECT id INTO v_existing_debit_id
        FROM public.leave_ledger
        WHERE reference_id = NEW.id AND transaction_type = 'DEBIT'
        LIMIT 1;

        IF v_existing_debit_id IS NOT NULL THEN
            SELECT COALESCE(SUM(CASE WHEN transaction_type IN ('ALLOCATION', 'CREDIT') THEN days ELSE -days END), 0.00)
            INTO v_current_balance
            FROM public.leave_ledger
            WHERE employee_id = NEW.employee_id AND leave_type_id = NEW.leave_type_id;

            v_new_balance := v_current_balance + NEW.total_days;

            INSERT INTO public.leave_ledger (
                employee_id,
                leave_type_id,
                transaction_type,
                days,
                balance_after,
                reference_id,
                notes,
                created_by
            ) VALUES (
                NEW.employee_id,
                NEW.leave_type_id,
                'CREDIT',
                NEW.total_days,
                v_new_balance,
                NEW.id,
                'Cancellation credit reversal for approved leave request',
                auth.uid()
            );
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_process_leave_ledger_transaction ON public.leave_requests;
CREATE TRIGGER trg_process_leave_ledger_transaction
    BEFORE UPDATE OF approval_status
    ON public.leave_requests
    FOR EACH ROW EXECUTE FUNCTION public.fn_process_leave_ledger_transaction();

CREATE OR REPLACE FUNCTION public.fn_protect_approved_leave_records()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF OLD.approval_status IN ('APPROVED', 'REGULARISED') THEN
        IF NEW.approval_status = 'CANCELLED' THEN
            RETURN NEW;
        END IF;

        IF NEW.start_date != OLD.start_date
           OR NEW.end_date != OLD.end_date
           OR NEW.total_days != OLD.total_days
           OR NEW.leave_type_id != OLD.leave_type_id
           OR NEW.employee_id != OLD.employee_id THEN
            RAISE EXCEPTION 'Security Invariant Violation: Approved leave records cannot be altered or modified (record_id: %).', OLD.id
                USING ERRCODE = '23514';
        END IF;
    END IF;

    IF OLD.approval_status IN ('CANCELLED', 'REJECTED') AND NEW.approval_status NOT IN ('CANCELLED', 'REJECTED') THEN
        RAISE EXCEPTION 'Security Invariant Violation: Terminated or rejected leave requests cannot be resurrected (record_id: %).', OLD.id
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_approved_leave_records ON public.leave_requests;
CREATE TRIGGER trg_protect_approved_leave_records
    BEFORE UPDATE ON public.leave_requests
    FOR EACH ROW EXECUTE FUNCTION public.fn_protect_approved_leave_records();

CREATE OR REPLACE FUNCTION public.fn_protect_leave_ledger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RAISE EXCEPTION 'Security Invariant Violation: Leave ledger entries are immutable financial audit records and cannot be updated or deleted.'
        USING ERRCODE = '23514';
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_leave_ledger ON public.leave_ledger;
CREATE TRIGGER trg_protect_leave_ledger
    BEFORE UPDATE OR DELETE ON public.leave_ledger
    FOR EACH ROW EXECUTE FUNCTION public.fn_protect_leave_ledger();

CREATE OR REPLACE FUNCTION public.fn_get_employee_leave_balances(p_employee_id UUID)
RETURNS TABLE (
    leave_type_id UUID,
    leave_code TEXT,
    leave_name TEXT,
    annual_quota INT,
    allocated_days NUMERIC,
    debited_days NUMERIC,
    credited_days NUMERIC,
    available_balance NUMERIC,
    color_code TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT 
        lt.id AS leave_type_id,
        lt.code AS leave_code,
        lt.name AS leave_name,
        lt.annual_quota,
        COALESCE(SUM(CASE WHEN ll.transaction_type = 'ALLOCATION' THEN ll.days ELSE 0 END), 0.0) AS allocated_days,
        COALESCE(SUM(CASE WHEN ll.transaction_type = 'DEBIT' THEN ll.days ELSE 0 END), 0.0) AS debited_days,
        COALESCE(SUM(CASE WHEN ll.transaction_type = 'CREDIT' THEN ll.days ELSE 0 END), 0.0) AS credited_days,
        COALESCE(SUM(CASE WHEN ll.transaction_type IN ('ALLOCATION', 'CREDIT') THEN ll.days ELSE -ll.days END), 0.0) AS available_balance,
        lt.color_code
    FROM public.leave_types lt
    LEFT JOIN public.leave_ledger ll ON ll.leave_type_id = lt.id AND ll.employee_id = p_employee_id
    WHERE lt.is_active = TRUE
    GROUP BY lt.id, lt.code, lt.name, lt.annual_quota, lt.color_code
    ORDER BY lt.code ASC;
$$;

-- ============================================================================
-- Migration: 20261107000001_phase10_training_and_performance_management.sql
-- Description: Phase 10 - Training, KRA/Performance & Employee Self-Assessment
--
-- Implements:
-- 1. Training Module Enhancements:
--    - Trainings table expansion (duration, outcomes, certificate_template_url)
--    - Training Needs table (identification, priority, justification, fulfillment)
--    - Training Nominations & Participations completion tracking and certificate vault
-- 2. Performance & KRA Management Module:
--    - Performance Reporting Periods (Quarterly, Half-Yearly, Annual)
--    - Employee KRA Assignments & Measurable Targets
--    - Performance Reviews with strictly distinct Self-Assessment & Manager Reviews
--    - Itemized KRA Review Items (Achievements & Evaluative Comments)
--    - Immutable Performance Review History Tracking
-- 3. Security, Confidentiality & Integrity Invariants:
--    - Separation of duties (Anti-self-review & Anti-self-scoring)
--    - Permanent immutability on locked performance records
--    - Tier 4 Confidentiality RLS policies (Strict employee-manager isolation)
--    - Storage bucket configuration for training certificates and completion proofs
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. CAPACITY BUILDING & TRAINING MODULE SCHEMA EXPANSION
-- ----------------------------------------------------------------------------

-- 1.1 Trainings Table Expansion
ALTER TABLE public.trainings
    ADD COLUMN IF NOT EXISTS duration_hours NUMERIC(5, 1) DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS duration_days NUMERIC(4, 1) DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS outcomes TEXT DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS certificate_template_url TEXT DEFAULT NULL;

-- 1.2 Training Participations Expansion
ALTER TABLE public.training_participations
    ADD COLUMN IF NOT EXISTS completion_status TEXT NOT NULL DEFAULT 'PENDING',
    ADD COLUMN IF NOT EXISTS outcomes_achieved TEXT DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ DEFAULT NULL;

ALTER TABLE public.training_participations DROP CONSTRAINT IF EXISTS chk_training_participations_completion_status;
ALTER TABLE public.training_participations ADD CONSTRAINT chk_training_participations_completion_status
    CHECK (completion_status IN ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'NOT_COMPLETED'));

-- 1.3 Training Needs Identification Table
CREATE TABLE IF NOT EXISTS public.training_needs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
    identified_by_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    skill_gap_or_topic TEXT NOT NULL,
    justification TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    proposed_timeline TEXT,
    status TEXT NOT NULL DEFAULT 'IDENTIFIED' CHECK (status IN ('IDENTIFIED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'FULFILLED')),
    reviewed_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    review_remarks TEXT,
    fulfilled_training_id UUID REFERENCES public.trainings(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE public.training_needs ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_training_needs ON public.training_needs;
CREATE TRIGGER trg_set_updated_at_training_needs
    BEFORE UPDATE ON public.training_needs
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


-- ----------------------------------------------------------------------------
-- 2. KRA & PERFORMANCE MANAGEMENT MODULE SCHEMA
-- ----------------------------------------------------------------------------

-- 2.1 Performance Reporting Periods Master
CREATE TABLE IF NOT EXISTS public.performance_periods (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    period_name TEXT NOT NULL UNIQUE,
    period_type TEXT NOT NULL DEFAULT 'QUARTERLY' CHECK (period_type IN ('QUARTERLY', 'HALF_YEARLY', 'ANNUAL')),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'SELF_ASSESSMENT_ACTIVE', 'MANAGER_REVIEW_ACTIVE', 'LOCKED', 'CLOSED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_performance_period_dates CHECK (start_date <= end_date)
);

ALTER TABLE public.performance_periods ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_performance_periods ON public.performance_periods;
CREATE TRIGGER trg_set_updated_at_performance_periods
    BEFORE UPDATE ON public.performance_periods
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

-- 2.2 Key Result Areas (KRAs) & Measurable Targets
CREATE TABLE IF NOT EXISTS public.employee_kras (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
    assigned_by_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    period_id UUID NOT NULL REFERENCES public.performance_periods(id) ON DELETE RESTRICT,
    kra_title TEXT NOT NULL,
    description TEXT,
    target_metric TEXT NOT NULL,
    weightage NUMERIC(5, 2) DEFAULT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE public.employee_kras ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_employee_kras ON public.employee_kras;
CREATE TRIGGER trg_set_updated_at_employee_kras
    BEFORE UPDATE ON public.employee_kras
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

-- 2.3 Performance Reviews & Appraisals
CREATE TABLE IF NOT EXISTS public.performance_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
    period_id UUID NOT NULL REFERENCES public.performance_periods(id) ON DELETE RESTRICT,
    reviewer_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'SELF_ASSESSMENT_SUBMITTED', 'MANAGER_REVIEWED', 'COMPLETED', 'LOCKED')),
    
    -- Employee Self-Assessment Section (Strictly distinct)
    self_assessment_submitted_at TIMESTAMPTZ,
    self_achievements_summary TEXT,
    self_assessment_comments TEXT,
    self_rating TEXT,
    
    -- Manager Assessment & Review Section (Strictly distinct)
    manager_reviewed_at TIMESTAMPTZ,
    manager_review_comments TEXT,
    manager_rating TEXT,
    
    -- Locking & Immutability
    locked_at TIMESTAMPTZ,
    locked_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_employee_period_review UNIQUE (employee_id, period_id)
);

ALTER TABLE public.performance_reviews ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_performance_reviews ON public.performance_reviews;
CREATE TRIGGER trg_set_updated_at_performance_reviews
    BEFORE UPDATE ON public.performance_reviews
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

-- 2.4 Itemized KRA Achievements & Review Details
CREATE TABLE IF NOT EXISTS public.kra_review_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    performance_review_id UUID NOT NULL REFERENCES public.performance_reviews(id) ON DELETE CASCADE,
    kra_id UUID NOT NULL REFERENCES public.employee_kras(id) ON DELETE RESTRICT,
    employee_achievement TEXT,
    employee_self_remarks TEXT,
    manager_assessment TEXT,
    manager_remarks TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_review_kra_item UNIQUE (performance_review_id, kra_id)
);

ALTER TABLE public.kra_review_items ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_kra_review_items ON public.kra_review_items;
CREATE TRIGGER trg_set_updated_at_kra_review_items
    BEFORE UPDATE ON public.kra_review_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

-- 2.5 Historical Performance Trail
CREATE TABLE IF NOT EXISTS public.performance_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    review_id UUID NOT NULL REFERENCES public.performance_reviews(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
    period_id UUID NOT NULL REFERENCES public.performance_periods(id) ON DELETE RESTRICT,
    action TEXT NOT NULL,
    previous_status TEXT,
    new_status TEXT NOT NULL,
    performed_by_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE public.performance_history ENABLE ROW LEVEL SECURITY;


-- ----------------------------------------------------------------------------
-- 3. TRIGGERS: INTEGRITY, SEPARATION OF DUTIES & IMMUTABILITY
-- ----------------------------------------------------------------------------

-- 3.1 Separation of Duties & Review Invariants
CREATE OR REPLACE FUNCTION public.fn_enforce_performance_review_separation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_auth_emp_id UUID;
    v_is_super BOOLEAN;
BEGIN
    v_auth_emp_id := public.get_auth_employee_id();
    v_is_super := public.is_super_admin();

    -- Anti-Self-Review: Employee cannot review their own performance
    IF NEW.status IN ('MANAGER_REVIEWED', 'COMPLETED', 'LOCKED') THEN
        IF (NEW.reviewer_id = NEW.employee_id OR v_auth_emp_id = NEW.employee_id) AND NOT v_is_super THEN
            RAISE EXCEPTION 'Separation of Duties Violation: Employee cannot assess or submit manager reviews on their own performance.'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.manager_review_comments IS NULL OR length(trim(NEW.manager_review_comments)) < 5 THEN
            RAISE EXCEPTION 'Validation Error: Substantive manager review comments (minimum 5 characters) are mandatory.'
                USING ERRCODE = '23514';
        END IF;
    END IF;

    -- Reviewer cannot overwrite employee self-assessment fields
    IF TG_OP = 'UPDATE' THEN
        IF OLD.status != 'DRAFT' AND OLD.self_achievements_summary IS NOT NULL THEN
            IF NEW.self_achievements_summary != OLD.self_achievements_summary AND v_auth_emp_id != NEW.employee_id AND NOT v_is_super THEN
                RAISE EXCEPTION 'Security Invariant Violation: Manager cannot modify employee self-assessment submissions.'
                    USING ERRCODE = '42501';
            END IF;
        END IF;
    END IF;

    -- Transition timestamps
    IF NEW.status = 'SELF_ASSESSMENT_SUBMITTED' THEN
        IF TG_OP = 'INSERT' OR OLD.status = 'DRAFT' OR NEW.self_assessment_submitted_at IS NULL THEN
            IF NEW.self_assessment_submitted_at IS NULL THEN
                NEW.self_assessment_submitted_at := CURRENT_TIMESTAMP;
            END IF;
        END IF;
    END IF;

    IF NEW.status = 'MANAGER_REVIEWED' THEN
        IF TG_OP = 'INSERT' OR OLD.status = 'SELF_ASSESSMENT_SUBMITTED' OR NEW.manager_reviewed_at IS NULL THEN
            IF NEW.manager_reviewed_at IS NULL THEN
                NEW.manager_reviewed_at := CURRENT_TIMESTAMP;
            END IF;
            IF NEW.reviewer_id IS NULL THEN
                NEW.reviewer_id := v_auth_emp_id;
            END IF;
        END IF;
    END IF;

    IF NEW.status = 'LOCKED' THEN
        IF TG_OP = 'INSERT' OR OLD.status != 'LOCKED' OR NEW.locked_at IS NULL THEN
            IF NEW.locked_at IS NULL THEN
                NEW.locked_at := CURRENT_TIMESTAMP;
            END IF;
            IF NEW.locked_by_id IS NULL THEN
                NEW.locked_by_id := v_auth_emp_id;
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_performance_review_separation ON public.performance_reviews;
CREATE TRIGGER trg_enforce_performance_review_separation
    BEFORE INSERT OR UPDATE ON public.performance_reviews
    FOR EACH ROW EXECUTE FUNCTION public.fn_enforce_performance_review_separation();

-- 3.2 Permanent Immutability on Locked Reviews
CREATE OR REPLACE FUNCTION public.fn_protect_locked_performance_reviews()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF OLD.status = 'LOCKED' AND NOT public.is_super_admin() THEN
        RAISE EXCEPTION 'Security Invariant Violation: Locked performance evaluations are permanently immutable (review_id: %).', OLD.id
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_locked_performance_reviews ON public.performance_reviews;
CREATE TRIGGER trg_protect_locked_performance_reviews
    BEFORE UPDATE OR DELETE ON public.performance_reviews
    FOR EACH ROW EXECUTE FUNCTION public.fn_protect_locked_performance_reviews();

-- Protect kra_review_items when parent review is locked
CREATE OR REPLACE FUNCTION public.fn_protect_locked_kra_review_items()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_review_status TEXT;
BEGIN
    SELECT status INTO v_review_status
    FROM public.performance_reviews
    WHERE id = COALESCE(NEW.performance_review_id, OLD.performance_review_id);

    IF v_review_status = 'LOCKED' AND NOT public.is_super_admin() THEN
        RAISE EXCEPTION 'Security Invariant Violation: KRA review items cannot be altered when performance review is locked.'
            USING ERRCODE = '23514';
    END IF;

    RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_locked_kra_review_items ON public.kra_review_items;
CREATE TRIGGER trg_protect_locked_kra_review_items
    BEFORE INSERT OR UPDATE OR DELETE ON public.kra_review_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_protect_locked_kra_review_items();

-- 3.3 Automatic Performance History Logging Trigger
CREATE OR REPLACE FUNCTION public.fn_log_performance_review_history()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_auth_emp_id UUID;
BEGIN
    v_auth_emp_id := public.get_auth_employee_id();

    IF OLD.status IS DISTINCT FROM NEW.status THEN
        INSERT INTO public.performance_history (
            review_id,
            employee_id,
            period_id,
            action,
            previous_status,
            new_status,
            performed_by_id,
            notes
        ) VALUES (
            NEW.id,
            NEW.employee_id,
            NEW.period_id,
            CASE 
                WHEN NEW.status = 'SELF_ASSESSMENT_SUBMITTED' THEN 'SELF_ASSESSMENT_SUBMITTED'
                WHEN NEW.status = 'MANAGER_REVIEWED' THEN 'MANAGER_REVIEWED'
                WHEN NEW.status = 'COMPLETED' THEN 'REVIEW_COMPLETED'
                WHEN NEW.status = 'LOCKED' THEN 'REVIEW_LOCKED'
                ELSE 'STATUS_CHANGE'
            END,
            OLD.status,
            NEW.status,
            COALESCE(v_auth_emp_id, NEW.employee_id),
            NEW.manager_review_comments
        );
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_log_performance_review_history ON public.performance_reviews;
CREATE TRIGGER trg_log_performance_review_history
    AFTER UPDATE OF status ON public.performance_reviews
    FOR EACH ROW EXECUTE FUNCTION public.fn_log_performance_review_history();


-- ----------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------

-- 4.1 Training Needs Policies
DROP POLICY IF EXISTS "Training needs select policy" ON public.training_needs;
CREATE POLICY "Training needs select policy" ON public.training_needs
    FOR SELECT TO authenticated
    USING (
        employee_id = public.get_auth_employee_id()
        OR identified_by_id = public.get_auth_employee_id()
        OR public.is_super_admin()
        OR public.is_mis_manager()
        OR public.get_auth_user_role() IN ('STATE_MANAGER', 'PROGRAMME_MANAGER')
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND employee_id IN (
                SELECT e.id FROM public.employees e
                WHERE e.home_district_id = ANY(public.get_auth_user_district_ids())
                   OR e.reporting_manager_id = public.get_auth_employee_id()
            )
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND employee_id IN (
                SELECT e.id FROM public.employees e
                WHERE e.reporting_manager_id = public.get_auth_employee_id()
                   OR e.home_block_id = ANY(public.get_auth_user_block_ids())
            )
        )
    );

DROP POLICY IF EXISTS "Training needs insert policy" ON public.training_needs;
CREATE POLICY "Training needs insert policy" ON public.training_needs
    FOR INSERT TO authenticated
    WITH CHECK (
        identified_by_id = public.get_auth_employee_id()
        OR public.is_super_admin()
    );

DROP POLICY IF EXISTS "Training needs update policy" ON public.training_needs;
CREATE POLICY "Training needs update policy" ON public.training_needs
    FOR UPDATE TO authenticated
    USING (
        (identified_by_id = public.get_auth_employee_id() AND status = 'IDENTIFIED')
        OR public.is_super_admin()
        OR public.get_auth_user_role() IN ('STATE_MANAGER', 'PROGRAMME_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
    );

-- 4.2 Performance Periods Read Policy
DROP POLICY IF EXISTS "Performance periods public authenticated read" ON public.performance_periods;
CREATE POLICY "Performance periods public authenticated read" ON public.performance_periods
    FOR SELECT TO authenticated
    USING (TRUE);

DROP POLICY IF EXISTS "Performance periods manage admin" ON public.performance_periods;
CREATE POLICY "Performance periods manage admin" ON public.performance_periods
    FOR ALL TO authenticated
    USING (public.is_super_admin() OR public.get_auth_user_role() IN ('STATE_MANAGER', 'PROGRAMME_MANAGER'))
    WITH CHECK (public.is_super_admin() OR public.get_auth_user_role() IN ('STATE_MANAGER', 'PROGRAMME_MANAGER'));

-- 4.3 Employee KRAs Policies
DROP POLICY IF EXISTS "Employee KRAs select policy" ON public.employee_kras;
CREATE POLICY "Employee KRAs select policy" ON public.employee_kras
    FOR SELECT TO authenticated
    USING (
        employee_id = public.get_auth_employee_id()
        OR assigned_by_id = public.get_auth_employee_id()
        OR public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND employee_id IN (
                SELECT ep.employee_id FROM public.employee_project_mappings ep
                WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
            )
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND employee_id IN (
                SELECT e.id FROM public.employees e
                WHERE e.home_district_id = ANY(public.get_auth_user_district_ids())
                   OR e.reporting_manager_id = public.get_auth_employee_id()
            )
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND employee_id IN (
                SELECT e.id FROM public.employees e
                WHERE e.reporting_manager_id = public.get_auth_employee_id()
                   OR e.home_block_id = ANY(public.get_auth_user_block_ids())
            )
        )
    );

DROP POLICY IF EXISTS "Employee KRAs manage managers" ON public.employee_kras;
CREATE POLICY "Employee KRAs manage managers" ON public.employee_kras
    FOR ALL TO authenticated
    USING (
        public.is_super_admin()
        OR (
            public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            AND assigned_by_id = public.get_auth_employee_id()
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR (
            public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            AND assigned_by_id = public.get_auth_employee_id()
        )
    );

-- 4.4 Performance Reviews Policies (Tier 4 Sensitive Records)
DROP POLICY IF EXISTS "Performance reviews select policy" ON public.performance_reviews;
CREATE POLICY "Performance reviews select policy" ON public.performance_reviews
    FOR SELECT TO authenticated
    USING (
        employee_id = public.get_auth_employee_id()
        OR reviewer_id = public.get_auth_employee_id()
        OR public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND employee_id IN (
                SELECT ep.employee_id FROM public.employee_project_mappings ep
                WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
            )
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND employee_id IN (
                SELECT e.id FROM public.employees e
                WHERE e.home_district_id = ANY(public.get_auth_user_district_ids())
                   OR e.reporting_manager_id = public.get_auth_employee_id()
            )
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND employee_id IN (
                SELECT e.id FROM public.employees e
                WHERE e.reporting_manager_id = public.get_auth_employee_id()
                   OR e.home_block_id = ANY(public.get_auth_user_block_ids())
            )
        )
    );

DROP POLICY IF EXISTS "Performance reviews insert policy" ON public.performance_reviews;
CREATE POLICY "Performance reviews insert policy" ON public.performance_reviews
    FOR INSERT TO authenticated
    WITH CHECK (
        (employee_id = public.get_auth_employee_id() AND status IN ('DRAFT', 'SELF_ASSESSMENT_SUBMITTED'))
        OR public.is_super_admin()
        OR (
            public.get_auth_user_role() IN ('BLOCK_MANAGER', 'DISTRICT_MANAGER', 'PROGRAMME_MANAGER', 'STATE_MANAGER')
            AND employee_id != public.get_auth_employee_id()
        )
    );

DROP POLICY IF EXISTS "Performance reviews update policy" ON public.performance_reviews;
CREATE POLICY "Performance reviews update policy" ON public.performance_reviews
    FOR UPDATE TO authenticated
    USING (
        -- Employee can update their own self-assessment while in DRAFT or updating remarks
        (employee_id = public.get_auth_employee_id() AND status IN ('DRAFT', 'SELF_ASSESSMENT_SUBMITTED'))
        OR public.is_super_admin()
        OR (
            employee_id != public.get_auth_employee_id()
            AND public.get_auth_user_role() IN ('BLOCK_MANAGER', 'DISTRICT_MANAGER', 'PROGRAMME_MANAGER', 'STATE_MANAGER')
        )
    )
    WITH CHECK (
        (employee_id = public.get_auth_employee_id() AND status IN ('DRAFT', 'SELF_ASSESSMENT_SUBMITTED'))
        OR public.is_super_admin()
        OR (
            employee_id != public.get_auth_employee_id()
            AND public.get_auth_user_role() IN ('BLOCK_MANAGER', 'DISTRICT_MANAGER', 'PROGRAMME_MANAGER', 'STATE_MANAGER')
        )
    );

DROP POLICY IF EXISTS "Performance reviews delete policy" ON public.performance_reviews;
CREATE POLICY "Performance reviews delete policy" ON public.performance_reviews
    FOR DELETE TO authenticated
    USING (
        public.is_super_admin()
        OR employee_id = public.get_auth_employee_id()
        OR (
            employee_id != public.get_auth_employee_id()
            AND public.get_auth_user_role() IN ('BLOCK_MANAGER', 'DISTRICT_MANAGER', 'PROGRAMME_MANAGER', 'STATE_MANAGER')
        )
    );

-- 4.5 KRA Review Items Policies
DROP POLICY IF EXISTS "KRA review items select policy" ON public.kra_review_items;
CREATE POLICY "KRA review items select policy" ON public.kra_review_items
    FOR SELECT TO authenticated
    USING (
        performance_review_id IN (
            SELECT pr.id FROM public.performance_reviews pr
            WHERE pr.employee_id = public.get_auth_employee_id()
               OR pr.reviewer_id = public.get_auth_employee_id()
               OR public.is_super_admin()
        )
    );

DROP POLICY IF EXISTS "KRA review items manage policy" ON public.kra_review_items;
CREATE POLICY "KRA review items manage policy" ON public.kra_review_items
    FOR ALL TO authenticated
    USING (
        performance_review_id IN (
            SELECT pr.id FROM public.performance_reviews pr
            WHERE pr.employee_id = public.get_auth_employee_id()
               OR pr.reviewer_id = public.get_auth_employee_id()
               OR public.is_super_admin()
        )
    )
    WITH CHECK (
        performance_review_id IN (
            SELECT pr.id FROM public.performance_reviews pr
            WHERE pr.employee_id = public.get_auth_employee_id()
               OR pr.reviewer_id = public.get_auth_employee_id()
               OR public.is_super_admin()
        )
    );

-- 4.6 Performance History Policies
DROP POLICY IF EXISTS "Performance history select policy" ON public.performance_history;
CREATE POLICY "Performance history select policy" ON public.performance_history
    FOR SELECT TO authenticated
    USING (
        employee_id = public.get_auth_employee_id()
        OR performed_by_id = public.get_auth_employee_id()
        OR public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND employee_id IN (
                SELECT ep.employee_id FROM public.employee_project_mappings ep
                WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
            )
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND employee_id IN (
                SELECT e.id FROM public.employees e
                WHERE e.home_district_id = ANY(public.get_auth_user_district_ids())
                   OR e.reporting_manager_id = public.get_auth_employee_id()
            )
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND employee_id IN (
                SELECT e.id FROM public.employees e
                WHERE e.reporting_manager_id = public.get_auth_employee_id()
                   OR e.home_block_id = ANY(public.get_auth_user_block_ids())
            )
        )
    );


-- ----------------------------------------------------------------------------
-- 5. AUDIT TRIGGER COVERAGE
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_audit_training_needs ON public.training_needs;
CREATE TRIGGER trg_audit_training_needs
    AFTER INSERT OR UPDATE OR DELETE ON public.training_needs
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_performance_periods ON public.performance_periods;
CREATE TRIGGER trg_audit_performance_periods
    AFTER INSERT OR UPDATE OR DELETE ON public.performance_periods
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_employee_kras ON public.employee_kras;
CREATE TRIGGER trg_audit_employee_kras
    AFTER INSERT OR UPDATE OR DELETE ON public.employee_kras
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_performance_reviews ON public.performance_reviews;
CREATE TRIGGER trg_audit_performance_reviews
    AFTER INSERT OR UPDATE OR DELETE ON public.performance_reviews
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_kra_review_items ON public.kra_review_items;
CREATE TRIGGER trg_audit_kra_review_items
    AFTER INSERT OR UPDATE OR DELETE ON public.kra_review_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();


-- ----------------------------------------------------------------------------
-- 6. SEED BASELINE PERIODS & TRAINING PROGRAMS
-- ----------------------------------------------------------------------------
INSERT INTO public.performance_periods (id, period_name, period_type, start_date, end_date, is_active, status)
VALUES
    ('80000001-0000-0000-0000-000000000001', 'FY 2026-27 Q1 (Apr-Jun)', 'QUARTERLY', '2026-04-01', '2026-06-30', TRUE, 'OPEN'),
    ('80000001-0000-0000-0000-000000000002', 'FY 2026-27 Q2 (Jul-Sep)', 'QUARTERLY', '2026-07-01', '2026-09-30', TRUE, 'OPEN'),
    ('80000001-0000-0000-0000-000000000003', 'FY 2026-27 Annual Review', 'ANNUAL', '2026-04-01', '2027-03-31', TRUE, 'OPEN')
ON CONFLICT (period_name) DO NOTHING;

INSERT INTO public.trainings (id, title, description, training_category, organizer, trainer_name, venue, start_date, end_date, duration_days, duration_hours, outcomes, status)
VALUES
    ('80000002-0000-0000-0000-000000000001', 'SHG Governance, Loan Ledger & Audit Masterclass', 'Comprehensive training on village-level women self-help group governance, loan book audits, and statutory compliance.', 'COMMUNITY_INSTITUTIONS', 'BAIF Livelihoods Gujarat', 'Dr. Arvind Patel', 'Dahod District Training Center', '2026-11-15', '2026-11-17', 3.0, 24.0, 'Enhanced capability to conduct independent audit of 20+ SHGs per field officer.', 'SCHEDULED'),
    ('80000002-0000-0000-0000-000000000002', 'Sustainable Climate-Smart Agriculture & Micro-Irrigation', 'Technical capacity building on water harvesting structures, drip irrigation systems, and soil health monitoring.', 'TECHNICAL_SKILLS', 'BAIF Central Research Institute', 'Smt. Rekha Sharma', 'Limkheda Krishi Vigyan Center', '2026-11-20', '2026-11-22', 3.0, 21.0, 'Implementation of drip irrigation pilots in 10 tribal clusters.', 'SCHEDULED'),
    ('80000002-0000-0000-0000-000000000003', 'Mobile HR MIS & Field Data Collection Masterclass', 'Hands-on operational training on offline attendance punches, GPS field visits, tour planning, and daily activity logs.', 'OPERATIONS_AND_MIS', 'Swayamshree Programme PMU', 'Mayank Raj', 'Ahmedabad Head Office / Virtual', '2026-12-01', '2026-12-02', 2.0, 16.0, '100% digital data capture compliance across all field blocks.', 'SCHEDULED')
ON CONFLICT (id) DO NOTHING;
-- ============================================================================
-- Migration: 20261107000002_phase10_1_security_hardening.sql
-- Description: Phase 10.1 - Security Hardening and Data Integrity Remediation
--
-- Remediates:
-- 1. SEC-10-04: Training participation integrity trigger (fn_enforce_training_participation_integrity)
-- 2. SEC-10-05: Private training-certificates storage bucket and granular storage.objects RLS
-- 3. SEC-10-01: Anti-self-review & employee pre-injection guard in fn_enforce_performance_review_separation
-- 4. SEC-10-02: Itemized KRA review items field-level role separation (fn_enforce_kra_item_separation)
-- 5. SEC-10-03: Performance review scope authorization reconciliation across SELECT, INSERT, UPDATE, DELETE
-- 6. SEC-10-06: Employee KRA assignment authorization (anti-self-KRA and hierarchical scoping)
-- 7. SEC-10-07: Employee training self-nomination policy (Nominations insert self)
-- 8. AUD-10-01: Performance history insert auditing & statement-level immutability trigger
-- 9. DAT-10-01: Partial unique index for active training nominations (uq_training_nomination_active)
-- 10. MOB-10-01: Idempotency keys (client_mutation_id) on performance_reviews, training_needs, training_nominations
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. SEC-10-04: TRAINING PARTICIPATION INTEGRITY TRIGGER
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_enforce_training_participation_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_auth_emp_id UUID;
    v_role TEXT;
    v_is_super BOOLEAN;
    v_is_authorized_manager BOOLEAN;
BEGIN
    v_auth_emp_id := public.get_auth_employee_id();
    v_role := public.get_auth_user_role();
    v_is_super := public.is_super_admin();
    v_is_authorized_manager := v_is_super OR v_role IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER');

    -- Operation on INSERT
    IF TG_OP = 'INSERT' THEN
        -- If not an authorized manager or super admin, employee cannot self-record verified attendance or grades
        IF NOT v_is_authorized_manager THEN
            IF v_auth_emp_id = NEW.employee_id THEN
                IF NEW.attendance_status != 'PENDING'
                   OR NEW.completion_status != 'PENDING'
                   OR NEW.completion_grade IS NOT NULL
                   OR NEW.verified_by_id IS NOT NULL
                   OR NEW.verified_at IS NOT NULL THEN
                    RAISE EXCEPTION 'Security Invariant Violation: Employees cannot self-record training attendance status, completion status, grades, or verification metadata.'
                        USING ERRCODE = '42501';
                END IF;
            ELSE
                RAISE EXCEPTION 'Permission Denied: Only authorized managers or Super Admin can record training participation.'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        IF NEW.completion_status IN ('COMPLETED', 'NOT_COMPLETED') AND NEW.verified_by_id IS NULL THEN
            NEW.verified_by_id := v_auth_emp_id;
            NEW.verified_at := CURRENT_TIMESTAMP;
        END IF;
    END IF;

    -- Operation on UPDATE
    IF TG_OP = 'UPDATE' THEN
        -- If actor is ordinary employee (attending subject) and not authorized manager
        IF NOT v_is_authorized_manager THEN
            IF v_auth_emp_id = NEW.employee_id THEN
                -- Employees are permitted to update only feedback, outcomes_achieved, and certificate_storage_path
                IF OLD.attendance_status IS DISTINCT FROM NEW.attendance_status
                   OR OLD.completion_status IS DISTINCT FROM NEW.completion_status
                   OR OLD.completion_grade IS DISTINCT FROM NEW.completion_grade
                   OR OLD.verified_by_id IS DISTINCT FROM NEW.verified_by_id
                   OR OLD.verified_at IS DISTINCT FROM NEW.verified_at
                   OR OLD.training_id IS DISTINCT FROM NEW.training_id
                   OR OLD.employee_id IS DISTINCT FROM NEW.employee_id THEN
                    RAISE EXCEPTION 'Security Invariant Violation: Employees cannot modify training attendance status, completion status, grades, or verification metadata.'
                        USING ERRCODE = '42501';
                END IF;
            ELSE
                RAISE EXCEPTION 'Permission Denied: You do not have permission to modify this training participation record.'
                    USING ERRCODE = '42501';
            END IF;
        ELSE
            -- Authorized manager updating completion
            IF NEW.completion_status IN ('COMPLETED', 'NOT_COMPLETED') AND (OLD.completion_status != NEW.completion_status OR NEW.verified_at IS NULL) THEN
                NEW.verified_by_id := COALESCE(NEW.verified_by_id, v_auth_emp_id);
                NEW.verified_at := COALESCE(NEW.verified_at, CURRENT_TIMESTAMP);
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_training_participation_integrity ON public.training_participations;
CREATE TRIGGER trg_enforce_training_participation_integrity
    BEFORE INSERT OR UPDATE ON public.training_participations
    FOR EACH ROW EXECUTE FUNCTION public.fn_enforce_training_participation_integrity();


-- ----------------------------------------------------------------------------
-- 2. SEC-10-05: PRIVATE TRAINING-CERTIFICATES STORAGE BUCKET & RLS POLICIES
-- ----------------------------------------------------------------------------

CREATE SCHEMA IF NOT EXISTS storage;

CREATE TABLE IF NOT EXISTS storage.buckets (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    owner UUID,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    public BOOLEAN DEFAULT FALSE,
    avif_autodetection BOOLEAN DEFAULT FALSE,
    file_size_limit BIGINT,
    allowed_mime_types TEXT[]
);

CREATE TABLE IF NOT EXISTS storage.objects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket_id TEXT REFERENCES storage.buckets(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    owner UUID,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    last_accessed_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    metadata JSONB,
    path_tokens TEXT[] GENERATED ALWAYS AS (string_to_array(name, '/')) STORED
);

-- Insert private training-certificates bucket with 5 MB limit
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'training-certificates',
    'training-certificates',
    FALSE,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
    public = FALSE,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- Storage Objects Select Policy for training-certificates
DROP POLICY IF EXISTS "Training certificates select policy" ON storage.objects;
CREATE POLICY "Training certificates select policy" ON storage.objects
    FOR SELECT TO authenticated
    USING (
        bucket_id = 'training-certificates'
        AND (
            public.is_super_admin()
            OR public.is_mis_manager()
            OR public.get_auth_user_role() = 'STATE_MANAGER'
            -- Certificate owner path match
            OR name LIKE '%' || public.get_auth_employee_id() || '%'
            -- District Manager scope
            OR (
                public.get_auth_user_role() = 'DISTRICT_MANAGER'
                AND EXISTS (
                    SELECT 1 FROM public.employees e
                    WHERE e.home_district_id = ANY(public.get_auth_user_district_ids())
                      AND storage.objects.name LIKE '%' || e.id || '%'
                )
            )
            -- Programme Manager scope
            OR (
                public.get_auth_user_role() = 'PROGRAMME_MANAGER'
                AND EXISTS (
                    SELECT 1 FROM public.employee_project_mappings ep
                    WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
                      AND storage.objects.name LIKE '%' || ep.employee_id || '%'
                )
            )
            -- Block Manager scope
            OR (
                public.get_auth_user_role() = 'BLOCK_MANAGER'
                AND EXISTS (
                    SELECT 1 FROM public.employees e
                    WHERE (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_block_id = ANY(public.get_auth_user_block_ids()))
                      AND storage.objects.name LIKE '%' || e.id || '%'
                )
            )
        )
    );

-- Storage Objects Insert Policy for training-certificates
DROP POLICY IF EXISTS "Training certificates insert policy" ON storage.objects;
CREATE POLICY "Training certificates insert policy" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'training-certificates'
        AND (
            public.is_super_admin()
            OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
            -- Attending employee can upload certificate to their own folder path
            OR name LIKE '%' || public.get_auth_employee_id() || '%'
        )
    );

-- Storage Objects Update/Delete Policy for training-certificates
DROP POLICY IF EXISTS "Training certificates manage policy" ON storage.objects;
CREATE POLICY "Training certificates manage policy" ON storage.objects
    FOR ALL TO authenticated
    USING (
        bucket_id = 'training-certificates'
        AND (
            public.is_super_admin()
            OR name LIKE '%' || public.get_auth_employee_id() || '%'
        )
    )
    WITH CHECK (
        bucket_id = 'training-certificates'
        AND (
            public.is_super_admin()
            OR name LIKE '%' || public.get_auth_employee_id() || '%'
        )
    );


-- ----------------------------------------------------------------------------
-- 3. SEC-10-01: ANTI-SELF-REVIEW & DRAFT PHASE INJECTION PROTECTION
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_enforce_performance_review_separation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_auth_emp_id UUID;
    v_is_super BOOLEAN;
BEGIN
    v_auth_emp_id := public.get_auth_employee_id();
    v_is_super := public.is_super_admin();

    -- Invariant A: Employees cannot author or populate manager appraisal fields at ANY stage
    IF (NEW.employee_id = v_auth_emp_id) AND NOT v_is_super THEN
        IF NEW.manager_review_comments IS NOT NULL
           OR NEW.manager_rating IS NOT NULL
           OR NEW.manager_reviewed_at IS NOT NULL THEN
            RAISE EXCEPTION 'Separation of Duties Violation: Employees cannot author or populate manager review comments, ratings, or timestamps.'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.reviewer_id IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.reviewer_id IS DISTINCT FROM NEW.reviewer_id) THEN
            RAISE EXCEPTION 'Security Invariant Violation: Employees cannot assign or alter reviewer identity.'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.status IN ('MANAGER_REVIEWED', 'COMPLETED', 'LOCKED') THEN
            RAISE EXCEPTION 'Separation of Duties Violation: Employee cannot self-promote appraisal status to %.', NEW.status
                USING ERRCODE = '42501';
        END IF;
    END IF;

    -- Invariant B: Anti-Self-Review when transitioning to reviewed or locked
    IF NEW.status IN ('MANAGER_REVIEWED', 'COMPLETED', 'LOCKED') THEN
        IF (NEW.reviewer_id = NEW.employee_id OR v_auth_emp_id = NEW.employee_id) AND NOT v_is_super THEN
            RAISE EXCEPTION 'Separation of Duties Violation: Employee cannot assess or submit manager reviews on their own performance.'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.manager_review_comments IS NULL OR length(trim(NEW.manager_review_comments)) < 5 THEN
            RAISE EXCEPTION 'Validation Error: Substantive manager review comments (minimum 5 characters) are mandatory.'
                USING ERRCODE = '23514';
        END IF;
    END IF;

    -- Invariant C: Reviewer cannot overwrite employee self-assessment fields once submitted
    IF TG_OP = 'UPDATE' THEN
        -- Prevent reparenting or reassigning employee/period
        IF NOT v_is_super AND (OLD.employee_id IS DISTINCT FROM NEW.employee_id OR OLD.period_id IS DISTINCT FROM NEW.period_id) THEN
            RAISE EXCEPTION 'Security Invariant Violation: Reassigning performance review subject or period is forbidden.'
                USING ERRCODE = '42501';
        END IF;

        IF OLD.status != 'DRAFT' THEN
            IF OLD.self_achievements_summary IS NOT NULL AND NEW.self_achievements_summary != OLD.self_achievements_summary AND v_auth_emp_id != NEW.employee_id AND NOT v_is_super THEN
                RAISE EXCEPTION 'Security Invariant Violation: Manager cannot modify employee self-assessment submissions.'
                    USING ERRCODE = '42501';
            END IF;
            IF OLD.self_assessment_comments IS NOT NULL AND NEW.self_assessment_comments != OLD.self_assessment_comments AND v_auth_emp_id != NEW.employee_id AND NOT v_is_super THEN
                RAISE EXCEPTION 'Security Invariant Violation: Manager cannot modify employee self-assessment submissions.'
                    USING ERRCODE = '42501';
            END IF;
            IF OLD.self_rating IS NOT NULL AND NEW.self_rating != OLD.self_rating AND v_auth_emp_id != NEW.employee_id AND NOT v_is_super THEN
                RAISE EXCEPTION 'Security Invariant Violation: Manager cannot modify employee self-assessment submissions.'
                    USING ERRCODE = '42501';
            END IF;
        END IF;
    END IF;

    -- Invariant D: Transition timestamps
    IF NEW.status = 'SELF_ASSESSMENT_SUBMITTED' THEN
        IF TG_OP = 'INSERT' OR OLD.status = 'DRAFT' OR NEW.self_assessment_submitted_at IS NULL THEN
            IF NEW.self_assessment_submitted_at IS NULL THEN
                NEW.self_assessment_submitted_at := CURRENT_TIMESTAMP;
            END IF;
        END IF;
    END IF;

    IF NEW.status = 'MANAGER_REVIEWED' THEN
        IF TG_OP = 'INSERT' OR OLD.status = 'SELF_ASSESSMENT_SUBMITTED' OR NEW.manager_reviewed_at IS NULL THEN
            IF NEW.manager_reviewed_at IS NULL THEN
                NEW.manager_reviewed_at := CURRENT_TIMESTAMP;
            END IF;
            IF NEW.reviewer_id IS NULL THEN
                NEW.reviewer_id := v_auth_emp_id;
            END IF;
        END IF;
    END IF;

    IF NEW.status = 'LOCKED' THEN
        IF TG_OP = 'INSERT' OR OLD.status != 'LOCKED' OR NEW.locked_at IS NULL THEN
            IF NEW.locked_at IS NULL THEN
                NEW.locked_at := CURRENT_TIMESTAMP;
            END IF;
            IF NEW.locked_by_id IS NULL THEN
                NEW.locked_by_id := v_auth_emp_id;
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;


-- ----------------------------------------------------------------------------
-- 4. SEC-10-02: KRA REVIEW ITEM SEPARATION OF DUTIES TRIGGER
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_enforce_kra_item_separation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_auth_emp_id UUID;
    v_is_super BOOLEAN;
    v_review_emp_id UUID;
    v_reviewer_id UUID;
    v_review_status TEXT;
BEGIN
    v_auth_emp_id := public.get_auth_employee_id();
    v_is_super := public.is_super_admin();

    -- Fetch parent review metadata
    SELECT employee_id, reviewer_id, status
    INTO v_review_emp_id, v_reviewer_id, v_review_status
    FROM public.performance_reviews
    WHERE id = COALESCE(NEW.performance_review_id, OLD.performance_review_id);

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Referential Error: Parent performance review does not exist.'
            USING ERRCODE = '23503';
    END IF;

    -- Super Admin bypasses role segregation
    IF v_is_super THEN
        RETURN NEW;
    END IF;

    -- Invariant A: Employees cannot write manager-controlled fields
    IF v_auth_emp_id = v_review_emp_id THEN
        IF TG_OP = 'INSERT' THEN
            IF NEW.manager_assessment IS NOT NULL OR NEW.manager_remarks IS NOT NULL THEN
                RAISE EXCEPTION 'Separation of Duties Violation: Employees cannot author or populate manager assessment fields on KRA items.'
                    USING ERRCODE = '42501';
            END IF;
        ELSIF TG_OP = 'UPDATE' THEN
            IF OLD.manager_assessment IS DISTINCT FROM NEW.manager_assessment
               OR OLD.manager_remarks IS DISTINCT FROM NEW.manager_remarks THEN
                RAISE EXCEPTION 'Separation of Duties Violation: Employees cannot modify manager assessment fields on KRA items.'
                    USING ERRCODE = '42501';
            END IF;
        END IF;
    END IF;

    -- Invariant B: Reviewers/Managers cannot overwrite employee achievements after self-assessment submission
    IF v_auth_emp_id != v_review_emp_id THEN
        IF TG_OP = 'UPDATE' AND v_review_status != 'DRAFT' THEN
            IF OLD.employee_achievement IS DISTINCT FROM NEW.employee_achievement
               OR OLD.employee_self_remarks IS DISTINCT FROM NEW.employee_self_remarks THEN
                RAISE EXCEPTION 'Security Invariant Violation: Managers cannot alter employee achievements or self-remarks on KRA items.'
                    USING ERRCODE = '42501';
            END IF;
        END IF;
    END IF;

    -- Invariant C: Prevent reparenting
    IF TG_OP = 'UPDATE' THEN
        IF OLD.performance_review_id IS DISTINCT FROM NEW.performance_review_id
           OR OLD.kra_id IS DISTINCT FROM NEW.kra_id THEN
            RAISE EXCEPTION 'Security Invariant Violation: Reparenting KRA review items to a different review or KRA is forbidden.'
                USING ERRCODE = '42501';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_kra_item_separation ON public.kra_review_items;
CREATE TRIGGER trg_enforce_kra_item_separation
    BEFORE INSERT OR UPDATE ON public.kra_review_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_enforce_kra_item_separation();

-- Reconcile kra_review_items manage policy with managerial hierarchy
DROP POLICY IF EXISTS "KRA review items manage policy" ON public.kra_review_items;
CREATE POLICY "KRA review items manage policy" ON public.kra_review_items
    FOR ALL TO authenticated
    USING (
        performance_review_id IN (
            SELECT pr.id FROM public.performance_reviews pr
            WHERE pr.employee_id = public.get_auth_employee_id()
               OR pr.reviewer_id = public.get_auth_employee_id()
               OR public.is_super_admin()
               OR public.get_auth_user_role() = 'STATE_MANAGER'
               OR (
                   public.get_auth_user_role() = 'PROGRAMME_MANAGER'
                   AND pr.employee_id IN (
                       SELECT ep.employee_id FROM public.employee_project_mappings ep
                       WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
                   )
               )
               OR (
                   public.get_auth_user_role() = 'DISTRICT_MANAGER'
                   AND pr.employee_id IN (
                       SELECT e.id FROM public.employees e
                       WHERE e.home_district_id = ANY(public.get_auth_user_district_ids())
                          OR e.reporting_manager_id = public.get_auth_employee_id()
                   )
               )
               OR (
                   public.get_auth_user_role() = 'BLOCK_MANAGER'
                   AND pr.employee_id IN (
                       SELECT e.id FROM public.employees e
                       WHERE e.reporting_manager_id = public.get_auth_employee_id()
                          OR e.home_block_id = ANY(public.get_auth_user_block_ids())
                   )
               )
        )
    )
    WITH CHECK (
        performance_review_id IN (
            SELECT pr.id FROM public.performance_reviews pr
            WHERE pr.employee_id = public.get_auth_employee_id()
               OR pr.reviewer_id = public.get_auth_employee_id()
               OR public.is_super_admin()
               OR public.get_auth_user_role() = 'STATE_MANAGER'
               OR (
                   public.get_auth_user_role() = 'PROGRAMME_MANAGER'
                   AND pr.employee_id IN (
                       SELECT ep.employee_id FROM public.employee_project_mappings ep
                       WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
                   )
               )
               OR (
                   public.get_auth_user_role() = 'DISTRICT_MANAGER'
                   AND pr.employee_id IN (
                       SELECT e.id FROM public.employees e
                       WHERE e.home_district_id = ANY(public.get_auth_user_district_ids())
                          OR e.reporting_manager_id = public.get_auth_employee_id()
                   )
               )
               OR (
                   public.get_auth_user_role() = 'BLOCK_MANAGER'
                   AND pr.employee_id IN (
                       SELECT e.id FROM public.employees e
                       WHERE e.reporting_manager_id = public.get_auth_employee_id()
                          OR e.home_block_id = ANY(public.get_auth_user_block_ids())
                   )
               )
        )
    );


-- ----------------------------------------------------------------------------
-- 5. SEC-10-03: PERFORMANCE REVIEW SCOPE AUTHORIZATION RECONCILIATION
-- ----------------------------------------------------------------------------

DROP POLICY IF EXISTS "Performance reviews insert policy" ON public.performance_reviews;
CREATE POLICY "Performance reviews insert policy" ON public.performance_reviews
    FOR INSERT TO authenticated
    WITH CHECK (
        -- Employee self-creation
        (employee_id = public.get_auth_employee_id() AND status IN ('DRAFT', 'SELF_ASSESSMENT_SUBMITTED'))
        OR public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        -- Programme Manager: within assigned project
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND employee_id != public.get_auth_employee_id()
            AND employee_id IN (
                SELECT ep.employee_id FROM public.employee_project_mappings ep
                WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
            )
        )
        -- District Manager: within district or direct reporting chain
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND employee_id != public.get_auth_employee_id()
            AND employee_id IN (
                SELECT e.id FROM public.employees e
                WHERE e.home_district_id = ANY(public.get_auth_user_district_ids())
                   OR e.reporting_manager_id = public.get_auth_employee_id()
            )
        )
        -- Block Manager: within block or direct reporting chain
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND employee_id != public.get_auth_employee_id()
            AND employee_id IN (
                SELECT e.id FROM public.employees e
                WHERE e.reporting_manager_id = public.get_auth_employee_id()
                   OR e.home_block_id = ANY(public.get_auth_user_block_ids())
            )
        )
    );

DROP POLICY IF EXISTS "Performance reviews update policy" ON public.performance_reviews;
CREATE POLICY "Performance reviews update policy" ON public.performance_reviews
    FOR UPDATE TO authenticated
    USING (
        -- Employee self-update
        (employee_id = public.get_auth_employee_id() AND status IN ('DRAFT', 'SELF_ASSESSMENT_SUBMITTED'))
        OR public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        -- Programme Manager: within assigned project
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND employee_id != public.get_auth_employee_id()
            AND employee_id IN (
                SELECT ep.employee_id FROM public.employee_project_mappings ep
                WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
            )
        )
        -- District Manager: within district or direct reporting chain
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND employee_id != public.get_auth_employee_id()
            AND employee_id IN (
                SELECT e.id FROM public.employees e
                WHERE e.home_district_id = ANY(public.get_auth_user_district_ids())
                   OR e.reporting_manager_id = public.get_auth_employee_id()
            )
        )
        -- Block Manager: within block or direct reporting chain
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND employee_id != public.get_auth_employee_id()
            AND employee_id IN (
                SELECT e.id FROM public.employees e
                WHERE e.reporting_manager_id = public.get_auth_employee_id()
                   OR e.home_block_id = ANY(public.get_auth_user_block_ids())
            )
        )
    )
    WITH CHECK (
        (employee_id = public.get_auth_employee_id() AND status IN ('DRAFT', 'SELF_ASSESSMENT_SUBMITTED'))
        OR public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        -- Programme Manager: within assigned project
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND employee_id != public.get_auth_employee_id()
            AND employee_id IN (
                SELECT ep.employee_id FROM public.employee_project_mappings ep
                WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
            )
        )
        -- District Manager: within district or direct reporting chain
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND employee_id != public.get_auth_employee_id()
            AND employee_id IN (
                SELECT e.id FROM public.employees e
                WHERE e.home_district_id = ANY(public.get_auth_user_district_ids())
                   OR e.reporting_manager_id = public.get_auth_employee_id()
            )
        )
        -- Block Manager: within block or direct reporting chain
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND employee_id != public.get_auth_employee_id()
            AND employee_id IN (
                SELECT e.id FROM public.employees e
                WHERE e.reporting_manager_id = public.get_auth_employee_id()
                   OR e.home_block_id = ANY(public.get_auth_user_block_ids())
            )
        )
    );

DROP POLICY IF EXISTS "Performance reviews delete policy" ON public.performance_reviews;
CREATE POLICY "Performance reviews delete policy" ON public.performance_reviews
    FOR DELETE TO authenticated
    USING (
        public.is_super_admin()
        OR (employee_id = public.get_auth_employee_id() AND status = 'DRAFT')
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND employee_id != public.get_auth_employee_id()
            AND employee_id IN (
                SELECT ep.employee_id FROM public.employee_project_mappings ep
                WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
            )
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND employee_id != public.get_auth_employee_id()
            AND employee_id IN (
                SELECT e.id FROM public.employees e
                WHERE e.home_district_id = ANY(public.get_auth_user_district_ids())
                   OR e.reporting_manager_id = public.get_auth_employee_id()
            )
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND employee_id != public.get_auth_employee_id()
            AND employee_id IN (
                SELECT e.id FROM public.employees e
                WHERE e.reporting_manager_id = public.get_auth_employee_id()
                   OR e.home_block_id = ANY(public.get_auth_user_block_ids())
            )
        )
    );


-- ----------------------------------------------------------------------------
-- 6. SEC-10-06: EMPLOYEE KRA ASSIGNMENT AUTHORIZATION HARDENING
-- ----------------------------------------------------------------------------

DROP POLICY IF EXISTS "Employee KRAs manage managers" ON public.employee_kras;
CREATE POLICY "Employee KRAs manage managers" ON public.employee_kras
    FOR ALL TO authenticated
    USING (
        public.is_super_admin()
        OR (
            assigned_by_id = public.get_auth_employee_id()
            AND employee_id != public.get_auth_employee_id()
            AND (
                public.get_auth_user_role() = 'STATE_MANAGER'
                OR (
                    public.get_auth_user_role() = 'PROGRAMME_MANAGER'
                    AND employee_id IN (
                        SELECT ep.employee_id FROM public.employee_project_mappings ep
                        WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
                    )
                )
                OR (
                    public.get_auth_user_role() = 'DISTRICT_MANAGER'
                    AND employee_id IN (
                        SELECT e.id FROM public.employees e
                        WHERE e.home_district_id = ANY(public.get_auth_user_district_ids())
                           OR e.reporting_manager_id = public.get_auth_employee_id()
                    )
                )
                OR (
                    public.get_auth_user_role() = 'BLOCK_MANAGER'
                    AND employee_id IN (
                        SELECT e.id FROM public.employees e
                        WHERE e.reporting_manager_id = public.get_auth_employee_id()
                           OR e.home_block_id = ANY(public.get_auth_user_block_ids())
                    )
                )
            )
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR (
            assigned_by_id = public.get_auth_employee_id()
            AND employee_id != public.get_auth_employee_id()
            AND (
                public.get_auth_user_role() = 'STATE_MANAGER'
                OR (
                    public.get_auth_user_role() = 'PROGRAMME_MANAGER'
                    AND employee_id IN (
                        SELECT ep.employee_id FROM public.employee_project_mappings ep
                        WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
                    )
                )
                OR (
                    public.get_auth_user_role() = 'DISTRICT_MANAGER'
                    AND employee_id IN (
                        SELECT e.id FROM public.employees e
                        WHERE e.home_district_id = ANY(public.get_auth_user_district_ids())
                           OR e.reporting_manager_id = public.get_auth_employee_id()
                    )
                )
                OR (
                    public.get_auth_user_role() = 'BLOCK_MANAGER'
                    AND employee_id IN (
                        SELECT e.id FROM public.employees e
                        WHERE e.reporting_manager_id = public.get_auth_employee_id()
                           OR e.home_block_id = ANY(public.get_auth_user_block_ids())
                    )
                )
            )
        )
    );


-- ----------------------------------------------------------------------------
-- 7. SEC-10-07: EMPLOYEE TRAINING SELF-NOMINATION POLICY
-- ----------------------------------------------------------------------------

DROP POLICY IF EXISTS "Nominations insert self" ON public.training_nominations;
CREATE POLICY "Nominations insert self" ON public.training_nominations
    FOR INSERT TO authenticated
    WITH CHECK (
        employee_id = public.get_auth_employee_id()
        AND nominated_by_id = public.get_auth_employee_id()
        AND status = 'NOMINATED'
        AND reviewed_by_id IS NULL
        AND reviewed_at IS NULL
    );


-- ----------------------------------------------------------------------------
-- 8. AUD-10-01: PERFORMANCE HISTORY INSERT LOGGING & IMMUTABILITY
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_log_performance_review_history()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_auth_emp_id UUID;
BEGIN
    v_auth_emp_id := public.get_auth_employee_id();

    IF TG_OP = 'INSERT' THEN
        IF NEW.status IN ('SELF_ASSESSMENT_SUBMITTED', 'MANAGER_REVIEWED', 'COMPLETED', 'LOCKED') THEN
            INSERT INTO public.performance_history (
                review_id,
                employee_id,
                period_id,
                action,
                previous_status,
                new_status,
                performed_by_id,
                notes
            ) VALUES (
                NEW.id,
                NEW.employee_id,
                NEW.period_id,
                CASE 
                    WHEN NEW.status = 'SELF_ASSESSMENT_SUBMITTED' THEN 'SELF_ASSESSMENT_SUBMITTED'
                    WHEN NEW.status = 'MANAGER_REVIEWED' THEN 'MANAGER_REVIEWED'
                    WHEN NEW.status = 'COMPLETED' THEN 'REVIEW_COMPLETED'
                    WHEN NEW.status = 'LOCKED' THEN 'REVIEW_LOCKED'
                    ELSE 'STATUS_CHANGE'
                END,
                NULL,
                NEW.status,
                COALESCE(v_auth_emp_id, NEW.employee_id),
                COALESCE(NEW.manager_review_comments, NEW.self_achievements_summary)
            );
        END IF;
    ELSIF TG_OP = 'UPDATE' THEN
        IF OLD.status IS DISTINCT FROM NEW.status THEN
            INSERT INTO public.performance_history (
                review_id,
                employee_id,
                period_id,
                action,
                previous_status,
                new_status,
                performed_by_id,
                notes
            ) VALUES (
                NEW.id,
                NEW.employee_id,
                NEW.period_id,
                CASE 
                    WHEN NEW.status = 'SELF_ASSESSMENT_SUBMITTED' THEN 'SELF_ASSESSMENT_SUBMITTED'
                    WHEN NEW.status = 'MANAGER_REVIEWED' THEN 'MANAGER_REVIEWED'
                    WHEN NEW.status = 'COMPLETED' THEN 'REVIEW_COMPLETED'
                    WHEN NEW.status = 'LOCKED' THEN 'REVIEW_LOCKED'
                    ELSE 'STATUS_CHANGE'
                END,
                OLD.status,
                NEW.status,
                COALESCE(v_auth_emp_id, NEW.employee_id),
                COALESCE(NEW.manager_review_comments, NEW.self_achievements_summary)
            );
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_log_performance_review_history ON public.performance_reviews;
CREATE TRIGGER trg_log_performance_review_history
    AFTER INSERT OR UPDATE OF status ON public.performance_reviews
    FOR EACH ROW EXECUTE FUNCTION public.fn_log_performance_review_history();

-- Immutability on public.performance_history
CREATE OR REPLACE FUNCTION public.fn_protect_performance_history()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT public.is_super_admin() THEN
        RAISE EXCEPTION 'Security Invariant Violation: Performance history records are immutable audit logs and cannot be updated or deleted.'
            USING ERRCODE = '23514';
    END IF;
    IF TG_LEVEL = 'ROW' THEN
        RETURN OLD;
    ELSE
        RETURN NULL;
    END IF;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_performance_history ON public.performance_history;
CREATE TRIGGER trg_protect_performance_history
    BEFORE UPDATE OR DELETE ON public.performance_history
    FOR EACH STATEMENT EXECUTE FUNCTION public.fn_protect_performance_history();


-- ----------------------------------------------------------------------------
-- 9. DAT-10-01: PARTIAL UNIQUE INDEX FOR ACTIVE TRAINING NOMINATIONS
-- ----------------------------------------------------------------------------

ALTER TABLE public.training_nominations DROP CONSTRAINT IF EXISTS uq_training_nomination;

DROP INDEX IF EXISTS public.uq_training_nomination_active;
CREATE UNIQUE INDEX IF NOT EXISTS uq_training_nomination_active
    ON public.training_nominations (training_id, employee_id)
    WHERE status IN ('NOMINATED', 'APPROVED', 'ATTENDED');


-- ----------------------------------------------------------------------------
-- 10. MOB-10-01: IDEMPOTENCY KEYS (client_mutation_id)
-- ----------------------------------------------------------------------------

ALTER TABLE public.performance_reviews
    ADD COLUMN IF NOT EXISTS client_mutation_id UUID DEFAULT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_performance_reviews_mutation
    ON public.performance_reviews (client_mutation_id)
    WHERE client_mutation_id IS NOT NULL;

ALTER TABLE public.training_needs
    ADD COLUMN IF NOT EXISTS client_mutation_id UUID DEFAULT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_training_needs_mutation
    ON public.training_needs (client_mutation_id)
    WHERE client_mutation_id IS NOT NULL;

ALTER TABLE public.training_nominations
    ADD COLUMN IF NOT EXISTS client_mutation_id UUID DEFAULT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_training_nominations_mutation
    ON public.training_nominations (client_mutation_id)
    WHERE client_mutation_id IS NOT NULL;
-- ============================================================================
-- Migration: 20261108000001_phase11_programme_and_beneficiary_linkage.sql
-- Description: Phase 11 - Programme Linkage, Community Institutions & Beneficiary Mapping
--
-- Implements:
-- 1. Beneficiaries Master Table (Non-sensitive rural livelihood attributes)
-- 2. Activity-to-Beneficiary Linkage Table (activity_beneficiary_linkages)
-- 3. Activity Extensions (community_institution_id & beneficiary_id on daily_activities, beneficiary_id on field_visits)
-- 4. Scope-Enforced Row Level Security (RLS) for Community Institutions, Beneficiaries & Linkages
-- 5. Audit Logging Triggers on New Entities
-- 6. Initial Seed Masters for SHGs, FPOs, and Community Beneficiaries
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. BENEFICIARIES MASTER TABLE (Module 8.2 - FR-016, FR-017)
-- ----------------------------------------------------------------------------
-- Note: In accordance with data protection requirements, NO sensitive personal
-- attributes (Aadhaar, PAN, Bank Details, Religion, Caste, Health data) are collected.

CREATE TABLE IF NOT EXISTS public.beneficiaries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    beneficiary_code TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE RESTRICT,
    district_id UUID NOT NULL REFERENCES public.geographic_districts(id) ON DELETE RESTRICT,
    block_id UUID NOT NULL REFERENCES public.geographic_blocks(id) ON DELETE RESTRICT,
    village_id UUID REFERENCES public.geographic_villages(id) ON DELETE SET NULL,
    community_institution_id UUID REFERENCES public.community_institutions(id) ON DELETE SET NULL,
    contact_phone TEXT DEFAULT NULL,
    gender TEXT CHECK (gender IN ('FEMALE', 'MALE', 'OTHER')),
    category TEXT NOT NULL DEFAULT 'LIVELIHOODS' CHECK (category IN ('LIVELIHOODS', 'AGRICULTURE', 'LIVESTOCK', 'WATERSHED', 'WOMEN_EMPOWERMENT', 'SKILL_DEVELOPMENT')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE public.beneficiaries ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_beneficiaries ON public.beneficiaries;
CREATE TRIGGER trg_set_updated_at_beneficiaries
    BEFORE UPDATE ON public.beneficiaries
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

-- Indexes for Scoped Querying & Deduplication
CREATE INDEX IF NOT EXISTS idx_beneficiaries_scope 
    ON public.beneficiaries(project_id, district_id, block_id);

CREATE INDEX IF NOT EXISTS idx_beneficiaries_inst 
    ON public.beneficiaries(community_institution_id);

CREATE INDEX IF NOT EXISTS idx_beneficiaries_village 
    ON public.beneficiaries(village_id);


-- ----------------------------------------------------------------------------
-- 2. ACTIVITY-TO-BENEFICIARY LINKAGE TABLE (FR-017)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.activity_beneficiary_linkages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    activity_type TEXT NOT NULL CHECK (activity_type IN ('FIELD_VISIT', 'DAILY_ACTIVITY', 'TRAINING')),
    field_visit_id UUID REFERENCES public.field_visits(id) ON DELETE CASCADE,
    daily_activity_id UUID REFERENCES public.daily_activities(id) ON DELETE CASCADE,
    training_id UUID REFERENCES public.trainings(id) ON DELETE CASCADE,
    beneficiary_id UUID NOT NULL REFERENCES public.beneficiaries(id) ON DELETE CASCADE,
    engagement_type TEXT NOT NULL DEFAULT 'DIRECT_INTERACTION' 
        CHECK (engagement_type IN ('DIRECT_INTERACTION', 'TRAINING_PARTICIPATION', 'FARM_INPUT_DISTRIBUTION', 'SHG_MEETING', 'ADVISORY_SUPPORT')),
    notes TEXT,
    recorded_by_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_activity_parent_link CHECK (
        (activity_type = 'FIELD_VISIT' AND field_visit_id IS NOT NULL) OR
        (activity_type = 'DAILY_ACTIVITY' AND daily_activity_id IS NOT NULL) OR
        (activity_type = 'TRAINING' AND training_id IS NOT NULL)
    )
);

ALTER TABLE public.activity_beneficiary_linkages ENABLE ROW LEVEL SECURITY;

-- Deduplication: A beneficiary cannot be linked multiple times to the same specific activity
CREATE UNIQUE INDEX IF NOT EXISTS uq_link_field_visit_beneficiary 
    ON public.activity_beneficiary_linkages (field_visit_id, beneficiary_id) 
    WHERE field_visit_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_link_daily_activity_beneficiary 
    ON public.activity_beneficiary_linkages (daily_activity_id, beneficiary_id) 
    WHERE daily_activity_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_link_training_beneficiary 
    ON public.activity_beneficiary_linkages (training_id, beneficiary_id) 
    WHERE training_id IS NOT NULL;


-- ----------------------------------------------------------------------------
-- 3. ACTIVITY EXTENSIONS (COMMUNITY INSTITUTION & BENEFICIARY LINKAGES)
-- ----------------------------------------------------------------------------

-- 3.1 Field Visits: Add direct primary beneficiary reference
ALTER TABLE public.field_visits
    ADD COLUMN IF NOT EXISTS beneficiary_id UUID REFERENCES public.beneficiaries(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_field_visits_beneficiary ON public.field_visits(beneficiary_id);

-- 3.2 Daily Activities (DAR): Add community institution and beneficiary linkage
ALTER TABLE public.daily_activities
    ADD COLUMN IF NOT EXISTS community_institution_id UUID REFERENCES public.community_institutions(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS beneficiary_id UUID REFERENCES public.beneficiaries(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_daily_activities_inst ON public.daily_activities(community_institution_id);
CREATE INDEX IF NOT EXISTS idx_daily_activities_beneficiary ON public.daily_activities(beneficiary_id);

-- 3.3 Training Participations: Add beneficiary linkage for community participants
ALTER TABLE public.training_participations
    ADD COLUMN IF NOT EXISTS beneficiary_id UUID REFERENCES public.beneficiaries(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_training_participations_beneficiary ON public.training_participations(beneficiary_id);


-- ----------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------

-- 4.1 Community Institutions RLS
DROP POLICY IF EXISTS "Community institutions select policy" ON public.community_institutions;
DROP POLICY IF EXISTS "Community institutions read authenticated" ON public.community_institutions;
CREATE POLICY "Community institutions select policy" ON public.community_institutions
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR public.is_mis_manager()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (district_id = ANY(public.get_auth_user_district_ids()) OR project_id = ANY(public.get_auth_user_project_ids()))
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND block_id = ANY(public.get_auth_user_block_ids())
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND (
                project_id = ANY(public.get_auth_user_project_ids())
                OR district_id = ANY(public.get_auth_user_district_ids())
                OR block_id = ANY(public.get_auth_user_block_ids())
            )
        )
    );

DROP POLICY IF EXISTS "Community institutions manage scoped" ON public.community_institutions;
DROP POLICY IF EXISTS "Community institutions manage policy" ON public.community_institutions;
CREATE POLICY "Community institutions manage policy" ON public.community_institutions
    FOR ALL TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND district_id = ANY(public.get_auth_user_district_ids())
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND block_id = ANY(public.get_auth_user_block_ids())
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND district_id = ANY(public.get_auth_user_district_ids())
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND block_id = ANY(public.get_auth_user_block_ids())
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
    );

-- 4.2 Beneficiaries RLS
DROP POLICY IF EXISTS "Beneficiaries select policy" ON public.beneficiaries;
CREATE POLICY "Beneficiaries select policy" ON public.beneficiaries
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR public.is_mis_manager()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (district_id = ANY(public.get_auth_user_district_ids()) OR project_id = ANY(public.get_auth_user_project_ids()))
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND block_id = ANY(public.get_auth_user_block_ids())
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND (
                project_id = ANY(public.get_auth_user_project_ids())
                OR district_id = ANY(public.get_auth_user_district_ids())
                OR block_id = ANY(public.get_auth_user_block_ids())
            )
        )
    );

DROP POLICY IF EXISTS "Beneficiaries insert policy" ON public.beneficiaries;
CREATE POLICY "Beneficiaries insert policy" ON public.beneficiaries
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND district_id = ANY(public.get_auth_user_district_ids())
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND block_id = ANY(public.get_auth_user_block_ids())
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
    );

DROP POLICY IF EXISTS "Beneficiaries update policy" ON public.beneficiaries;
CREATE POLICY "Beneficiaries update policy" ON public.beneficiaries
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND district_id = ANY(public.get_auth_user_district_ids())
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND block_id = ANY(public.get_auth_user_block_ids())
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND district_id = ANY(public.get_auth_user_district_ids())
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND block_id = ANY(public.get_auth_user_block_ids())
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
    );

DROP POLICY IF EXISTS "Beneficiaries delete policy" ON public.beneficiaries;
CREATE POLICY "Beneficiaries delete policy" ON public.beneficiaries
    FOR DELETE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('STATE_MANAGER', 'PROGRAMME_MANAGER')
    );

-- 4.3 Activity Beneficiary Linkages RLS
DROP POLICY IF EXISTS "Linkages select policy" ON public.activity_beneficiary_linkages;
CREATE POLICY "Linkages select policy" ON public.activity_beneficiary_linkages
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR recorded_by_id = public.get_auth_employee_id()
        OR public.get_auth_user_role() IN ('STATE_MANAGER', 'MIS_MANAGER')
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.beneficiaries b
                WHERE b.id = activity_beneficiary_linkages.beneficiary_id
                  AND b.project_id = ANY(public.get_auth_user_project_ids())
            )
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.beneficiaries b
                WHERE b.id = activity_beneficiary_linkages.beneficiary_id
                  AND (b.district_id = ANY(public.get_auth_user_district_ids()) OR b.project_id = ANY(public.get_auth_user_project_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.beneficiaries b
                WHERE b.id = activity_beneficiary_linkages.beneficiary_id
                  AND b.block_id = ANY(public.get_auth_user_block_ids())
            )
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND (
                recorded_by_id = public.get_auth_employee_id()
                OR EXISTS (
                    SELECT 1 FROM public.beneficiaries b
                    WHERE b.id = activity_beneficiary_linkages.beneficiary_id
                      AND b.block_id = ANY(public.get_auth_user_block_ids())
                )
            )
        )
    );

DROP POLICY IF EXISTS "Linkages manage policy" ON public.activity_beneficiary_linkages;
CREATE POLICY "Linkages manage policy" ON public.activity_beneficiary_linkages
    FOR ALL TO authenticated
    USING (
        public.is_super_admin()
        OR recorded_by_id = public.get_auth_employee_id()
        OR public.get_auth_user_role() IN ('STATE_MANAGER', 'PROGRAMME_MANAGER')
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.beneficiaries b
                WHERE b.id = activity_beneficiary_linkages.beneficiary_id
                  AND b.district_id = ANY(public.get_auth_user_district_ids())
            )
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.beneficiaries b
                WHERE b.id = activity_beneficiary_linkages.beneficiary_id
                  AND b.block_id = ANY(public.get_auth_user_block_ids())
            )
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR recorded_by_id = public.get_auth_employee_id()
        OR public.get_auth_user_role() IN ('STATE_MANAGER', 'PROGRAMME_MANAGER')
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.beneficiaries b
                WHERE b.id = activity_beneficiary_linkages.beneficiary_id
                  AND b.district_id = ANY(public.get_auth_user_district_ids())
            )
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.beneficiaries b
                WHERE b.id = activity_beneficiary_linkages.beneficiary_id
                  AND b.block_id = ANY(public.get_auth_user_block_ids())
            )
        )
    );

-- 4.4 Employee Project Mappings Management RLS
DROP POLICY IF EXISTS "Project mappings manage policy" ON public.employee_project_mappings;
CREATE POLICY "Project mappings manage policy" ON public.employee_project_mappings
    FOR ALL TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
    );

-- 4.5 Employee Geography Mappings Management RLS
DROP POLICY IF EXISTS "Geography mappings manage policy" ON public.employee_geography_mappings;
CREATE POLICY "Geography mappings manage policy" ON public.employee_geography_mappings
    FOR ALL TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND district_id = ANY(public.get_auth_user_district_ids())
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND district_id = ANY(public.get_auth_user_district_ids())
        )
    );


-- ----------------------------------------------------------------------------
-- 5. AUDIT LOGGING TRIGGERS
-- ----------------------------------------------------------------------------

DROP TRIGGER IF EXISTS trg_audit_beneficiaries ON public.beneficiaries;
CREATE TRIGGER trg_audit_beneficiaries
    AFTER INSERT OR UPDATE OR DELETE ON public.beneficiaries
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_activity_beneficiary_linkages ON public.activity_beneficiary_linkages;
CREATE TRIGGER trg_audit_activity_beneficiary_linkages
    AFTER INSERT OR UPDATE OR DELETE ON public.activity_beneficiary_linkages
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();


-- ----------------------------------------------------------------------------
-- 6. SEED BASELINE COMMUNITY INSTITUTIONS & BENEFICIARIES
-- ----------------------------------------------------------------------------

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM public.projects WHERE id = 'e0000001-0000-0000-0000-000000000001'
    ) AND EXISTS (
        SELECT 1 FROM public.geographic_districts WHERE id = 'd0000001-0000-0000-0000-000000000001'
    ) THEN
        -- Seed Gujarat Community Institutions (SHGs, FPOs, VOs)
        INSERT INTO public.community_institutions (
    id, project_id, district_id, block_id, village_id, institution_type, institution_name, registration_code, formation_date, total_members, is_active
) VALUES
    (
        'a1000001-0000-0000-0000-000000000001',
        'e0000001-0000-0000-0000-000000000001', -- SSP 2.0
        'd0000001-0000-0000-0000-000000000001', -- Dahod
        'b0000001-0000-0000-0000-000000000002', -- Jhalod
        'c0000001-0000-0000-0000-000000000003', -- Limdi
        'SHG',
        'Saraswati Mahila Swayam Sahayata Samuh',
        'SHG-GJ-DAH-JHA-001',
        '2024-05-15',
        12,
        TRUE
    ),
    (
        'a1000001-0000-0000-0000-000000000002',
        'e0000001-0000-0000-0000-000000000001', -- SSP 2.0
        'd0000001-0000-0000-0000-000000000001', -- Dahod
        'b0000001-0000-0000-0000-000000000001', -- Garbada
        'c0000001-0000-0000-0000-000000000001', -- Gangardi
        'SHG',
        'Lakshmi Mahila Livelihoods SHG',
        'SHG-GJ-DAH-GAR-002',
        '2024-06-20',
        15,
        TRUE
    ),
    (
        'a1000001-0000-0000-0000-000000000003',
        'e0000001-0000-0000-0000-000000000001', -- SSP 2.0
        'd0000001-0000-0000-0000-000000000001', -- Dahod
        'b0000001-0000-0000-0000-000000000002', -- Jhalod
        NULL,
        'FPO',
        'Dahod Tribal Organic Farmer Producer Co. Ltd.',
        'FPO-GJ-DAH-001',
        '2023-11-10',
        350,
        TRUE
    ),
    (
        'a1000001-0000-0000-0000-000000000004',
        'e0000001-0000-0000-0000-000000000001', -- SSP 2.0
        'd0000001-0000-0000-0000-000000000002', -- Panchmahal
        'b0000001-0000-0000-0000-000000000003', -- Godhra
        NULL,
        'FPO',
        'Panchmahal Agro Producers Company Ltd.',
        'FPO-GJ-PAN-001',
        '2024-01-18',
        220,
        TRUE
    )
ON CONFLICT (registration_code) DO NOTHING;

-- Seed Sample Community Beneficiaries (SSP 2.0 Women SHG Members & Smallholders)
INSERT INTO public.beneficiaries (
    id, beneficiary_code, full_name, project_id, district_id, block_id, village_id, community_institution_id, contact_phone, gender, category, is_active
) VALUES
    (
        'a2000001-0000-0000-0000-000000000001',
        'BEN-GJ-DAH-001',
        'Geetaben Ramesh Vasava',
        'e0000001-0000-0000-0000-000000000001',
        'd0000001-0000-0000-0000-000000000001',
        'b0000001-0000-0000-0000-000000000002',
        'c0000001-0000-0000-0000-000000000003',
        'a1000001-0000-0000-0000-000000000001',
        '+919876543210',
        'FEMALE',
        'WOMEN_EMPOWERMENT',
        TRUE
    ),
    (
        'a2000001-0000-0000-0000-000000000002',
        'BEN-GJ-DAH-002',
        'Kailashben Dinesh Ninama',
        'e0000001-0000-0000-0000-000000000001',
        'd0000001-0000-0000-0000-000000000001',
        'b0000001-0000-0000-0000-000000000002',
        'c0000001-0000-0000-0000-000000000003',
        'a1000001-0000-0000-0000-000000000001',
        '+919876543211',
        'FEMALE',
        'LIVELIHOODS',
        TRUE
    ),
    (
        'a2000001-0000-0000-0000-000000000003',
        'BEN-GJ-DAH-003',
        'Pravinbhai Somabhai Baria',
        'e0000001-0000-0000-0000-000000000001',
        'd0000001-0000-0000-0000-000000000001',
        'b0000001-0000-0000-0000-000000000001',
        'c0000001-0000-0000-0000-000000000001',
        'a1000001-0000-0000-0000-000000000002',
        '+919876543212',
        'MALE',
        'AGRICULTURE',
        TRUE
    ),
    (
        'a2000001-0000-0000-0000-000000000004',
        'BEN-GJ-DAH-004',
        'Hansaben Bharat Damor',
        'e0000001-0000-0000-0000-000000000001',
        'd0000001-0000-0000-0000-000000000001',
        'b0000001-0000-0000-0000-000000000002',
        'c0000001-0000-0000-0000-000000000003',
        'a1000001-0000-0000-0000-000000000003',
        '+919876543213',
        'FEMALE',
        'LIVESTOCK',
        TRUE
    )
ON CONFLICT (beneficiary_code) DO NOTHING;
    END IF;
END $$;


-- ============================================================================
-- PHASE 12: MEETINGS, EXTERNAL STAKEHOLDER MEETINGS & ACTION TRACKING
-- ============================================================================
-- ============================================================================
-- Migration: 20261108000002_phase12_meetings_and_action_tracking.sql
-- Description: Phase 12 - Internal Meetings, External Stakeholder Meetings & Action Tracking
--
-- Implements:
-- 1. Meetings Master Table (Internal & External Convergence Meetings)
-- 2. Meeting Participants Table (Internal staff links & External stakeholders)
-- 3. Meeting Action Items Table (Independent action lifecycle, status & due dates)
-- 4. Meeting History Audit Trail (Lifecycle events, assignments, status transitions)
-- 5. Daily Activity Association Junction Table (meeting_daily_activities)
-- 6. Trigger Functions: Automatic History Logging, Action Assignment Guard, Closure & Reopening Rules
-- 7. Scope-Enforced Row Level Security (RLS) across All Tables
-- 8. Audit Logging Triggers via public.fn_record_audit_log()
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. MEETINGS MASTER TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.meetings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    meeting_type TEXT NOT NULL CHECK (meeting_type IN ('INTERNAL', 'EXTERNAL')),
    title TEXT NOT NULL,
    scheduled_at TIMESTAMPTZ NOT NULL,
    duration_minutes INTEGER CHECK (duration_minutes IS NULL OR duration_minutes > 0),
    meeting_mode TEXT NOT NULL DEFAULT 'IN_PERSON' CHECK (meeting_mode IN ('IN_PERSON', 'VIRTUAL', 'HYBRID')),
    location TEXT,
    purpose TEXT,
    agenda TEXT,
    discussion_notes TEXT,
    outcomes TEXT,
    decisions TEXT,
    status TEXT NOT NULL DEFAULT 'SCHEDULED' 
        CHECK (status IN ('DRAFT', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE RESTRICT,
    district_id UUID NOT NULL REFERENCES public.geographic_districts(id) ON DELETE RESTRICT,
    block_id UUID REFERENCES public.geographic_blocks(id) ON DELETE SET NULL,
    community_institution_id UUID REFERENCES public.community_institutions(id) ON DELETE SET NULL,
    created_by_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    closed_at TIMESTAMPTZ,
    closed_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    closure_notes TEXT,
    reopened_at TIMESTAMPTZ,
    reopened_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    reopening_notes TEXT,
    client_mutation_id UUID
);

ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;

-- Updated At Trigger
DROP TRIGGER IF EXISTS trg_set_updated_at_meetings ON public.meetings;
CREATE TRIGGER trg_set_updated_at_meetings
    BEFORE UPDATE ON public.meetings
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

-- Indexes for Scoped Querying & Idempotency
CREATE INDEX IF NOT EXISTS idx_meetings_project_geo 
    ON public.meetings (project_id, district_id, block_id);

CREATE INDEX IF NOT EXISTS idx_meetings_status_date 
    ON public.meetings (status, scheduled_at DESC);

CREATE INDEX IF NOT EXISTS idx_meetings_creator 
    ON public.meetings (created_by_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_meetings_client_mutation_id 
    ON public.meetings (client_mutation_id) 
    WHERE client_mutation_id IS NOT NULL;


-- ----------------------------------------------------------------------------
-- 2. MEETING PARTICIPANTS TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.meeting_participants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    meeting_id UUID NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
    participant_type TEXT NOT NULL CHECK (participant_type IN ('INTERNAL', 'EXTERNAL')),
    employee_id UUID REFERENCES public.employees(id) ON DELETE CASCADE,
    external_name TEXT,
    external_organization TEXT,
    external_designation TEXT,
    external_contact_phone TEXT,
    external_email TEXT,
    attendance_status TEXT NOT NULL DEFAULT 'ATTENDED' 
        CHECK (attendance_status IN ('INVITED', 'ATTENDED', 'ABSENT', 'EXCUSED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_participant_identity CHECK (
        (participant_type = 'INTERNAL' AND employee_id IS NOT NULL) OR
        (participant_type = 'EXTERNAL' AND external_name IS NOT NULL AND length(trim(external_name)) > 0)
    )
);

ALTER TABLE public.meeting_participants ENABLE ROW LEVEL SECURITY;

-- Deduplication: Internal employee cannot be added twice to same meeting
CREATE UNIQUE INDEX IF NOT EXISTS uq_meeting_internal_participant 
    ON public.meeting_participants (meeting_id, employee_id) 
    WHERE participant_type = 'INTERNAL' AND employee_id IS NOT NULL;

-- Deduplication: External participant cannot be added twice with same name & org
CREATE UNIQUE INDEX IF NOT EXISTS uq_meeting_external_participant 
    ON public.meeting_participants (meeting_id, lower(trim(external_name)), coalesce(lower(trim(external_organization)), '')) 
    WHERE participant_type = 'EXTERNAL';

CREATE INDEX IF NOT EXISTS idx_meeting_participants_emp 
    ON public.meeting_participants (employee_id) 
    WHERE employee_id IS NOT NULL;


-- ----------------------------------------------------------------------------
-- 3. MEETING ACTION ITEMS TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.meeting_action_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    meeting_id UUID NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
    action_description TEXT NOT NULL,
    assigned_employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    assigned_by_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    due_date DATE NOT NULL,
    priority TEXT NOT NULL DEFAULT 'MEDIUM' 
        CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
    status TEXT NOT NULL DEFAULT 'OPEN' 
        CHECK (status IN ('OPEN', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED')),
    progress_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMPTZ,
    completed_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    completion_notes TEXT,
    client_mutation_id UUID
);

ALTER TABLE public.meeting_action_items ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_meeting_action_items ON public.meeting_action_items;
CREATE TRIGGER trg_set_updated_at_meeting_action_items
    BEFORE UPDATE ON public.meeting_action_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

-- Indexes for Action Tracking & Overdue Monitoring
CREATE INDEX IF NOT EXISTS idx_meeting_actions_assigned 
    ON public.meeting_action_items (assigned_employee_id, status);

CREATE INDEX IF NOT EXISTS idx_meeting_actions_due_status 
    ON public.meeting_action_items (status, due_date);

CREATE INDEX IF NOT EXISTS idx_meeting_actions_meeting 
    ON public.meeting_action_items (meeting_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_meeting_actions_mutation 
    ON public.meeting_action_items (client_mutation_id) 
    WHERE client_mutation_id IS NOT NULL;


-- ----------------------------------------------------------------------------
-- 4. MEETING HISTORY AUDIT TRAIL
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.meeting_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    meeting_id UUID NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
    action_item_id UUID REFERENCES public.meeting_action_items(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL 
        CHECK (event_type IN (
            'CREATED', 'UPDATED', 'STATUS_CHANGED', 
            'PARTICIPANT_ADDED', 'PARTICIPANT_REMOVED', 
            'ACTION_CREATED', 'ACTION_REASSIGNED', 'ACTION_STATUS_CHANGED', 
            'CLOSED', 'REOPENED', 'CANCELLED'
        )),
    actor_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE public.meeting_history ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_meeting_history_meeting 
    ON public.meeting_history (meeting_id, created_at DESC);


-- ----------------------------------------------------------------------------
-- 5. DAILY ACTIVITY ASSOCIATION JUNCTION TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.meeting_daily_activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    meeting_id UUID NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
    daily_activity_id UUID NOT NULL REFERENCES public.daily_activities(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (meeting_id, daily_activity_id)
);

ALTER TABLE public.meeting_daily_activities ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_meeting_daily_act_act 
    ON public.meeting_daily_activities (daily_activity_id);


-- ----------------------------------------------------------------------------
-- 6. TRIGGER FUNCTIONS: INTEGRITY, LIFECYCLE & AUDIT LOGGING
-- ----------------------------------------------------------------------------

-- 6.1 Meeting Closure, Reopening & Immutability Rules
CREATE OR REPLACE FUNCTION public.fn_meeting_lifecycle_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_auth_emp_id UUID;
    v_auth_role TEXT;
    v_is_super BOOLEAN;
BEGIN
    v_auth_emp_id := public.get_auth_employee_id();
    v_auth_role := public.get_auth_user_role();
    v_is_super := public.is_super_admin();

    -- On INSERT: Set created_by_id if not present
    IF TG_OP = 'INSERT' THEN
        IF NEW.created_by_id IS NULL THEN
            IF v_auth_emp_id IS NOT NULL THEN
                NEW.created_by_id := v_auth_emp_id;
            ELSE
                RAISE EXCEPTION 'Creator employee identification required for meeting creation.';
            END IF;
        END IF;
        RETURN NEW;
    END IF;

    -- On UPDATE:
    IF TG_OP = 'UPDATE' THEN
        -- Prevent modification of closed or cancelled meetings unless authorized manager is reopening
        IF OLD.status IN ('COMPLETED', 'CANCELLED') THEN
            -- Allow reopening transition: OLD in ('COMPLETED','CANCELLED') -> NEW IN ('SCHEDULED', 'IN_PROGRESS')
            IF NEW.status IN ('SCHEDULED', 'IN_PROGRESS') THEN
                -- Only Super Admin, State Manager, Programme Manager, or District Manager can reopen
                IF NOT (
                    v_is_super 
                    OR v_auth_role IN ('STATE_MANAGER', 'PROGRAMME_MANAGER', 'DISTRICT_MANAGER')
                ) THEN
                    RAISE EXCEPTION 'Unauthorized: Ordinary employees cannot reopen closed or cancelled meetings.';
                END IF;

                IF NEW.reopening_notes IS NULL OR length(trim(NEW.reopening_notes)) < 3 THEN
                    RAISE EXCEPTION 'Reopening notes explaining rationale are mandatory.';
                END IF;

                -- Stamp reopening details
                NEW.reopened_at := CURRENT_TIMESTAMP;
                NEW.reopened_by_id := coalesce(v_auth_emp_id, OLD.created_by_id);
            ELSIF NOT v_is_super THEN
                -- Direct edit of closed meeting without reopening is prohibited
                RAISE EXCEPTION 'Meeting is closed or cancelled. Reopening by authorized manager required before modifications.';
            END IF;
        END IF;

        -- Meeting Closure Transition: -> 'COMPLETED'
        IF NEW.status = 'COMPLETED' AND OLD.status != 'COMPLETED' THEN
            -- Validate closure authorization
            IF NOT (
                v_is_super
                OR v_auth_role IN ('STATE_MANAGER', 'PROGRAMME_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            ) THEN
                RAISE EXCEPTION 'Unauthorized: Insufficient privileges to close meeting. Manager authorization required.';
            END IF;

            IF NEW.closure_notes IS NULL OR length(trim(NEW.closure_notes)) < 3 THEN
                RAISE EXCEPTION 'Closure notes are mandatory when marking meeting completed.';
            END IF;

            NEW.closed_at := coalesce(NEW.closed_at, CURRENT_TIMESTAMP);
            NEW.closed_by_id := coalesce(NEW.closed_by_id, v_auth_emp_id, OLD.created_by_id);
        END IF;

        -- Prevent tampering with immutable audit fields
        NEW.created_by_id := OLD.created_by_id;
        NEW.created_at := OLD.created_at;

        RETURN NEW;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_meeting_lifecycle ON public.meetings;
CREATE TRIGGER trg_meeting_lifecycle
    BEFORE INSERT OR UPDATE ON public.meetings
    FOR EACH ROW EXECUTE FUNCTION public.fn_meeting_lifecycle_guard();


-- 6.2 Action Item Assignment & Employee Update Guard
CREATE OR REPLACE FUNCTION public.fn_meeting_action_item_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_auth_emp_id UUID;
    v_auth_role TEXT;
    v_is_super BOOLEAN;
    v_meeting_creator UUID;
    v_meeting_status TEXT;
BEGIN
    v_auth_emp_id := public.get_auth_employee_id();
    v_auth_role := public.get_auth_user_role();
    v_is_super := public.is_super_admin();

    -- Fetch parent meeting status and creator
    SELECT created_by_id, status INTO v_meeting_creator, v_meeting_status
    FROM public.meetings WHERE id = coalesce(NEW.meeting_id, OLD.meeting_id);

    IF TG_OP = 'INSERT' THEN
        -- Prevent adding action items to closed or cancelled meetings unless super admin
        IF v_meeting_status IN ('COMPLETED', 'CANCELLED') AND NOT v_is_super THEN
            RAISE EXCEPTION 'Cannot add action items to a closed or cancelled meeting. Reopen meeting first.';
        END IF;

        -- Default assigned_by_id to authenticated employee
        IF NEW.assigned_by_id IS NULL THEN
            NEW.assigned_by_id := coalesce(v_auth_emp_id, v_meeting_creator);
        END IF;

        -- Auto-stamp completion if created directly in COMPLETED status
        IF NEW.status = 'COMPLETED' AND NEW.completed_at IS NULL THEN
            NEW.completed_at := CURRENT_TIMESTAMP;
            NEW.completed_by_id := coalesce(v_auth_emp_id, NEW.assigned_employee_id);
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        -- If user is the assigned employee updating their action item
        IF v_auth_emp_id = OLD.assigned_employee_id AND NOT (
            v_is_super 
            OR v_auth_role IN ('STATE_MANAGER', 'PROGRAMME_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            OR v_auth_emp_id = v_meeting_creator
        ) THEN
            -- Assigned employee can only update status, progress_notes, completion_notes, completed_at
            -- They CANNOT change meeting_id, assigned_employee_id, assigned_by_id, due_date, action_description, priority
            IF (NEW.assigned_employee_id != OLD.assigned_employee_id) THEN
                RAISE EXCEPTION 'Unauthorized: Assigned employee cannot reassign action item. Manager authorization required.';
            END IF;
            IF (NEW.due_date != OLD.due_date) THEN
                RAISE EXCEPTION 'Unauthorized: Assigned employee cannot revise due date. Manager authorization required.';
            END IF;
            IF (NEW.meeting_id != OLD.meeting_id) THEN
                RAISE EXCEPTION 'Unauthorized: Action item cannot be moved to another meeting.';
            END IF;
        END IF;

        -- Handle completion timestamp & user
        IF NEW.status = 'COMPLETED' AND OLD.status != 'COMPLETED' THEN
            NEW.completed_at := coalesce(NEW.completed_at, CURRENT_TIMESTAMP);
            NEW.completed_by_id := coalesce(NEW.completed_by_id, v_auth_emp_id, NEW.assigned_employee_id);
        ELSIF NEW.status != 'COMPLETED' AND OLD.status = 'COMPLETED' THEN
            NEW.completed_at := NULL;
            NEW.completed_by_id := NULL;
        END IF;

        -- Immutable audit fields
        NEW.created_at := OLD.created_at;

        RETURN NEW;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_meeting_action_item_guard ON public.meeting_action_items;
CREATE TRIGGER trg_meeting_action_item_guard
    BEFORE INSERT OR UPDATE ON public.meeting_action_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_meeting_action_item_guard();


-- 6.3 Automatic Meeting History Logging Trigger Function
CREATE OR REPLACE FUNCTION public.fn_record_meeting_history()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor_id UUID;
    v_event_type TEXT;
    v_details JSONB := '{}'::jsonb;
BEGIN
    v_actor_id := public.get_auth_employee_id();

    IF TG_TABLE_NAME = 'meetings' THEN
        IF TG_OP = 'INSERT' THEN
            v_event_type := 'CREATED';
            v_details := jsonb_build_object(
                'title', NEW.title,
                'meeting_type', NEW.meeting_type,
                'status', NEW.status,
                'scheduled_at', NEW.scheduled_at
            );
            INSERT INTO public.meeting_history (meeting_id, event_type, actor_id, details)
            VALUES (NEW.id, v_event_type, coalesce(v_actor_id, NEW.created_by_id), v_details);

        ELSIF TG_OP = 'UPDATE' THEN
            IF NEW.status != OLD.status THEN
                IF NEW.status = 'COMPLETED' THEN
                    v_event_type := 'CLOSED';
                ELSIF NEW.status = 'CANCELLED' THEN
                    v_event_type := 'CANCELLED';
                ELSIF OLD.status IN ('COMPLETED', 'CANCELLED') AND NEW.status IN ('SCHEDULED', 'IN_PROGRESS') THEN
                    v_event_type := 'REOPENED';
                ELSE
                    v_event_type := 'STATUS_CHANGED';
                END IF;
                v_details := jsonb_build_object(
                    'old_status', OLD.status,
                    'new_status', NEW.status,
                    'notes', coalesce(NEW.closure_notes, NEW.reopening_notes)
                );
            ELSE
                v_event_type := 'UPDATED';
                v_details := jsonb_build_object(
                    'title', NEW.title,
                    'scheduled_at', NEW.scheduled_at,
                    'location', NEW.location
                );
            END IF;

            INSERT INTO public.meeting_history (meeting_id, event_type, actor_id, details)
            VALUES (NEW.id, v_event_type, coalesce(v_actor_id, NEW.created_by_id), v_details);
        END IF;

    ELSIF TG_TABLE_NAME = 'meeting_participants' THEN
        IF TG_OP = 'INSERT' THEN
            v_event_type := 'PARTICIPANT_ADDED';
            v_details := jsonb_build_object(
                'participant_type', NEW.participant_type,
                'employee_id', NEW.employee_id,
                'external_name', NEW.external_name,
                'attendance_status', NEW.attendance_status
            );
            INSERT INTO public.meeting_history (meeting_id, event_type, actor_id, details)
            VALUES (NEW.meeting_id, v_event_type, v_actor_id, v_details);

        ELSIF TG_OP = 'DELETE' THEN
            v_event_type := 'PARTICIPANT_REMOVED';
            v_details := jsonb_build_object(
                'participant_type', OLD.participant_type,
                'employee_id', OLD.employee_id,
                'external_name', OLD.external_name
            );
            INSERT INTO public.meeting_history (meeting_id, event_type, actor_id, details)
            VALUES (OLD.meeting_id, v_event_type, v_actor_id, v_details);
        END IF;

    ELSIF TG_TABLE_NAME = 'meeting_action_items' THEN
        IF TG_OP = 'INSERT' THEN
            v_event_type := 'ACTION_CREATED';
            v_details := jsonb_build_object(
                'action_id', NEW.id,
                'description', NEW.action_description,
                'assigned_employee_id', NEW.assigned_employee_id,
                'due_date', NEW.due_date,
                'priority', NEW.priority,
                'status', NEW.status
            );
            INSERT INTO public.meeting_history (meeting_id, action_item_id, event_type, actor_id, details)
            VALUES (NEW.meeting_id, NEW.id, v_event_type, coalesce(v_actor_id, NEW.assigned_by_id), v_details);

        ELSIF TG_OP = 'UPDATE' THEN
            IF NEW.assigned_employee_id != OLD.assigned_employee_id THEN
                v_event_type := 'ACTION_REASSIGNED';
                v_details := jsonb_build_object(
                    'action_id', NEW.id,
                    'old_assigned_employee_id', OLD.assigned_employee_id,
                    'new_assigned_employee_id', NEW.assigned_employee_id
                );
            ELSIF NEW.status != OLD.status THEN
                v_event_type := 'ACTION_STATUS_CHANGED';
                v_details := jsonb_build_object(
                    'action_id', NEW.id,
                    'old_status', OLD.status,
                    'new_status', NEW.status,
                    'completion_notes', NEW.completion_notes
                );
            ELSE
                v_event_type := 'UPDATED';
                v_details := jsonb_build_object(
                    'action_id', NEW.id,
                    'due_date', NEW.due_date,
                    'progress_notes', NEW.progress_notes
                );
            END IF;

            INSERT INTO public.meeting_history (meeting_id, action_item_id, event_type, actor_id, details)
            VALUES (NEW.meeting_id, NEW.id, v_event_type, v_actor_id, v_details);
        END IF;
    END IF;

    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_history_meetings ON public.meetings;
CREATE TRIGGER trg_history_meetings
    AFTER INSERT OR UPDATE ON public.meetings
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_meeting_history();

DROP TRIGGER IF EXISTS trg_history_participants ON public.meeting_participants;
CREATE TRIGGER trg_history_participants
    AFTER INSERT OR DELETE ON public.meeting_participants
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_meeting_history();

DROP TRIGGER IF EXISTS trg_history_action_items ON public.meeting_action_items;
CREATE TRIGGER trg_history_action_items
    AFTER INSERT OR UPDATE ON public.meeting_action_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_meeting_history();


-- ----------------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------

-- Helper function to prevent circular RLS recursion between meetings and participants/actions
CREATE OR REPLACE FUNCTION public.fn_is_meeting_participant_or_assignee(p_meeting_id UUID, p_emp_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT (
        EXISTS (
            SELECT 1 FROM public.meeting_participants
            WHERE meeting_id = p_meeting_id AND employee_id = p_emp_id
        ) OR EXISTS (
            SELECT 1 FROM public.meeting_action_items
            WHERE meeting_id = p_meeting_id AND assigned_employee_id = p_emp_id
        )
    );
$$;

-- 7.1 Meetings RLS
DROP POLICY IF EXISTS "Meetings select policy" ON public.meetings;
CREATE POLICY "Meetings select policy" ON public.meetings
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR public.is_mis_manager()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (district_id = ANY(public.get_auth_user_district_ids()) OR project_id = ANY(public.get_auth_user_project_ids()))
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND (
                created_by_id = public.get_auth_employee_id()
                OR public.fn_is_meeting_participant_or_assignee(meetings.id, public.get_auth_employee_id())
                OR (
                    project_id = ANY(public.get_auth_user_project_ids())
                    AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
                )
            )
        )
    );

DROP POLICY IF EXISTS "Meetings insert policy" ON public.meetings;
CREATE POLICY "Meetings insert policy" ON public.meetings
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (district_id = ANY(public.get_auth_user_district_ids()) OR project_id = ANY(public.get_auth_user_project_ids()))
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND created_by_id = public.get_auth_employee_id()
            AND project_id = ANY(public.get_auth_user_project_ids())
            AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
        )
    );

DROP POLICY IF EXISTS "Meetings update policy" ON public.meetings;
CREATE POLICY "Meetings update policy" ON public.meetings
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (district_id = ANY(public.get_auth_user_district_ids()) OR project_id = ANY(public.get_auth_user_project_ids()))
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND created_by_id = public.get_auth_employee_id()
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (district_id = ANY(public.get_auth_user_district_ids()) OR project_id = ANY(public.get_auth_user_project_ids()))
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND created_by_id = public.get_auth_employee_id()
        )
    );

DROP POLICY IF EXISTS "Meetings delete policy" ON public.meetings;
CREATE POLICY "Meetings delete policy" ON public.meetings
    FOR DELETE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
    );


-- 7.2 Meeting Participants RLS
DROP POLICY IF EXISTS "Meeting participants select policy" ON public.meeting_participants;
CREATE POLICY "Meeting participants select policy" ON public.meeting_participants
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_participants.meeting_id
        )
    );

DROP POLICY IF EXISTS "Meeting participants manage policy" ON public.meeting_participants;
CREATE POLICY "Meeting participants manage policy" ON public.meeting_participants
    FOR ALL TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_participants.meeting_id
              AND (
                  m.created_by_id = public.get_auth_employee_id()
                  OR (
                      public.get_auth_user_role() = 'PROGRAMME_MANAGER'
                      AND m.project_id = ANY(public.get_auth_user_project_ids())
                  )
                  OR (
                      public.get_auth_user_role() = 'DISTRICT_MANAGER'
                      AND m.district_id = ANY(public.get_auth_user_district_ids())
                  )
                  OR (
                      public.get_auth_user_role() = 'BLOCK_MANAGER'
                      AND m.block_id = ANY(public.get_auth_user_block_ids())
                  )
              )
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_participants.meeting_id
              AND (
                  m.created_by_id = public.get_auth_employee_id()
                  OR (
                      public.get_auth_user_role() = 'PROGRAMME_MANAGER'
                      AND m.project_id = ANY(public.get_auth_user_project_ids())
                  )
                  OR (
                      public.get_auth_user_role() = 'DISTRICT_MANAGER'
                      AND m.district_id = ANY(public.get_auth_user_district_ids())
                  )
                  OR (
                      public.get_auth_user_role() = 'BLOCK_MANAGER'
                      AND m.block_id = ANY(public.get_auth_user_block_ids())
                  )
              )
        )
    );


-- 7.3 Meeting Action Items RLS
DROP POLICY IF EXISTS "Meeting action items select policy" ON public.meeting_action_items;
CREATE POLICY "Meeting action items select policy" ON public.meeting_action_items
    FOR SELECT TO authenticated
    USING (
        assigned_employee_id = public.get_auth_employee_id()
        OR assigned_by_id = public.get_auth_employee_id()
        OR public.is_super_admin()
        OR public.is_mis_manager()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_action_items.meeting_id
        )
    );

DROP POLICY IF EXISTS "Meeting action items insert policy" ON public.meeting_action_items;
CREATE POLICY "Meeting action items insert policy" ON public.meeting_action_items
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_action_items.meeting_id
              AND (
                  m.created_by_id = public.get_auth_employee_id()
                  OR (
                      public.get_auth_user_role() = 'PROGRAMME_MANAGER'
                      AND m.project_id = ANY(public.get_auth_user_project_ids())
                  )
                  OR (
                      public.get_auth_user_role() = 'DISTRICT_MANAGER'
                      AND m.district_id = ANY(public.get_auth_user_district_ids())
                  )
                  OR (
                      public.get_auth_user_role() = 'BLOCK_MANAGER'
                      AND m.block_id = ANY(public.get_auth_user_block_ids())
                  )
              )
        )
    );

DROP POLICY IF EXISTS "Meeting action items update policy" ON public.meeting_action_items;
CREATE POLICY "Meeting action items update policy" ON public.meeting_action_items
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR assigned_employee_id = public.get_auth_employee_id()
        OR assigned_by_id = public.get_auth_employee_id()
        OR EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_action_items.meeting_id
              AND (
                  m.created_by_id = public.get_auth_employee_id()
                  OR (
                      public.get_auth_user_role() = 'PROGRAMME_MANAGER'
                      AND m.project_id = ANY(public.get_auth_user_project_ids())
                  )
                  OR (
                      public.get_auth_user_role() = 'DISTRICT_MANAGER'
                      AND m.district_id = ANY(public.get_auth_user_district_ids())
                  )
                  OR (
                      public.get_auth_user_role() = 'BLOCK_MANAGER'
                      AND m.block_id = ANY(public.get_auth_user_block_ids())
                  )
              )
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR assigned_employee_id = public.get_auth_employee_id()
        OR assigned_by_id = public.get_auth_employee_id()
        OR EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_action_items.meeting_id
              AND (
                  m.created_by_id = public.get_auth_employee_id()
                  OR (
                      public.get_auth_user_role() = 'PROGRAMME_MANAGER'
                      AND m.project_id = ANY(public.get_auth_user_project_ids())
                  )
                  OR (
                      public.get_auth_user_role() = 'DISTRICT_MANAGER'
                      AND m.district_id = ANY(public.get_auth_user_district_ids())
                  )
                  OR (
                      public.get_auth_user_role() = 'BLOCK_MANAGER'
                      AND m.block_id = ANY(public.get_auth_user_block_ids())
                  )
              )
        )
    );

DROP POLICY IF EXISTS "Meeting action items delete policy" ON public.meeting_action_items;
CREATE POLICY "Meeting action items delete policy" ON public.meeting_action_items
    FOR DELETE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_action_items.meeting_id
              AND (
                  m.created_by_id = public.get_auth_employee_id()
                  OR (
                      public.get_auth_user_role() = 'PROGRAMME_MANAGER'
                      AND m.project_id = ANY(public.get_auth_user_project_ids())
                  )
              )
        )
    );


-- 7.4 Meeting History RLS (Append-Only Audit Trail)
DROP POLICY IF EXISTS "Meeting history select policy" ON public.meeting_history;
CREATE POLICY "Meeting history select policy" ON public.meeting_history
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_history.meeting_id
        )
    );

DROP POLICY IF EXISTS "Meeting history insert policy" ON public.meeting_history;
CREATE POLICY "Meeting history insert policy" ON public.meeting_history
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR actor_id = public.get_auth_employee_id()
        OR EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_history.meeting_id
        )
    );

-- Immutable: UPDATE and DELETE are revoked and blocked for non-super-admins
DROP POLICY IF EXISTS "Meeting history modify policy" ON public.meeting_history;
CREATE POLICY "Meeting history modify policy" ON public.meeting_history
    FOR UPDATE TO authenticated
    USING (public.is_super_admin())
    WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "Meeting history delete policy" ON public.meeting_history;
CREATE POLICY "Meeting history delete policy" ON public.meeting_history
    FOR DELETE TO authenticated
    USING (public.is_super_admin());

REVOKE TRUNCATE, UPDATE, DELETE ON public.meeting_history FROM PUBLIC, authenticated, anon;


-- 7.5 Meeting Daily Activities RLS
DROP POLICY IF EXISTS "Meeting daily activities select policy" ON public.meeting_daily_activities;
CREATE POLICY "Meeting daily activities select policy" ON public.meeting_daily_activities
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_daily_activities.meeting_id
        )
        OR EXISTS (
            SELECT 1 FROM public.daily_activities da
            WHERE da.id = meeting_daily_activities.daily_activity_id
        )
    );

DROP POLICY IF EXISTS "Meeting daily activities manage policy" ON public.meeting_daily_activities;
CREATE POLICY "Meeting daily activities manage policy" ON public.meeting_daily_activities
    FOR ALL TO authenticated
    USING (
        public.is_super_admin()
        OR EXISTS (
            SELECT 1 FROM public.daily_activities da
            WHERE da.id = meeting_daily_activities.daily_activity_id
              AND da.employee_id = public.get_auth_employee_id()
        )
        OR EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_daily_activities.meeting_id
              AND m.created_by_id = public.get_auth_employee_id()
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR EXISTS (
            SELECT 1 FROM public.daily_activities da
            WHERE da.id = meeting_daily_activities.daily_activity_id
              AND da.employee_id = public.get_auth_employee_id()
        )
        OR EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_daily_activities.meeting_id
              AND m.created_by_id = public.get_auth_employee_id()
        )
    );


-- ----------------------------------------------------------------------------
-- 8. SYSTEM AUDIT LOGGING TRIGGERS
-- ----------------------------------------------------------------------------

DROP TRIGGER IF EXISTS trg_audit_meetings ON public.meetings;
CREATE TRIGGER trg_audit_meetings
    AFTER INSERT OR UPDATE OR DELETE ON public.meetings
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_meeting_action_items ON public.meeting_action_items;
CREATE TRIGGER trg_audit_meeting_action_items
    AFTER INSERT OR UPDATE OR DELETE ON public.meeting_action_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_meeting_participants ON public.meeting_participants;
CREATE TRIGGER trg_audit_meeting_participants
    AFTER INSERT OR UPDATE OR DELETE ON public.meeting_participants
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();
-- ============================================================================
-- Migration: 20261108000003_phase12_1_security_hardening.sql
-- Description: Phase 12.1 - Security Hardening & Data Integrity Remediation
--
-- Remediates:
-- 1. SEC-12-01: Harden fn_is_meeting_participant_or_assignee & restrict execution
-- 2. SEC-12-02: Implement fn_meeting_participant_guard to enforce post-closure immutability
-- 3. SEC-12-03: Revoke direct client INSERT on meeting_history & preserve trigger logging
-- 4. SEC-12-04: Action item separation of duties (freeze description/priority for assignees)
-- 5. SEC-12-05: Enforce active employee validation on action assignments & reassignments
-- 6. SEC-12-06: Strict Block Manager scoping on meetings (prevent cross-block mutations)
-- 7. SEC-12-07: Freeze project_id, district_id, and block_id in fn_meeting_lifecycle_guard
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. SEC-12-01: HARDEN fn_is_meeting_participant_or_assignee
-- ----------------------------------------------------------------------------

-- Revoke default public execution privilege
REVOKE EXECUTE ON FUNCTION public.fn_is_meeting_participant_or_assignee(UUID, UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_is_meeting_participant_or_assignee(UUID, UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_is_meeting_participant_or_assignee(UUID, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_is_meeting_participant_or_assignee(p_meeting_id UUID, p_emp_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_emp_id UUID;
BEGIN
    -- Defensive guard against null inputs
    IF p_meeting_id IS NULL OR p_emp_id IS NULL THEN
        RETURN FALSE;
    END IF;

    v_caller_emp_id := public.get_auth_employee_id();

    -- Anti-probing: Callers may only query their own participation or assignment,
    -- unless caller is a Super Admin.
    IF NOT (public.is_super_admin() OR (v_caller_emp_id IS NOT NULL AND v_caller_emp_id = p_emp_id)) THEN
        RETURN FALSE;
    END IF;

    RETURN (
        EXISTS (
            SELECT 1 FROM public.meeting_participants
            WHERE meeting_id = p_meeting_id AND employee_id = p_emp_id
        ) OR EXISTS (
            SELECT 1 FROM public.meeting_action_items
            WHERE meeting_id = p_meeting_id AND assigned_employee_id = p_emp_id
        )
    );
END;
$$;


-- ----------------------------------------------------------------------------
-- 2. SEC-12-02: POST-CLOSURE PARTICIPANT IMMUTABILITY GUARD
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_meeting_participant_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_meeting_id UUID;
    v_meeting_status TEXT;
    v_is_super BOOLEAN;
BEGIN
    v_is_super := public.is_super_admin();
    v_meeting_id := coalesce(NEW.meeting_id, OLD.meeting_id);

    SELECT status INTO v_meeting_status
    FROM public.meetings 
    WHERE id = v_meeting_id;

    IF v_meeting_status IS NULL THEN
        RAISE EXCEPTION 'Associated meeting not found.';
    END IF;

    -- Block any participant additions, deletions, or updates if meeting is closed or cancelled
    IF v_meeting_status IN ('COMPLETED', 'CANCELLED') AND NOT v_is_super THEN
        RAISE EXCEPTION 'Cannot modify participants of a closed or cancelled meeting. Reopen meeting first.';
    END IF;

    -- For updates, ensure meeting_id cannot be changed to move participants across meetings
    IF TG_OP = 'UPDATE' THEN
        IF NEW.meeting_id != OLD.meeting_id THEN
            RAISE EXCEPTION 'Unauthorized: Participant cannot be transferred to a different meeting.';
        END IF;
    END IF;

    RETURN coalesce(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_meeting_participant_guard ON public.meeting_participants;
CREATE TRIGGER trg_meeting_participant_guard
    BEFORE INSERT OR UPDATE OR DELETE ON public.meeting_participants
    FOR EACH ROW EXECUTE FUNCTION public.fn_meeting_participant_guard();


-- ----------------------------------------------------------------------------
-- 3. SEC-12-03: AUDIT-HISTORY INTEGRITY (REVOKE CLIENT INSERT)
-- ----------------------------------------------------------------------------

-- Drop permissive client insert policy to prevent audit log fabrication
DROP POLICY IF EXISTS "Meeting history insert policy" ON public.meeting_history;

-- Explicitly revoke direct client INSERT on meeting_history
REVOKE INSERT ON public.meeting_history FROM PUBLIC, authenticated, anon;


-- ----------------------------------------------------------------------------
-- 4. SEC-12-04 & SEC-12-05: ACTION ITEM SEPARATION OF DUTIES & ACTIVE VALIDATION
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_meeting_action_item_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_auth_emp_id UUID;
    v_auth_role TEXT;
    v_is_super BOOLEAN;
    v_meeting_creator UUID;
    v_meeting_status TEXT;
BEGIN
    v_auth_emp_id := public.get_auth_employee_id();
    v_auth_role := public.get_auth_user_role();
    v_is_super := public.is_super_admin();

    -- Fetch parent meeting status and creator
    SELECT created_by_id, status INTO v_meeting_creator, v_meeting_status
    FROM public.meetings WHERE id = coalesce(NEW.meeting_id, OLD.meeting_id);

    IF v_meeting_status IS NULL THEN
        RAISE EXCEPTION 'Associated meeting not found for action item.';
    END IF;

    IF TG_OP = 'INSERT' THEN
        -- Prevent adding action items to closed or cancelled meetings unless super admin
        IF v_meeting_status IN ('COMPLETED', 'CANCELLED') AND NOT v_is_super THEN
            RAISE EXCEPTION 'Cannot add action items to a closed or cancelled meeting. Reopen meeting first.';
        END IF;

        -- SEC-12-05: Enforce that assigned employee exists and is active
        IF NOT EXISTS (
            SELECT 1 FROM public.employees 
            WHERE id = NEW.assigned_employee_id AND is_active = TRUE
        ) THEN
            RAISE EXCEPTION 'Invalid assignment: Assigned employee does not exist or is inactive.';
        END IF;

        -- Default assigned_by_id to authenticated employee
        IF NEW.assigned_by_id IS NULL THEN
            NEW.assigned_by_id := coalesce(v_auth_emp_id, v_meeting_creator);
        END IF;

        -- Auto-stamp completion if created directly in COMPLETED status
        IF NEW.status = 'COMPLETED' AND NEW.completed_at IS NULL THEN
            NEW.completed_at := CURRENT_TIMESTAMP;
            NEW.completed_by_id := coalesce(v_auth_emp_id, NEW.assigned_employee_id);
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        -- SEC-12-04: Non-manager assigned employee separation of duties
        -- Assigned employees can only update operational progress (status, progress_notes, completion_notes, completed_at)
        IF v_auth_emp_id = OLD.assigned_employee_id AND NOT (
            v_is_super 
            OR v_auth_role IN ('STATE_MANAGER', 'PROGRAMME_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
        ) THEN
            IF (NEW.assigned_employee_id != OLD.assigned_employee_id) THEN
                RAISE EXCEPTION 'Unauthorized: Assigned employee cannot reassign action item. Manager authorization required.';
            END IF;
            IF (NEW.due_date != OLD.due_date) THEN
                RAISE EXCEPTION 'Unauthorized: Assigned employee cannot revise due date. Manager authorization required.';
            END IF;
            IF (NEW.meeting_id != OLD.meeting_id) THEN
                RAISE EXCEPTION 'Unauthorized: Action item cannot be moved to another meeting.';
            END IF;
            IF (NEW.action_description != OLD.action_description) THEN
                RAISE EXCEPTION 'Unauthorized: Assigned employee cannot alter action description. Manager authorization required.';
            END IF;
            IF (NEW.priority != OLD.priority) THEN
                RAISE EXCEPTION 'Unauthorized: Assigned employee cannot modify action priority. Manager authorization required.';
            END IF;
        END IF;

        -- SEC-12-05: If reassigned, validate target employee exists and is active
        IF NEW.assigned_employee_id != OLD.assigned_employee_id THEN
            IF NOT EXISTS (
                SELECT 1 FROM public.employees 
                WHERE id = NEW.assigned_employee_id AND is_active = TRUE
            ) THEN
                RAISE EXCEPTION 'Invalid reassignment: Target employee does not exist or is inactive.';
            END IF;

            -- Reassigning requires manager authorization or Super Admin
            IF NOT (
                v_is_super 
                OR v_auth_role IN ('STATE_MANAGER', 'PROGRAMME_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            ) THEN
                RAISE EXCEPTION 'Unauthorized: Reassigning action items requires manager authorization.';
            END IF;
        END IF;

        -- SEC-12-02 & SEC-12-04: If parent meeting is closed, controlled fields are frozen
        -- (Assignees and managers can still complete deliverables by updating status and completion_notes)
        IF v_meeting_status IN ('COMPLETED', 'CANCELLED') AND NOT v_is_super THEN
            IF (NEW.action_description != OLD.action_description) 
               OR (NEW.priority != OLD.priority) 
               OR (NEW.due_date != OLD.due_date) 
               OR (NEW.assigned_employee_id != OLD.assigned_employee_id) 
               OR (NEW.meeting_id != OLD.meeting_id) THEN
                RAISE EXCEPTION 'Cannot modify controlled action item fields of a closed or cancelled meeting. Reopen meeting first.';
            END IF;
        END IF;

        -- Handle completion timestamp & user
        IF NEW.status = 'COMPLETED' AND OLD.status != 'COMPLETED' THEN
            NEW.completed_at := coalesce(NEW.completed_at, CURRENT_TIMESTAMP);
            NEW.completed_by_id := coalesce(NEW.completed_by_id, v_auth_emp_id, NEW.assigned_employee_id);
        ELSIF NEW.status != 'COMPLETED' AND OLD.status = 'COMPLETED' THEN
            NEW.completed_at := NULL;
            NEW.completed_by_id := NULL;
        END IF;

        -- Immutable audit fields
        NEW.created_at := OLD.created_at;

        RETURN NEW;
    END IF;

    RETURN NEW;
END;
$$;


-- ----------------------------------------------------------------------------
-- 5. SEC-12-06: STRICT BLOCK MANAGER SCOPE ENFORCEMENT ON MEETINGS
-- ----------------------------------------------------------------------------

-- Refine SELECT policy: Block Managers are restricted to their authorized blocks
-- (or district-wide meetings where block_id IS NULL)
DROP POLICY IF EXISTS "Meetings select policy" ON public.meetings;
CREATE POLICY "Meetings select policy" ON public.meetings
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR public.is_mis_manager()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (district_id = ANY(public.get_auth_user_district_ids()) OR project_id = ANY(public.get_auth_user_project_ids()))
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND (
                block_id = ANY(public.get_auth_user_block_ids())
                OR (block_id IS NULL AND district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND (
                created_by_id = public.get_auth_employee_id()
                OR public.fn_is_meeting_participant_or_assignee(meetings.id, public.get_auth_employee_id())
                OR (
                    project_id = ANY(public.get_auth_user_project_ids())
                    AND (
                        (block_id IS NOT NULL AND block_id = ANY(public.get_auth_user_block_ids()))
                        OR (block_id IS NULL AND district_id = ANY(public.get_auth_user_district_ids()))
                    )
                )
            )
        )
    );

-- Refine INSERT policy: Block Managers can only insert meetings in their assigned blocks
DROP POLICY IF EXISTS "Meetings insert policy" ON public.meetings;
CREATE POLICY "Meetings insert policy" ON public.meetings
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (district_id = ANY(public.get_auth_user_district_ids()) OR project_id = ANY(public.get_auth_user_project_ids()))
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND block_id IS NOT NULL
            AND block_id = ANY(public.get_auth_user_block_ids())
            AND district_id = ANY(public.get_auth_user_district_ids())
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND created_by_id = public.get_auth_employee_id()
            AND project_id = ANY(public.get_auth_user_project_ids())
            AND (
                (block_id IS NOT NULL AND block_id = ANY(public.get_auth_user_block_ids()))
                OR (block_id IS NULL AND district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
    );

-- Refine UPDATE policy: Block Managers can only update meetings in their assigned blocks
DROP POLICY IF EXISTS "Meetings update policy" ON public.meetings;
CREATE POLICY "Meetings update policy" ON public.meetings
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (district_id = ANY(public.get_auth_user_district_ids()) OR project_id = ANY(public.get_auth_user_project_ids()))
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND block_id IS NOT NULL
            AND block_id = ANY(public.get_auth_user_block_ids())
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND created_by_id = public.get_auth_employee_id()
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (district_id = ANY(public.get_auth_user_district_ids()) OR project_id = ANY(public.get_auth_user_project_ids()))
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND block_id IS NOT NULL
            AND block_id = ANY(public.get_auth_user_block_ids())
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND created_by_id = public.get_auth_employee_id()
        )
    );


-- ----------------------------------------------------------------------------
-- 6. SEC-12-07: MEETING SCOPE IMMUTABILITY (PROJECT, DISTRICT & BLOCK FREEZE)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_meeting_lifecycle_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_auth_emp_id UUID;
    v_auth_role TEXT;
    v_is_super BOOLEAN;
BEGIN
    v_auth_emp_id := public.get_auth_employee_id();
    v_auth_role := public.get_auth_user_role();
    v_is_super := public.is_super_admin();

    -- On INSERT: Set created_by_id if not present
    IF TG_OP = 'INSERT' THEN
        IF NEW.created_by_id IS NULL THEN
            IF v_auth_emp_id IS NOT NULL THEN
                NEW.created_by_id := v_auth_emp_id;
            ELSE
                RAISE EXCEPTION 'Creator employee identification required for meeting creation.';
            END IF;
        END IF;
        RETURN NEW;
    END IF;

    -- On UPDATE:
    IF TG_OP = 'UPDATE' THEN
        -- Prevent modification of closed or cancelled meetings unless authorized manager is reopening
        IF OLD.status IN ('COMPLETED', 'CANCELLED') THEN
            -- Allow reopening transition: OLD in ('COMPLETED','CANCELLED') -> NEW IN ('SCHEDULED', 'IN_PROGRESS')
            IF NEW.status IN ('SCHEDULED', 'IN_PROGRESS') THEN
                -- Only Super Admin, State Manager, Programme Manager, or District Manager can reopen
                IF NOT (
                    v_is_super 
                    OR v_auth_role IN ('STATE_MANAGER', 'PROGRAMME_MANAGER', 'DISTRICT_MANAGER')
                ) THEN
                    RAISE EXCEPTION 'Unauthorized: Ordinary employees cannot reopen closed or cancelled meetings.';
                END IF;

                IF NEW.reopening_notes IS NULL OR length(trim(NEW.reopening_notes)) < 3 THEN
                    RAISE EXCEPTION 'Reopening notes explaining rationale are mandatory.';
                END IF;

                -- Stamp reopening details
                NEW.reopened_at := CURRENT_TIMESTAMP;
                NEW.reopened_by_id := coalesce(v_auth_emp_id, OLD.created_by_id);
            ELSIF NOT v_is_super THEN
                -- Direct edit of closed meeting without reopening is prohibited
                RAISE EXCEPTION 'Meeting is closed or cancelled. Reopening by authorized manager required before modifications.';
            END IF;
        END IF;

        -- Meeting Closure Transition: -> 'COMPLETED'
        IF NEW.status = 'COMPLETED' AND OLD.status != 'COMPLETED' THEN
            -- Validate closure authorization
            IF NOT (
                v_is_super
                OR v_auth_role IN ('STATE_MANAGER', 'PROGRAMME_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            ) THEN
                RAISE EXCEPTION 'Unauthorized: Insufficient privileges to close meeting. Manager authorization required.';
            END IF;

            IF NEW.closure_notes IS NULL OR length(trim(NEW.closure_notes)) < 3 THEN
                RAISE EXCEPTION 'Closure notes are mandatory when marking meeting completed.';
            END IF;

            NEW.closed_at := coalesce(NEW.closed_at, CURRENT_TIMESTAMP);
            NEW.closed_by_id := coalesce(NEW.closed_by_id, v_auth_emp_id, OLD.created_by_id);
        END IF;

        -- Prevent tampering with immutable audit fields
        NEW.created_by_id := OLD.created_by_id;
        NEW.created_at := OLD.created_at;

        -- SEC-12-07: Freeze project, district, and block geographic scope after creation
        IF NOT v_is_super THEN
            IF (NEW.project_id != OLD.project_id) THEN
                RAISE EXCEPTION 'Unauthorized: Meeting project scope is immutable after creation.';
            END IF;
            IF (NEW.district_id != OLD.district_id) THEN
                RAISE EXCEPTION 'Unauthorized: Meeting district scope is immutable after creation.';
            END IF;
            IF (NEW.block_id IS DISTINCT FROM OLD.block_id) THEN
                RAISE EXCEPTION 'Unauthorized: Meeting block scope is immutable after creation.';
            END IF;
        END IF;

        RETURN NEW;
    END IF;

    RETURN NEW;
END;
$$;


-- ============================================================================
-- PHASE 13: HR DOCUMENTS, ONBOARDING, EXIT & EMPLOYEE LIFECYCLE
-- ============================================================================

-- ============================================================================
-- Migration: 20261109000001_phase13_hr_documents_lifecycle_and_exit.sql
-- Description: Phase 13 - HR Documents Management, Employee Onboarding, Exit Management & Lifecycle Access Control
--
-- Implements:
-- 1. Private Supabase Storage Bucket ('hr-documents') & Granular storage.objects RLS Policies
-- 2. Employee HR Documents Master Table (employee_hr_documents) with versioning & archival
-- 3. Employee Onboarding Master & Checklist Tables (onboarding_cases, onboarding_checklist_items)
-- 4. Employee Exit Management & Clearance Items Tables (employee_exit_cases, exit_clearance_items)
-- 5. Employee Lifecycle Transitions Audit Trail (employee_lifecycle_transitions)
-- 6. RPC Functions for Explicit Account Activation and Deactivation
-- 7. Trigger Guards: Archival Immutability, Separation of Duties, Anti-Self-Clearance, Anti-Self-Completion
-- 8. Row Level Security (RLS) across All Tables enforcing 7-role hierarchy and project/geographic scopes
-- 9. System Audit Logging Triggers via public.fn_record_audit_log()
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. PRIVATE STORAGE BUCKET: hr-documents
-- ----------------------------------------------------------------------------

-- Ensure storage schema and tables exist in local environments
CREATE SCHEMA IF NOT EXISTS storage;
CREATE TABLE IF NOT EXISTS storage.buckets (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    owner UUID,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    public BOOLEAN DEFAULT FALSE,
    avif_autodetection BOOLEAN DEFAULT FALSE,
    file_size_limit BIGINT,
    allowed_mime_types TEXT[]
);

CREATE TABLE IF NOT EXISTS storage.objects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket_id TEXT REFERENCES storage.buckets(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    owner UUID,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    last_accessed_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    metadata JSONB,
    path_tokens TEXT[] GENERATED ALWAYS AS (string_to_array(name, '/')) STORED
);

-- Insert private hr-documents bucket with 10 MB limit and allowed MIME types
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'hr-documents',
    'hr-documents',
    FALSE,
    10485760, -- 10 MB
    ARRAY[
        'application/pdf',
        'image/jpeg',
        'image/png',
        'image/webp',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ]
)
ON CONFLICT (id) DO UPDATE SET
    public = FALSE,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY[
        'application/pdf',
        'image/jpeg',
        'image/png',
        'image/webp',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ];

-- Enable RLS on storage.objects
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- Reconcile Storage Objects Select Policy so it is scoped to receipts and evidence_photos
DROP POLICY IF EXISTS "Storage objects select policy" ON storage.objects;
CREATE POLICY "Storage objects select policy" ON storage.objects
    FOR SELECT TO authenticated
    USING (
        bucket_id IN ('receipts', 'evidence_photos')
        AND (
            public.is_super_admin()
            OR public.is_mis_manager()
            OR public.get_auth_user_role() = 'STATE_MANAGER'
            OR name LIKE '%' || public.get_auth_employee_id() || '%'
            OR (
                public.get_auth_user_role() = 'DISTRICT_MANAGER'
                AND EXISTS (
                    SELECT 1 FROM public.employees e
                    WHERE e.home_district_id = ANY(public.get_auth_user_district_ids())
                      AND storage.objects.name LIKE '%' || e.id || '%'
                )
            )
            OR (
                public.get_auth_user_role() = 'BLOCK_MANAGER'
                AND EXISTS (
                    SELECT 1 FROM public.employees e
                    WHERE (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_block_id = ANY(public.get_auth_user_block_ids()))
                      AND storage.objects.name LIKE '%' || e.id || '%'
                )
            )
            OR (
                public.get_auth_user_role() = 'PROGRAMME_MANAGER'
                AND EXISTS (
                    SELECT 1 FROM public.employee_project_mappings ep
                    WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
                      AND storage.objects.name LIKE '%' || ep.employee_id || '%'
                )
            )
        )
    );

-- Storage Objects Select Policy for hr-documents
DROP POLICY IF EXISTS "HR documents storage select policy" ON storage.objects;
CREATE POLICY "HR documents storage select policy" ON storage.objects
    FOR SELECT TO authenticated
    USING (
        bucket_id = 'hr-documents'
        AND (
            public.is_super_admin()
            OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
            OR (
                public.get_auth_user_role() = 'DISTRICT_MANAGER'
                AND EXISTS (
                    SELECT 1 FROM public.employees e
                    WHERE (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
                      AND storage.objects.name LIKE '%' || e.id || '%'
                )
            )
            OR (
                public.get_auth_user_role() = 'BLOCK_MANAGER'
                AND EXISTS (
                    SELECT 1 FROM public.employees e
                    WHERE (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_block_id = ANY(public.get_auth_user_block_ids()))
                      AND storage.objects.name LIKE '%' || e.id || '%'
                      AND storage.objects.name NOT LIKE '%/CONTRACT/%'
                      AND storage.objects.name NOT LIKE '%/APPRAISAL/%'
                )
            )
            OR (
                -- Employee can access non-confidential documents stored in their own folder
                storage.objects.name LIKE '%' || public.get_auth_employee_id() || '%'
                AND storage.objects.name NOT LIKE '%/CONTRACT/%'
                AND storage.objects.name NOT LIKE '%/APPRAISAL/%'
            )
        )
    );

-- Storage Objects Insert Policy for hr-documents
DROP POLICY IF EXISTS "HR documents storage insert policy" ON storage.objects;
CREATE POLICY "HR documents storage insert policy" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'hr-documents'
        AND (
            public.is_super_admin()
            OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
            OR (
                -- Employee can upload only self-service onboarding or certificate files into their own folder
                storage.objects.name LIKE '%' || public.get_auth_employee_id() || '%'
                AND storage.objects.name NOT LIKE '%/CONTRACT/%'
                AND storage.objects.name NOT LIKE '%/APPRAISAL/%'
                AND storage.objects.name NOT LIKE '%/EXIT_CLEARANCE/%'
            )
        )
    );

-- Storage Objects Update/Delete Policy for hr-documents (Privileged super admin only)
DROP POLICY IF EXISTS "HR documents storage manage policy" ON storage.objects;
CREATE POLICY "HR documents storage manage policy" ON storage.objects
    FOR ALL TO authenticated
    USING (
        bucket_id = 'hr-documents'
        AND public.is_super_admin()
    )
    WITH CHECK (
        bucket_id = 'hr-documents'
        AND public.is_super_admin()
    );

-- ----------------------------------------------------------------------------
-- 2. EMPLOYEE HR DOCUMENTS TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.employee_hr_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    document_category TEXT NOT NULL CHECK (
        document_category IN (
            'CONTRACT',
            'CERTIFICATE',
            'TRAINING_RECORD',
            'APPRAISAL',
            'ONBOARDING',
            'EXIT_CLEARANCE',
            'OTHER'
        )
    ),
    title TEXT NOT NULL CHECK (length(trim(title)) >= 3),
    description TEXT,
    storage_path TEXT NOT NULL UNIQUE,
    original_filename TEXT NOT NULL,
    file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760),
    mime_type TEXT NOT NULL CHECK (
        mime_type IN (
            'application/pdf',
            'image/jpeg',
            'image/png',
            'image/webp',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        )
    ),
    version_number INTEGER NOT NULL DEFAULT 1 CHECK (version_number >= 1),
    parent_document_id UUID REFERENCES public.employee_hr_documents(id) ON DELETE SET NULL,
    is_current_version BOOLEAN NOT NULL DEFAULT TRUE,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED', 'REPLACED')),
    expiry_date DATE,
    uploaded_by_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    archived_at TIMESTAMPTZ,
    archived_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    client_mutation_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE public.employee_hr_documents ENABLE ROW LEVEL SECURITY;

-- Updated At Trigger
DROP TRIGGER IF EXISTS trg_set_updated_at_employee_hr_documents ON public.employee_hr_documents;
CREATE TRIGGER trg_set_updated_at_employee_hr_documents
    BEFORE UPDATE ON public.employee_hr_documents
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

-- Indexes for employee_hr_documents
CREATE INDEX IF NOT EXISTS idx_employee_hr_docs_emp ON public.employee_hr_documents(employee_id, is_current_version, status);
CREATE INDEX IF NOT EXISTS idx_employee_hr_docs_cat ON public.employee_hr_documents(document_category, status);
CREATE INDEX IF NOT EXISTS idx_employee_hr_docs_parent ON public.employee_hr_documents(parent_document_id);
CREATE INDEX IF NOT EXISTS idx_employee_hr_docs_mutation ON public.employee_hr_documents(client_mutation_id) WHERE client_mutation_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 3. HR DOCUMENT GUARD TRIGGER
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_hr_document_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    IF TG_OP = 'INSERT' THEN
        -- Prevent unauthorized upload of sensitive categories
        IF NEW.document_category IN ('CONTRACT', 'APPRAISAL') THEN
            IF NOT (v_is_super OR v_auth_role IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')) THEN
                RAISE EXCEPTION 'Unauthorized: Only authorized managers can upload contracts or appraisal documents'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        -- For ordinary employees, verify they can only upload documents for themselves
        IF v_auth_role = 'EMPLOYEE' AND NEW.employee_id != v_auth_emp_id THEN
            RAISE EXCEPTION 'Unauthorized: Employees cannot upload documents for other employees'
                USING ERRCODE = '42501';
        END IF;

        -- Ensure uploader attribution matches authenticated session
        IF v_auth_emp_id IS NOT NULL THEN
            NEW.uploaded_by_id := v_auth_emp_id;
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        -- Archival protection: once archived, document metadata and content cannot be modified
        IF OLD.status = 'ARCHIVED' AND NOT v_is_super THEN
            RAISE EXCEPTION 'Security Invariant Violation: Archived HR documents cannot be modified'
                USING ERRCODE = '42501';
        END IF;

        -- Immutability of core identifiers
        IF NEW.employee_id != OLD.employee_id THEN
            RAISE EXCEPTION 'Security Invariant Violation: Document employee association is immutable'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.document_category != OLD.document_category THEN
            RAISE EXCEPTION 'Security Invariant Violation: Document category is immutable once created'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.uploaded_by_id != OLD.uploaded_by_id THEN
            RAISE EXCEPTION 'Security Invariant Violation: Document uploader attribution is immutable'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.storage_path != OLD.storage_path THEN
            RAISE EXCEPTION 'Security Invariant Violation: Document storage path is immutable'
                USING ERRCODE = '42501';
        END IF;

        -- Handle archiving transition
        IF NEW.status = 'ARCHIVED' AND OLD.status != 'ARCHIVED' THEN
            IF NOT (v_is_super OR v_auth_role IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')) THEN
                RAISE EXCEPTION 'Unauthorized: Only authorized managers or super admin can archive documents'
                    USING ERRCODE = '42501';
            END IF;
            NEW.archived_at := COALESCE(NEW.archived_at, CURRENT_TIMESTAMP);
            NEW.archived_by_id := COALESCE(NEW.archived_by_id, v_auth_emp_id, OLD.uploaded_by_id);
            NEW.is_current_version := FALSE;
        END IF;

        -- Handle replacement transition
        IF NEW.status = 'REPLACED' THEN
            NEW.is_current_version := FALSE;
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF NOT v_is_super THEN
            RAISE EXCEPTION 'Security Invariant Violation: Physical deletion of HR documents is restricted to super admin'
                USING ERRCODE = '42501';
        END IF;
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_hr_document_guard ON public.employee_hr_documents;
CREATE TRIGGER trg_hr_document_guard
    BEFORE INSERT OR UPDATE OR DELETE ON public.employee_hr_documents
    FOR EACH ROW EXECUTE FUNCTION public.fn_hr_document_guard();

-- RLS Policies for employee_hr_documents
DROP POLICY IF EXISTS "HR documents select policy" ON public.employee_hr_documents;
CREATE POLICY "HR documents select policy" ON public.employee_hr_documents
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = employee_hr_documents.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND document_category NOT IN ('CONTRACT', 'APPRAISAL')
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = employee_hr_documents.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_block_id = ANY(public.get_auth_user_block_ids()))
            )
        )
        OR (
            employee_id = public.get_auth_employee_id()
            AND document_category NOT IN ('CONTRACT', 'APPRAISAL')
        )
    );

DROP POLICY IF EXISTS "HR documents insert policy" ON public.employee_hr_documents;
CREATE POLICY "HR documents insert policy" ON public.employee_hr_documents
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR (
            public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = employee_hr_documents.employee_id
                  AND (
                      public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
                      OR e.home_district_id = ANY(public.get_auth_user_district_ids())
                      OR e.reporting_manager_id = public.get_auth_employee_id()
                  )
            )
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND employee_id = public.get_auth_employee_id()
            AND document_category IN ('CERTIFICATE', 'OTHER', 'ONBOARDING')
        )
    );

DROP POLICY IF EXISTS "HR documents update policy" ON public.employee_hr_documents;
CREATE POLICY "HR documents update policy" ON public.employee_hr_documents
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR (
            public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = employee_hr_documents.employee_id
                  AND (
                      public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
                      OR e.home_district_id = ANY(public.get_auth_user_district_ids())
                      OR e.reporting_manager_id = public.get_auth_employee_id()
                  )
            )
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR (
            public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = employee_hr_documents.employee_id
                  AND (
                      public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
                      OR e.home_district_id = ANY(public.get_auth_user_district_ids())
                      OR e.reporting_manager_id = public.get_auth_employee_id()
                  )
            )
        )
    );

DROP POLICY IF EXISTS "HR documents delete policy" ON public.employee_hr_documents;
CREATE POLICY "HR documents delete policy" ON public.employee_hr_documents
    FOR DELETE TO authenticated
    USING (TRUE);

-- ----------------------------------------------------------------------------
-- 4. EMPLOYEE ONBOARDING TABLES
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.onboarding_cases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL UNIQUE REFERENCES public.employees(id) ON DELETE RESTRICT,
    status TEXT NOT NULL DEFAULT 'NOT_STARTED' CHECK (
        status IN ('NOT_STARTED', 'IN_PROGRESS', 'PENDING_REVIEW', 'COMPLETED', 'CANCELLED')
    ),
    joining_date DATE NOT NULL,
    designation TEXT NOT NULL,
    department TEXT,
    assigned_project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
    assigned_district_id UUID REFERENCES public.geographic_districts(id) ON DELETE SET NULL,
    assigned_block_id UUID REFERENCES public.geographic_blocks(id) ON DELETE SET NULL,
    reporting_manager_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    approved_role TEXT NOT NULL DEFAULT 'EMPLOYEE' CHECK (
        approved_role IN (
            'SUPER_ADMIN',
            'PROGRAMME_MANAGER',
            'STATE_MANAGER',
            'DISTRICT_MANAGER',
            'BLOCK_MANAGER',
            'MIS_MANAGER',
            'EMPLOYEE'
        )
    ),
    induction_completed BOOLEAN NOT NULL DEFAULT FALSE,
    induction_completed_at TIMESTAMPTZ,
    coordinator_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    notes TEXT,
    completed_at TIMESTAMPTZ,
    completed_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    client_mutation_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE public.onboarding_cases ENABLE ROW LEVEL SECURITY;

-- Updated At Trigger
DROP TRIGGER IF EXISTS trg_set_updated_at_onboarding_cases ON public.onboarding_cases;
CREATE TRIGGER trg_set_updated_at_onboarding_cases
    BEFORE UPDATE ON public.onboarding_cases
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

-- Indexes for onboarding_cases
CREATE INDEX IF NOT EXISTS idx_onboarding_cases_emp ON public.onboarding_cases(employee_id);
CREATE INDEX IF NOT EXISTS idx_onboarding_cases_status ON public.onboarding_cases(status);
CREATE INDEX IF NOT EXISTS idx_onboarding_cases_proj_geo ON public.onboarding_cases(assigned_project_id, assigned_district_id, assigned_block_id);
CREATE INDEX IF NOT EXISTS idx_onboarding_cases_mutation ON public.onboarding_cases(client_mutation_id) WHERE client_mutation_id IS NOT NULL;

-- Onboarding Checklist Items Table
CREATE TABLE IF NOT EXISTS public.onboarding_checklist_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    onboarding_case_id UUID NOT NULL REFERENCES public.onboarding_cases(id) ON DELETE CASCADE,
    item_code TEXT NOT NULL,
    title TEXT NOT NULL,
    is_mandatory BOOLEAN NOT NULL DEFAULT TRUE,
    is_completed BOOLEAN NOT NULL DEFAULT FALSE,
    completed_at TIMESTAMPTZ,
    completed_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (onboarding_case_id, item_code)
);

ALTER TABLE public.onboarding_checklist_items ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_onboarding_checklist_items ON public.onboarding_checklist_items;
CREATE TRIGGER trg_set_updated_at_onboarding_checklist_items
    BEFORE UPDATE ON public.onboarding_checklist_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

CREATE INDEX IF NOT EXISTS idx_onboarding_items_case ON public.onboarding_checklist_items(onboarding_case_id, is_completed);

-- ----------------------------------------------------------------------------
-- 5. ONBOARDING GUARDS & TRIGGERS
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_onboarding_lifecycle_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
    v_pending_mandatory_count INTEGER;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    IF TG_OP = 'INSERT' THEN
        -- Only authorized managers or super admin can initiate onboarding
        IF NOT (v_is_super OR v_auth_role IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')) THEN
            RAISE EXCEPTION 'Unauthorized: Insufficient privileges to initiate onboarding case'
                USING ERRCODE = '42501';
        END IF;
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        -- Prevent modification of completed cases without super admin
        IF OLD.status = 'COMPLETED' AND NOT v_is_super THEN
            RAISE EXCEPTION 'Security Invariant Violation: Completed onboarding case is immutable'
                USING ERRCODE = '42501';
        END IF;

        -- Anti-self-completion: Employee being onboarded cannot mark their own case completed
        IF NEW.status = 'COMPLETED' AND OLD.status != 'COMPLETED' THEN
            IF NEW.employee_id = v_auth_emp_id THEN
                RAISE EXCEPTION 'Security Invariant Violation: Employee cannot mark their own onboarding as completed'
                    USING ERRCODE = '42501';
            END IF;

            -- Verify manager or super admin authorization
            IF NOT (v_is_super OR v_auth_role IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')) THEN
                RAISE EXCEPTION 'Unauthorized: Only authorized managers can complete onboarding'
                    USING ERRCODE = '42501';
            END IF;

            -- Check mandatory checklist items completion
            SELECT count(*) INTO v_pending_mandatory_count
            FROM public.onboarding_checklist_items
            WHERE onboarding_case_id = NEW.id
              AND is_mandatory = TRUE
              AND is_completed = FALSE;

            IF v_pending_mandatory_count > 0 THEN
                RAISE EXCEPTION 'Business Rule Violation: Cannot complete onboarding with incomplete mandatory checklist items (% pending)', v_pending_mandatory_count
                    USING ERRCODE = '23514';
            END IF;

            NEW.completed_at := COALESCE(NEW.completed_at, CURRENT_TIMESTAMP);
            NEW.completed_by_id := COALESCE(NEW.completed_by_id, v_auth_emp_id);
        END IF;

        -- Employee cannot alter approved_role or reporting_manager_id
        IF (NEW.approved_role != OLD.approved_role OR NEW.reporting_manager_id IS DISTINCT FROM OLD.reporting_manager_id) THEN
            IF NOT (v_is_super OR v_auth_role IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')) THEN
                RAISE EXCEPTION 'Unauthorized: Role and reporting manager assignment requires executive HR authorization'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        -- Employee cannot update onboarding cases if not super/manager
        IF v_auth_role = 'EMPLOYEE' THEN
            RAISE EXCEPTION 'Unauthorized: Employees cannot modify onboarding cases'
                USING ERRCODE = '42501';
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF NOT v_is_super THEN
            RAISE EXCEPTION 'Unauthorized: Deletion of onboarding cases is restricted to super admin'
                USING ERRCODE = '42501';
        END IF;
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_onboarding_lifecycle_guard ON public.onboarding_cases;
CREATE TRIGGER trg_onboarding_lifecycle_guard
    BEFORE INSERT OR UPDATE OR DELETE ON public.onboarding_cases
    FOR EACH ROW EXECUTE FUNCTION public.fn_onboarding_lifecycle_guard();

-- Onboarding Checklist Item Guard
CREATE OR REPLACE FUNCTION public.fn_onboarding_checklist_item_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
    v_case_emp_id UUID;
    v_case_status TEXT;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    SELECT employee_id, status INTO v_case_emp_id, v_case_status
    FROM public.onboarding_cases
    WHERE id = COALESCE(NEW.onboarding_case_id, OLD.onboarding_case_id);

    -- Check parent case status
    IF v_case_status = 'COMPLETED' AND NOT v_is_super THEN
        RAISE EXCEPTION 'Security Invariant Violation: Checklist items cannot be modified when onboarding case is completed'
            USING ERRCODE = '42501';
    END IF;

    -- Anti-self-signoff: Employee cannot sign off their own checklist items
    IF (TG_OP IN ('INSERT', 'UPDATE')) AND NEW.is_completed = TRUE THEN
        IF v_case_emp_id = v_auth_emp_id OR (NEW.completed_by_id = v_case_emp_id) THEN
            RAISE EXCEPTION 'Security Invariant Violation: Employee cannot sign off their own onboarding checklist items'
                USING ERRCODE = '42501';
        END IF;

        NEW.completed_at := COALESCE(NEW.completed_at, CURRENT_TIMESTAMP);
        NEW.completed_by_id := COALESCE(NEW.completed_by_id, v_auth_emp_id);
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_onboarding_checklist_item_guard ON public.onboarding_checklist_items;
CREATE TRIGGER trg_onboarding_checklist_item_guard
    BEFORE INSERT OR UPDATE ON public.onboarding_checklist_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_onboarding_checklist_item_guard();

-- RLS Policies for Onboarding Cases
DROP POLICY IF EXISTS "Onboarding cases select policy" ON public.onboarding_cases;
CREATE POLICY "Onboarding cases select policy" ON public.onboarding_cases
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (assigned_district_id = ANY(public.get_auth_user_district_ids()) OR reporting_manager_id = public.get_auth_employee_id())
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND (assigned_block_id = ANY(public.get_auth_user_block_ids()) OR reporting_manager_id = public.get_auth_employee_id())
        )
        OR employee_id = public.get_auth_employee_id()
    );

DROP POLICY IF EXISTS "Onboarding cases insert policy" ON public.onboarding_cases;
CREATE POLICY "Onboarding cases insert policy" ON public.onboarding_cases
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    );

DROP POLICY IF EXISTS "Onboarding cases update policy" ON public.onboarding_cases;
CREATE POLICY "Onboarding cases update policy" ON public.onboarding_cases
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    );

DROP POLICY IF EXISTS "Onboarding cases delete policy" ON public.onboarding_cases;
CREATE POLICY "Onboarding cases delete policy" ON public.onboarding_cases
    FOR DELETE TO authenticated
    USING (public.is_super_admin());

-- RLS Policies for Onboarding Checklist Items
DROP POLICY IF EXISTS "Onboarding checklist items select policy" ON public.onboarding_checklist_items;
CREATE POLICY "Onboarding checklist items select policy" ON public.onboarding_checklist_items
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.onboarding_cases c
            WHERE c.id = onboarding_checklist_items.onboarding_case_id
              AND (
                  public.is_super_admin()
                  OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
                  OR (
                      public.get_auth_user_role() = 'DISTRICT_MANAGER'
                      AND (c.assigned_district_id = ANY(public.get_auth_user_district_ids()) OR c.reporting_manager_id = public.get_auth_employee_id())
                  )
                  OR (
                      public.get_auth_user_role() = 'BLOCK_MANAGER'
                      AND (c.assigned_block_id = ANY(public.get_auth_user_block_ids()) OR c.reporting_manager_id = public.get_auth_employee_id())
                  )
                  OR c.employee_id = public.get_auth_employee_id()
              )
        )
    );

DROP POLICY IF EXISTS "Onboarding checklist items insert policy" ON public.onboarding_checklist_items;
CREATE POLICY "Onboarding checklist items insert policy" ON public.onboarding_checklist_items
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    );

DROP POLICY IF EXISTS "Onboarding checklist items update policy" ON public.onboarding_checklist_items;
CREATE POLICY "Onboarding checklist items update policy" ON public.onboarding_checklist_items
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
        OR EXISTS (
            SELECT 1 FROM public.onboarding_cases c
            WHERE c.id = onboarding_checklist_items.onboarding_case_id
              AND c.employee_id = public.get_auth_employee_id()
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
        OR EXISTS (
            SELECT 1 FROM public.onboarding_cases c
            WHERE c.id = onboarding_checklist_items.onboarding_case_id
              AND c.employee_id = public.get_auth_employee_id()
        )
    );

DROP POLICY IF EXISTS "Onboarding checklist items delete policy" ON public.onboarding_checklist_items;
CREATE POLICY "Onboarding checklist items delete policy" ON public.onboarding_checklist_items
    FOR DELETE TO authenticated
    USING (public.is_super_admin());

-- ----------------------------------------------------------------------------
-- 6. EMPLOYEE EXIT MANAGEMENT TABLES
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.employee_exit_cases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL UNIQUE REFERENCES public.employees(id) ON DELETE RESTRICT,
    status TEXT NOT NULL DEFAULT 'INITIATED' CHECK (
        status IN ('INITIATED', 'IN_PROGRESS', 'PENDING_CLEARANCE', 'PENDING_REVIEW', 'COMPLETED', 'CANCELLED')
    ),
    resignation_date DATE NOT NULL,
    last_working_day DATE NOT NULL,
    notice_period_days INTEGER DEFAULT 30 CHECK (notice_period_days >= 0),
    exit_reason TEXT,
    handover_completed BOOLEAN NOT NULL DEFAULT FALSE,
    asset_return_completed BOOLEAN NOT NULL DEFAULT FALSE,
    exit_interview_completed BOOLEAN NOT NULL DEFAULT FALSE,
    department_clearance BOOLEAN NOT NULL DEFAULT FALSE,
    finance_clearance BOOLEAN NOT NULL DEFAULT FALSE,
    admin_clearance BOOLEAN NOT NULL DEFAULT FALSE,
    clearance_notes TEXT,
    initiated_by_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    completed_at TIMESTAMPTZ,
    completed_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    client_mutation_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_exit_last_working_day CHECK (last_working_day >= resignation_date)
);

ALTER TABLE public.employee_exit_cases ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_employee_exit_cases ON public.employee_exit_cases;
CREATE TRIGGER trg_set_updated_at_employee_exit_cases
    BEFORE UPDATE ON public.employee_exit_cases
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

CREATE INDEX IF NOT EXISTS idx_exit_cases_emp ON public.employee_exit_cases(employee_id);
CREATE INDEX IF NOT EXISTS idx_exit_cases_status ON public.employee_exit_cases(status);
CREATE INDEX IF NOT EXISTS idx_exit_cases_mutation ON public.employee_exit_cases(client_mutation_id) WHERE client_mutation_id IS NOT NULL;

-- Exit Clearance Items Table
CREATE TABLE IF NOT EXISTS public.exit_clearance_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    exit_case_id UUID NOT NULL REFERENCES public.employee_exit_cases(id) ON DELETE CASCADE,
    department TEXT NOT NULL CHECK (department IN ('DEPARTMENT', 'FINANCE', 'ADMINISTRATION')),
    item_description TEXT NOT NULL CHECK (length(trim(item_description)) >= 3),
    is_cleared BOOLEAN NOT NULL DEFAULT FALSE,
    cleared_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    cleared_at TIMESTAMPTZ,
    remarks TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE public.exit_clearance_items ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_exit_clearance_items ON public.exit_clearance_items;
CREATE TRIGGER trg_set_updated_at_exit_clearance_items
    BEFORE UPDATE ON public.exit_clearance_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

CREATE INDEX IF NOT EXISTS idx_exit_items_case ON public.exit_clearance_items(exit_case_id, department, is_cleared);

-- ----------------------------------------------------------------------------
-- 7. EXIT GUARDS & TRIGGERS
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_exit_clearance_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
    v_uncleared_items_count INTEGER;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    IF TG_OP = 'INSERT' THEN
        -- Exiting employee can initiate exit for themselves; managers can initiate for subordinates
        IF v_auth_role = 'EMPLOYEE' THEN
            IF NEW.employee_id != v_auth_emp_id THEN
                RAISE EXCEPTION 'Unauthorized: Employees can only initiate their own resignation'
                    USING ERRCODE = '42501';
            END IF;
            NEW.status := 'INITIATED';
        END IF;
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        -- Immutability on completed cases
        IF OLD.status = 'COMPLETED' AND NOT v_is_super THEN
            RAISE EXCEPTION 'Security Invariant Violation: Completed exit case is immutable'
                USING ERRCODE = '42501';
        END IF;

        -- Anti-self-completion: Exiting employee cannot mark their own exit case as completed
        IF NEW.status = 'COMPLETED' AND OLD.status != 'COMPLETED' THEN
            IF NEW.employee_id = v_auth_emp_id THEN
                RAISE EXCEPTION 'Security Invariant Violation: Exiting employee cannot mark their own exit case as completed'
                    USING ERRCODE = '42501';
            END IF;

            -- Authorized roles only
            IF NOT (v_is_super OR v_auth_role IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')) THEN
                RAISE EXCEPTION 'Unauthorized: Only authorized managers can complete exit cases'
                    USING ERRCODE = '42501';
            END IF;

            -- Check departmental, finance, and admin clearance flags
            IF NOT (NEW.department_clearance AND NEW.finance_clearance AND NEW.admin_clearance AND NEW.handover_completed AND NEW.asset_return_completed) THEN
                RAISE EXCEPTION 'Business Rule Violation: All clearances (Department, Finance, Administration) and asset returns must be completed before exit completion'
                    USING ERRCODE = '23514';
            END IF;

            -- Check itemized clearance items
            SELECT count(*) INTO v_uncleared_items_count
            FROM public.exit_clearance_items
            WHERE exit_case_id = NEW.id
              AND is_cleared = FALSE;

            IF v_uncleared_items_count > 0 THEN
                RAISE EXCEPTION 'Business Rule Violation: Cannot complete exit case with uncleared clearance items (% pending)', v_uncleared_items_count
                    USING ERRCODE = '23514';
            END IF;

            NEW.completed_at := COALESCE(NEW.completed_at, CURRENT_TIMESTAMP);
            NEW.completed_by_id := COALESCE(NEW.completed_by_id, v_auth_emp_id);
        END IF;

        -- Exiting employee cannot modify clearance flags or completion status
        IF v_auth_role = 'EMPLOYEE' AND (
            NEW.department_clearance != OLD.department_clearance OR
            NEW.finance_clearance != OLD.finance_clearance OR
            NEW.admin_clearance != OLD.admin_clearance OR
            NEW.handover_completed != OLD.handover_completed OR
            NEW.asset_return_completed != OLD.asset_return_completed OR
            NEW.status IN ('COMPLETED', 'PENDING_CLEARANCE')
        ) THEN
            RAISE EXCEPTION 'Unauthorized: Exiting employees cannot update clearance or completion fields'
                USING ERRCODE = '42501';
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF NOT v_is_super THEN
            RAISE EXCEPTION 'Unauthorized: Deletion of exit cases is restricted to super admin'
                USING ERRCODE = '42501';
        END IF;
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_exit_clearance_guard ON public.employee_exit_cases;
CREATE TRIGGER trg_exit_clearance_guard
    BEFORE INSERT OR UPDATE OR DELETE ON public.employee_exit_cases
    FOR EACH ROW EXECUTE FUNCTION public.fn_exit_clearance_guard();

-- Exit Clearance Item Guard
CREATE OR REPLACE FUNCTION public.fn_exit_clearance_item_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
    v_exit_emp_id UUID;
    v_exit_status TEXT;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    SELECT employee_id, status INTO v_exit_emp_id, v_exit_status
    FROM public.employee_exit_cases
    WHERE id = COALESCE(NEW.exit_case_id, OLD.exit_case_id);

    IF v_exit_status = 'COMPLETED' AND NOT v_is_super THEN
        RAISE EXCEPTION 'Security Invariant Violation: Clearance items cannot be modified when exit case is completed'
            USING ERRCODE = '42501';
    END IF;

    -- Anti-self-clearance: Exiting employee cannot sign off their own clearance item
    IF (TG_OP IN ('INSERT', 'UPDATE')) AND NEW.is_cleared = TRUE THEN
        IF v_exit_emp_id = v_auth_emp_id OR NEW.cleared_by_id = v_exit_emp_id THEN
            RAISE EXCEPTION 'Security Invariant Violation: Exiting employee cannot clear their own exit clearance item'
                USING ERRCODE = '42501';
        END IF;

        NEW.cleared_at := COALESCE(NEW.cleared_at, CURRENT_TIMESTAMP);
        NEW.cleared_by_id := COALESCE(NEW.cleared_by_id, v_auth_emp_id);
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_exit_clearance_item_guard ON public.exit_clearance_items;
CREATE TRIGGER trg_exit_clearance_item_guard
    BEFORE INSERT OR UPDATE ON public.exit_clearance_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_exit_clearance_item_guard();

-- RLS Policies for Exit Cases
DROP POLICY IF EXISTS "Exit cases select policy" ON public.employee_exit_cases;
CREATE POLICY "Exit cases select policy" ON public.employee_exit_cases
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = employee_exit_cases.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = employee_exit_cases.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_block_id = ANY(public.get_auth_user_block_ids()))
            )
        )
        OR employee_id = public.get_auth_employee_id()
    );

DROP POLICY IF EXISTS "Exit cases insert policy" ON public.employee_exit_cases;
CREATE POLICY "Exit cases insert policy" ON public.employee_exit_cases
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND employee_id = public.get_auth_employee_id()
        )
    );

DROP POLICY IF EXISTS "Exit cases update policy" ON public.employee_exit_cases;
CREATE POLICY "Exit cases update policy" ON public.employee_exit_cases
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND employee_id = public.get_auth_employee_id()
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND employee_id = public.get_auth_employee_id()
        )
    );

DROP POLICY IF EXISTS "Exit cases delete policy" ON public.employee_exit_cases;
CREATE POLICY "Exit cases delete policy" ON public.employee_exit_cases
    FOR DELETE TO authenticated
    USING (public.is_super_admin());

-- RLS Policies for Exit Clearance Items
DROP POLICY IF EXISTS "Exit clearance items select policy" ON public.exit_clearance_items;
CREATE POLICY "Exit clearance items select policy" ON public.exit_clearance_items
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.employee_exit_cases ec
            WHERE ec.id = exit_clearance_items.exit_case_id
              AND (
                  public.is_super_admin()
                  OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
                  OR (
                      public.get_auth_user_role() = 'DISTRICT_MANAGER'
                      AND EXISTS (
                          SELECT 1 FROM public.employees e
                          WHERE e.id = ec.employee_id
                            AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
                      )
                  )
                  OR (
                      public.get_auth_user_role() = 'BLOCK_MANAGER'
                      AND EXISTS (
                          SELECT 1 FROM public.employees e
                          WHERE e.id = ec.employee_id
                            AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_block_id = ANY(public.get_auth_user_block_ids()))
                      )
                  )
                  OR ec.employee_id = public.get_auth_employee_id()
              )
        )
    );

DROP POLICY IF EXISTS "Exit clearance items insert policy" ON public.exit_clearance_items;
CREATE POLICY "Exit clearance items insert policy" ON public.exit_clearance_items
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
        OR EXISTS (
            SELECT 1 FROM public.employee_exit_cases ec
            WHERE ec.id = exit_clearance_items.exit_case_id
              AND ec.employee_id = public.get_auth_employee_id()
              AND exit_clearance_items.is_cleared = FALSE
        )
    );

DROP POLICY IF EXISTS "Exit clearance items update policy" ON public.exit_clearance_items;
CREATE POLICY "Exit clearance items update policy" ON public.exit_clearance_items
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
        OR EXISTS (
            SELECT 1 FROM public.employee_exit_cases ec
            WHERE ec.id = exit_clearance_items.exit_case_id
              AND ec.employee_id = public.get_auth_employee_id()
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
        OR EXISTS (
            SELECT 1 FROM public.employee_exit_cases ec
            WHERE ec.id = exit_clearance_items.exit_case_id
              AND ec.employee_id = public.get_auth_employee_id()
        )
    );

DROP POLICY IF EXISTS "Exit clearance items delete policy" ON public.exit_clearance_items;
CREATE POLICY "Exit clearance items delete policy" ON public.exit_clearance_items
    FOR DELETE TO authenticated
    USING (public.is_super_admin());

-- ----------------------------------------------------------------------------
-- 8. EMPLOYEE LIFECYCLE TRANSITIONS & ACCESS CONTROL
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.employee_lifecycle_transitions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    transition_type TEXT NOT NULL CHECK (
        transition_type IN (
            'ONBOARDING_INITIATED',
            'ROLE_ASSIGNED',
            'ACCOUNT_ACTIVATED',
            'EXIT_INITIATED',
            'ACCOUNT_DEACTIVATED',
            'ACCOUNT_SUSPENDED',
            'STATUS_CHANGED'
        )
    ),
    previous_status TEXT,
    new_status TEXT NOT NULL,
    reason TEXT,
    performed_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE public.employee_lifecycle_transitions ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_lifecycle_emp ON public.employee_lifecycle_transitions(employee_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_lifecycle_type ON public.employee_lifecycle_transitions(transition_type);

-- Append-only Immutability Guard on Lifecycle Transitions
CREATE OR REPLACE FUNCTION public.fn_lifecycle_transition_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RAISE EXCEPTION 'Security Invariant Violation: Employee lifecycle transitions are append-only audit records and cannot be modified or deleted'
        USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_lifecycle_transition_immutability ON public.employee_lifecycle_transitions;
CREATE TRIGGER trg_lifecycle_transition_immutability
    BEFORE UPDATE OR DELETE ON public.employee_lifecycle_transitions
    FOR EACH ROW EXECUTE FUNCTION public.fn_lifecycle_transition_immutability();

-- RLS for Lifecycle Transitions
DROP POLICY IF EXISTS "Lifecycle transitions select policy" ON public.employee_lifecycle_transitions;
CREATE POLICY "Lifecycle transitions select policy" ON public.employee_lifecycle_transitions
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
        OR employee_id = public.get_auth_employee_id()
    );

DROP POLICY IF EXISTS "Lifecycle transitions insert policy" ON public.employee_lifecycle_transitions;
CREATE POLICY "Lifecycle transitions insert policy" ON public.employee_lifecycle_transitions
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    );

-- ----------------------------------------------------------------------------
-- 9. RPC FUNCTIONS: ACCOUNT ACTIVATION & DEACTIVATION
-- ----------------------------------------------------------------------------

-- Deactivate employee account function
CREATE OR REPLACE FUNCTION public.fn_deactivate_employee_account(
    p_employee_id UUID,
    p_reason TEXT DEFAULT 'Exit clearance complete or account deactivation'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
    v_prev_active BOOLEAN;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    -- Authorization check: Super Admin authorization required for account deactivation
    IF NOT v_is_super THEN
        RAISE EXCEPTION 'Unauthorized: Only SUPER_ADMIN can deactivate employee accounts'
            USING ERRCODE = '42501';
    END IF;

    -- Fetch existing status
    SELECT is_active INTO v_prev_active
    FROM public.employees
    WHERE id = p_employee_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Employee record not found' USING ERRCODE = 'P0002';
    END IF;

    -- Deactivate employee
    UPDATE public.employees
    SET is_active = FALSE,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = p_employee_id;

    -- Record lifecycle transition
    INSERT INTO public.employee_lifecycle_transitions (
        employee_id,
        transition_type,
        previous_status,
        new_status,
        reason,
        performed_by_id
    ) VALUES (
        p_employee_id,
        'ACCOUNT_DEACTIVATED',
        CASE WHEN v_prev_active THEN 'ACTIVE' ELSE 'INACTIVE' END,
        'INACTIVE',
        p_reason,
        v_auth_emp_id
    );

    RETURN jsonb_build_object(
        'success', TRUE,
        'employee_id', p_employee_id,
        'is_active', FALSE,
        'reason', p_reason
    );
END;
$$;

-- Activate employee account function
CREATE OR REPLACE FUNCTION public.fn_activate_employee_account(
    p_employee_id UUID,
    p_reason TEXT DEFAULT 'Onboarding verified and account authorized'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_emp_id UUID;
    v_prev_active BOOLEAN;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_emp_id := public.get_auth_employee_id();

    IF NOT v_is_super THEN
        RAISE EXCEPTION 'Unauthorized: Only SUPER_ADMIN can activate employee accounts'
            USING ERRCODE = '42501';
    END IF;

    SELECT is_active INTO v_prev_active
    FROM public.employees
    WHERE id = p_employee_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Employee record not found' USING ERRCODE = 'P0002';
    END IF;

    UPDATE public.employees
    SET is_active = TRUE,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = p_employee_id;

    INSERT INTO public.employee_lifecycle_transitions (
        employee_id,
        transition_type,
        previous_status,
        new_status,
        reason,
        performed_by_id
    ) VALUES (
        p_employee_id,
        'ACCOUNT_ACTIVATED',
        CASE WHEN v_prev_active THEN 'ACTIVE' ELSE 'INACTIVE' END,
        'ACTIVE',
        p_reason,
        v_auth_emp_id
    );

    RETURN jsonb_build_object(
        'success', TRUE,
        'employee_id', p_employee_id,
        'is_active', TRUE,
        'reason', p_reason
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 10. AUDIT LOGGING TRIGGERS (fn_record_audit_log)
-- ----------------------------------------------------------------------------

DROP TRIGGER IF EXISTS trg_audit_employee_hr_documents ON public.employee_hr_documents;
CREATE TRIGGER trg_audit_employee_hr_documents
    AFTER INSERT OR UPDATE OR DELETE ON public.employee_hr_documents
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_onboarding_cases ON public.onboarding_cases;
CREATE TRIGGER trg_audit_onboarding_cases
    AFTER INSERT OR UPDATE OR DELETE ON public.onboarding_cases
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_onboarding_checklist_items ON public.onboarding_checklist_items;
CREATE TRIGGER trg_audit_onboarding_checklist_items
    AFTER INSERT OR UPDATE OR DELETE ON public.onboarding_checklist_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_employee_exit_cases ON public.employee_exit_cases;
CREATE TRIGGER trg_audit_employee_exit_cases
    AFTER INSERT OR UPDATE OR DELETE ON public.employee_exit_cases
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_exit_clearance_items ON public.exit_clearance_items;
CREATE TRIGGER trg_audit_exit_clearance_items
    AFTER INSERT OR UPDATE OR DELETE ON public.exit_clearance_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_employee_lifecycle_transitions ON public.employee_lifecycle_transitions;
CREATE TRIGGER trg_audit_employee_lifecycle_transitions
    AFTER INSERT OR UPDATE OR DELETE ON public.employee_lifecycle_transitions
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

-- ----------------------------------------------------------------------------
-- 11. ROLE GRANTS
-- ----------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.employee_hr_documents TO authenticated;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.onboarding_cases TO authenticated;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.onboarding_checklist_items TO authenticated;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.employee_exit_cases TO authenticated;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.exit_clearance_items TO authenticated;
        GRANT SELECT, INSERT ON public.employee_lifecycle_transitions TO authenticated;
        GRANT EXECUTE ON FUNCTION public.fn_deactivate_employee_account(UUID, TEXT) TO authenticated;
        GRANT EXECUTE ON FUNCTION public.fn_activate_employee_account(UUID, TEXT) TO authenticated;
    END IF;
END $$;


-- ============================================================================
-- Migration: 20261109000002_phase14_compliance_and_notifications.sql
-- Description: Phase 14 - HR Compliance Monitoring, Rule Engine & In-App Notifications
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. COMPLIANCE RULES TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.compliance_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_code TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL CHECK (length(trim(title)) >= 3),
    description TEXT,
    submission_type TEXT NOT NULL CHECK (
        submission_type IN ('ATTENDANCE', 'DAILY_ACTIVITY', 'WORK_PLAN', 'TOUR_REPORT', 'OTHER')
    ),
    frequency TEXT NOT NULL CHECK (
        frequency IN ('DAILY', 'WEEKLY', 'MONTHLY', 'EVENT_DRIVEN')
    ),
    target_role TEXT CHECK (
        target_role IS NULL OR target_role IN (
            'SUPER_ADMIN',
            'PROGRAMME_MANAGER',
            'STATE_MANAGER',
            'DISTRICT_MANAGER',
            'BLOCK_MANAGER',
            'MIS_MANAGER',
            'EMPLOYEE'
        )
    ),
    target_project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
    target_district_id UUID REFERENCES public.geographic_districts(id) ON DELETE SET NULL,
    target_block_id UUID REFERENCES public.geographic_blocks(id) ON DELETE SET NULL,
    deadline_time TIME NOT NULL DEFAULT '23:59:59',
    deadline_days_after_period INTEGER NOT NULL DEFAULT 0 CHECK (deadline_days_after_period >= 0),
    grace_period_hours INTEGER NOT NULL DEFAULT 12 CHECK (grace_period_hours >= 0),
    status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (
        status IN ('DRAFT', 'APPROVED', 'ACTIVE', 'RETIRED')
    ),
    version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    effective_from DATE NOT NULL,
    effective_to DATE,
    created_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    approved_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ,
    client_mutation_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_rule_effective_dates CHECK (effective_to IS NULL OR effective_to >= effective_from)
);

ALTER TABLE public.compliance_rules ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_compliance_rules ON public.compliance_rules;
CREATE TRIGGER trg_set_updated_at_compliance_rules
    BEFORE UPDATE ON public.compliance_rules
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

CREATE INDEX IF NOT EXISTS idx_compliance_rules_lookup 
    ON public.compliance_rules(status, submission_type, effective_from, effective_to);
CREATE INDEX IF NOT EXISTS idx_compliance_rules_geo 
    ON public.compliance_rules(target_project_id, target_district_id, target_block_id);
CREATE INDEX IF NOT EXISTS idx_compliance_rules_mutation 
    ON public.compliance_rules(client_mutation_id) WHERE client_mutation_id IS NOT NULL;


-- ----------------------------------------------------------------------------
-- 2. COMPLIANCE EXEMPTIONS TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.compliance_exemptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    rule_id UUID REFERENCES public.compliance_rules(id) ON DELETE RESTRICT,
    submission_type TEXT NOT NULL CHECK (
        submission_type IN ('ATTENDANCE', 'DAILY_ACTIVITY', 'WORK_PLAN', 'TOUR_REPORT', 'ALL')
    ),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    reason TEXT NOT NULL CHECK (length(trim(reason)) >= 5),
    exemption_type TEXT NOT NULL CHECK (
        exemption_type IN ('APPROVED_LEAVE', 'OFFICIAL_TOUR', 'MEDICAL_EMERGENCY', 'ADMINISTRATIVE_EXEMPTION', 'OTHER')
    ),
    approved_by_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    approved_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVOKED')),
    revoked_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    revoked_at TIMESTAMPTZ,
    client_mutation_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_exemption_dates CHECK (end_date >= start_date)
);

ALTER TABLE public.compliance_exemptions ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_compliance_exemptions ON public.compliance_exemptions;
CREATE TRIGGER trg_set_updated_at_compliance_exemptions
    BEFORE UPDATE ON public.compliance_exemptions
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

CREATE INDEX IF NOT EXISTS idx_compliance_exemptions_emp 
    ON public.compliance_exemptions(employee_id, status, start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_compliance_exemptions_rule 
    ON public.compliance_exemptions(rule_id, submission_type);


-- ----------------------------------------------------------------------------
-- 3. COMPLIANCE EVALUATIONS TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.compliance_evaluations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_id UUID NOT NULL REFERENCES public.compliance_rules(id) ON DELETE RESTRICT,
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    submission_type TEXT NOT NULL CHECK (
        submission_type IN ('ATTENDANCE', 'DAILY_ACTIVITY', 'WORK_PLAN', 'TOUR_REPORT', 'OTHER')
    ),
    reporting_period_start DATE NOT NULL,
    reporting_period_end DATE NOT NULL,
    deadline_at TIMESTAMPTZ NOT NULL,
    grace_until TIMESTAMPTZ NOT NULL,
    classification TEXT NOT NULL CHECK (
        classification IN ('COMPLIANT', 'MISSING', 'INCOMPLETE', 'OVERDUE', 'EXEMPT', 'NOT_APPLICABLE', 'PENDING_EVALUATION')
    ),
    source_record_id UUID,
    source_record_table TEXT,
    explanation_reason TEXT NOT NULL CHECK (length(trim(explanation_reason)) >= 3),
    exemption_id UUID REFERENCES public.compliance_exemptions(id) ON DELETE SET NULL,
    evaluated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    is_current BOOLEAN NOT NULL DEFAULT TRUE,
    client_mutation_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_compliance_eval_period UNIQUE (rule_id, employee_id, reporting_period_start, reporting_period_end),
    CONSTRAINT chk_eval_period CHECK (reporting_period_end >= reporting_period_start)
);

ALTER TABLE public.compliance_evaluations ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_compliance_evaluations ON public.compliance_evaluations;
CREATE TRIGGER trg_set_updated_at_compliance_evaluations
    BEFORE UPDATE ON public.compliance_evaluations
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

CREATE INDEX IF NOT EXISTS idx_compliance_evaluations_emp 
    ON public.compliance_evaluations(employee_id, classification, reporting_period_start, reporting_period_end);
CREATE INDEX IF NOT EXISTS idx_compliance_evaluations_lookup 
    ON public.compliance_evaluations(rule_id, submission_type, is_current);
CREATE INDEX IF NOT EXISTS idx_compliance_evaluations_class 
    ON public.compliance_evaluations(classification, evaluated_at DESC);


-- ----------------------------------------------------------------------------
-- 4. IN-APP NOTIFICATIONS TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    notification_type TEXT NOT NULL CHECK (
        notification_type IN (
            'SUBMISSION_OVERDUE',
            'SUBMISSION_INCOMPLETE',
            'COMPLIANCE_EXCEPTION',
            'SUBMISSION_RESOLVED',
            'COMPLIANCE_DIGEST',
            'SYSTEM_ALERT'
        )
    ),
    title TEXT NOT NULL CHECK (length(trim(title)) >= 3),
    message TEXT NOT NULL CHECK (length(trim(message)) >= 5),
    severity TEXT NOT NULL DEFAULT 'INFO' CHECK (severity IN ('INFO', 'WARNING', 'CRITICAL')),
    reporting_period_start DATE,
    reporting_period_end DATE,
    compliance_evaluation_id UUID REFERENCES public.compliance_evaluations(id) ON DELETE SET NULL,
    action_url TEXT,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    read_at TIMESTAMPTZ,
    idempotency_key TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_notifications ON public.notifications;
CREATE TRIGGER trg_set_updated_at_notifications
    BEFORE UPDATE ON public.notifications
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

CREATE INDEX IF NOT EXISTS idx_notifications_recipient 
    ON public.notifications(recipient_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_eval 
    ON public.notifications(compliance_evaluation_id);
CREATE INDEX IF NOT EXISTS idx_notifications_idempotency 
    ON public.notifications(idempotency_key);


-- ----------------------------------------------------------------------------
-- 5. NOTIFICATION DELIVERY ATTEMPTS TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.notification_delivery_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    notification_id UUID NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
    channel TEXT NOT NULL CHECK (channel IN ('IN_APP', 'EMAIL', 'SMS')),
    attempt_number INTEGER NOT NULL DEFAULT 1 CHECK (attempt_number >= 1),
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (
        status IN ('PENDING', 'PROCESSING', 'ACCEPTED', 'DELIVERED', 'FAILED', 'RETRY_SCHEDULED', 'EXHAUSTED')
    ),
    provider TEXT NOT NULL DEFAULT 'SYSTEM_IN_APP',
    provider_response JSONB,
    error_message TEXT,
    next_retry_at TIMESTAMPTZ,
    attempted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE public.notification_delivery_attempts ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_delivery_attempts_status 
    ON public.notification_delivery_attempts(notification_id, channel, status);


-- ----------------------------------------------------------------------------
-- 6. TRIGGER GUARDS & INTEGRITY FUNCTIONS
-- ----------------------------------------------------------------------------

-- 6.1 Compliance Rules Guard
CREATE OR REPLACE FUNCTION public.fn_protect_compliance_rules()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    IF TG_OP = 'INSERT' THEN
        -- Only Super Admin, Programme Manager, or State Manager can create compliance rules
        IF NOT (v_is_super OR v_auth_role IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')) THEN
            RAISE EXCEPTION 'Unauthorized: Insufficient privileges to create compliance rules'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.status = 'ACTIVE' AND NEW.approved_by_id IS NULL THEN
            NEW.approved_by_id := v_auth_emp_id;
            NEW.approved_at := CURRENT_TIMESTAMP;
        END IF;

        IF NEW.created_by_id IS NULL THEN
            NEW.created_by_id := v_auth_emp_id;
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        -- Only Super Admin, Programme Manager, or State Manager can update compliance rules
        IF NOT (v_is_super OR v_auth_role IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')) THEN
            RAISE EXCEPTION 'Unauthorized: Insufficient privileges to modify compliance rules'
                USING ERRCODE = '42501';
        END IF;

        -- Immutability on APPROVED or ACTIVE rules
        IF OLD.status IN ('APPROVED', 'ACTIVE') AND NOT v_is_super THEN
            IF NEW.rule_code != OLD.rule_code OR
               NEW.submission_type != OLD.submission_type OR
               NEW.frequency != OLD.frequency OR
               NEW.version != OLD.version THEN
                RAISE EXCEPTION 'Security Invariant Violation: Approved and active compliance rules cannot have structural parameters altered. Create a new version instead.'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        -- Record approval attribution
        IF NEW.status IN ('APPROVED', 'ACTIVE') AND OLD.status = 'DRAFT' THEN
            NEW.approved_by_id := COALESCE(NEW.approved_by_id, v_auth_emp_id);
            NEW.approved_at := COALESCE(NEW.approved_at, CURRENT_TIMESTAMP);
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF NOT v_is_super THEN
            RAISE EXCEPTION 'Unauthorized: Physical deletion of compliance rules is restricted to super admin'
                USING ERRCODE = '42501';
        END IF;
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_compliance_rules ON public.compliance_rules;
CREATE TRIGGER trg_protect_compliance_rules
    BEFORE INSERT OR UPDATE OR DELETE ON public.compliance_rules
    FOR EACH ROW EXECUTE FUNCTION public.fn_protect_compliance_rules();


-- 6.2 Compliance Exemptions Guard (Anti-Self-Exemption)
CREATE OR REPLACE FUNCTION public.fn_enforce_compliance_exemption_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    IF TG_OP = 'INSERT' THEN
        -- Anti-self-exemption invariant: Employee cannot exempt themselves
        IF NEW.employee_id = v_auth_emp_id THEN
            RAISE EXCEPTION 'Security Invariant Violation: Employees cannot grant compliance exemptions to themselves'
                USING ERRCODE = '42501';
        END IF;

        -- Role authorization
        IF NOT (v_is_super OR v_auth_role IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')) THEN
            RAISE EXCEPTION 'Unauthorized: Insufficient privileges to grant compliance exemptions'
                USING ERRCODE = '42501';
        END IF;

        NEW.approved_by_id := COALESCE(NEW.approved_by_id, v_auth_emp_id);
        NEW.approved_at := COALESCE(NEW.approved_at, CURRENT_TIMESTAMP);

        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF NEW.employee_id != OLD.employee_id OR NEW.rule_id != OLD.rule_id THEN
            RAISE EXCEPTION 'Security Invariant Violation: Exemption associations are immutable'
                USING ERRCODE = '42501';
        END IF;

        -- Employee cannot alter exemptions
        IF v_auth_role = 'EMPLOYEE' THEN
            RAISE EXCEPTION 'Unauthorized: Employees cannot modify compliance exemptions'
                USING ERRCODE = '42501';
        END IF;

        -- Revocation tracking
        IF NEW.status = 'REVOKED' AND OLD.status != 'REVOKED' THEN
            NEW.revoked_by_id := COALESCE(NEW.revoked_by_id, v_auth_emp_id);
            NEW.revoked_at := COALESCE(NEW.revoked_at, CURRENT_TIMESTAMP);
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF NOT v_is_super THEN
            RAISE EXCEPTION 'Unauthorized: Physical deletion of exemptions is restricted to super admin'
                USING ERRCODE = '42501';
        END IF;
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_compliance_exemption_guard ON public.compliance_exemptions;
CREATE TRIGGER trg_enforce_compliance_exemption_guard
    BEFORE INSERT OR UPDATE OR DELETE ON public.compliance_exemptions
    FOR EACH ROW EXECUTE FUNCTION public.fn_enforce_compliance_exemption_guard();


-- 6.3 Compliance Evaluations Guard (Anti-Evaluation-Forgery)
CREATE OR REPLACE FUNCTION public.fn_compliance_evaluation_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        -- Ordinary employees cannot manually insert or forge compliance evaluations
        IF v_auth_role = 'EMPLOYEE' THEN
            RAISE EXCEPTION 'Security Invariant Violation: Employees cannot manually record or alter compliance evaluation results'
                USING ERRCODE = '42501';
        END IF;

        NEW.evaluated_at := CURRENT_TIMESTAMP;
        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF NOT v_is_super THEN
            RAISE EXCEPTION 'Unauthorized: Deletion of compliance evaluation records is restricted to super admin'
                USING ERRCODE = '42501';
        END IF;
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_compliance_evaluation_guard ON public.compliance_evaluations;
CREATE TRIGGER trg_compliance_evaluation_guard
    BEFORE INSERT OR UPDATE OR DELETE ON public.compliance_evaluations
    FOR EACH ROW EXECUTE FUNCTION public.fn_compliance_evaluation_guard();


-- 6.4 Notification Recipient Guard
CREATE OR REPLACE FUNCTION public.fn_notification_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    IF TG_OP = 'INSERT' THEN
        -- Ensure valid recipient
        IF NEW.recipient_id IS NULL THEN
            RAISE EXCEPTION 'Notification requires a valid recipient_id' USING ERRCODE = '23502';
        END IF;
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        -- If actor is ordinary employee, they can only update is_read and read_at on their own notifications
        IF NOT v_is_super THEN
            IF v_auth_emp_id != OLD.recipient_id THEN
                RAISE EXCEPTION 'Unauthorized: You cannot modify notifications belonging to another user'
                    USING ERRCODE = '42501';
            END IF;

            -- Prevent changing recipient, title, message, severity, or evaluation linkage
            IF NEW.recipient_id != OLD.recipient_id OR
               NEW.notification_type != OLD.notification_type OR
               NEW.title != OLD.title OR
               NEW.message != OLD.message OR
               NEW.idempotency_key != OLD.idempotency_key THEN
                RAISE EXCEPTION 'Security Invariant Violation: Notification contents and recipients are immutable'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        IF NEW.is_read = TRUE AND OLD.is_read = FALSE THEN
            NEW.read_at := COALESCE(NEW.read_at, CURRENT_TIMESTAMP);
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF NOT v_is_super THEN
            RAISE EXCEPTION 'Unauthorized: Notification deletion is restricted to super admin'
                USING ERRCODE = '42501';
        END IF;
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notification_guard ON public.notifications;
CREATE TRIGGER trg_notification_guard
    BEFORE INSERT OR UPDATE OR DELETE ON public.notifications
    FOR EACH ROW EXECUTE FUNCTION public.fn_notification_guard();


-- ----------------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------

-- 7.1 Compliance Rules RLS
DROP POLICY IF EXISTS "Compliance rules select policy" ON public.compliance_rules;
CREATE POLICY "Compliance rules select policy" ON public.compliance_rules
    FOR SELECT TO authenticated
    USING (TRUE);

DROP POLICY IF EXISTS "Compliance rules insert policy" ON public.compliance_rules;
CREATE POLICY "Compliance rules insert policy" ON public.compliance_rules
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
    );

DROP POLICY IF EXISTS "Compliance rules update policy" ON public.compliance_rules;
CREATE POLICY "Compliance rules update policy" ON public.compliance_rules
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
    );

DROP POLICY IF EXISTS "Compliance rules delete policy" ON public.compliance_rules;
CREATE POLICY "Compliance rules delete policy" ON public.compliance_rules
    FOR DELETE TO authenticated
    USING (public.is_super_admin());


-- 7.2 Compliance Exemptions RLS
DROP POLICY IF EXISTS "Compliance exemptions select policy" ON public.compliance_exemptions;
CREATE POLICY "Compliance exemptions select policy" ON public.compliance_exemptions
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_exemptions.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_exemptions.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_block_id = ANY(public.get_auth_user_block_ids()))
            )
        )
        OR employee_id = public.get_auth_employee_id()
    );

DROP POLICY IF EXISTS "Compliance exemptions insert policy" ON public.compliance_exemptions;
CREATE POLICY "Compliance exemptions insert policy" ON public.compliance_exemptions
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_exemptions.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
    );

DROP POLICY IF EXISTS "Compliance exemptions update policy" ON public.compliance_exemptions;
CREATE POLICY "Compliance exemptions update policy" ON public.compliance_exemptions
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_exemptions.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_exemptions.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
    );

DROP POLICY IF EXISTS "Compliance exemptions delete policy" ON public.compliance_exemptions;
CREATE POLICY "Compliance exemptions delete policy" ON public.compliance_exemptions
    FOR DELETE TO authenticated
    USING (public.is_super_admin());


-- 7.3 Compliance Evaluations RLS
DROP POLICY IF EXISTS "Compliance evaluations select policy" ON public.compliance_evaluations;
CREATE POLICY "Compliance evaluations select policy" ON public.compliance_evaluations
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_evaluations.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_evaluations.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_block_id = ANY(public.get_auth_user_block_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'MIS_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_evaluations.employee_id
                  AND (
                      e.home_district_id = ANY(public.get_auth_user_district_ids())
                      OR EXISTS (
                          SELECT 1 FROM public.employee_project_mappings ep
                          WHERE ep.employee_id = e.id AND ep.project_id = ANY(public.get_auth_user_project_ids())
                      )
                  )
            )
        )
        OR employee_id = public.get_auth_employee_id()
    );

DROP POLICY IF EXISTS "Compliance evaluations insert policy" ON public.compliance_evaluations;
CREATE POLICY "Compliance evaluations insert policy" ON public.compliance_evaluations
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    );

DROP POLICY IF EXISTS "Compliance evaluations update policy" ON public.compliance_evaluations;
CREATE POLICY "Compliance evaluations update policy" ON public.compliance_evaluations
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    );

DROP POLICY IF EXISTS "Compliance evaluations delete policy" ON public.compliance_evaluations;
CREATE POLICY "Compliance evaluations delete policy" ON public.compliance_evaluations
    FOR DELETE TO authenticated
    USING (public.is_super_admin());


-- 7.4 Notifications RLS (Strict Personal Recipient Isolation)
DROP POLICY IF EXISTS "Notifications select policy" ON public.notifications;
CREATE POLICY "Notifications select policy" ON public.notifications
    FOR SELECT TO authenticated
    USING (
        recipient_id = public.get_auth_employee_id()
        OR public.is_super_admin()
    );

DROP POLICY IF EXISTS "Notifications insert policy" ON public.notifications;
CREATE POLICY "Notifications insert policy" ON public.notifications
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    );

DROP POLICY IF EXISTS "Notifications update policy" ON public.notifications;
CREATE POLICY "Notifications update policy" ON public.notifications
    FOR UPDATE TO authenticated
    USING (
        recipient_id = public.get_auth_employee_id()
        OR public.is_super_admin()
    )
    WITH CHECK (
        recipient_id = public.get_auth_employee_id()
        OR public.is_super_admin()
    );

DROP POLICY IF EXISTS "Notifications delete policy" ON public.notifications;
CREATE POLICY "Notifications delete policy" ON public.notifications
    FOR DELETE TO authenticated
    USING (public.is_super_admin());


-- 7.5 Notification Delivery Attempts RLS
DROP POLICY IF EXISTS "Delivery attempts select policy" ON public.notification_delivery_attempts;
CREATE POLICY "Delivery attempts select policy" ON public.notification_delivery_attempts
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR EXISTS (
            SELECT 1 FROM public.notifications n
            WHERE n.id = notification_delivery_attempts.notification_id
              AND n.recipient_id = public.get_auth_employee_id()
        )
    );

DROP POLICY IF EXISTS "Delivery attempts manage policy" ON public.notification_delivery_attempts;
CREATE POLICY "Delivery attempts manage policy" ON public.notification_delivery_attempts
    FOR ALL TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
    );


-- ----------------------------------------------------------------------------
-- 8. AUDIT LOGGING TRIGGERS (fn_record_audit_log)
-- ----------------------------------------------------------------------------

DROP TRIGGER IF EXISTS trg_audit_compliance_rules ON public.compliance_rules;
CREATE TRIGGER trg_audit_compliance_rules
    AFTER INSERT OR UPDATE OR DELETE ON public.compliance_rules
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_compliance_exemptions ON public.compliance_exemptions;
CREATE TRIGGER trg_audit_compliance_exemptions
    AFTER INSERT OR UPDATE OR DELETE ON public.compliance_exemptions
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_compliance_evaluations ON public.compliance_evaluations;
CREATE TRIGGER trg_audit_compliance_evaluations
    AFTER INSERT OR UPDATE OR DELETE ON public.compliance_evaluations
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_notifications ON public.notifications;
CREATE TRIGGER trg_audit_notifications
    AFTER INSERT OR UPDATE OR DELETE ON public.notifications
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();


-- ----------------------------------------------------------------------------
-- 9. BASELINE APPROVED ACTIVE COMPLIANCE RULES SEED
-- ----------------------------------------------------------------------------

INSERT INTO public.compliance_rules (
    id,
    rule_code,
    title,
    description,
    submission_type,
    frequency,
    target_role,
    deadline_time,
    deadline_days_after_period,
    grace_period_hours,
    status,
    version,
    effective_from
) VALUES
(
    'c0000000-0000-0000-0000-000000000001',
    'RULE-ATT-DAILY',
    'Mandatory Daily Attendance Marking',
    'Field staff and coordinators must record daily morning check-in on all scheduled working days.',
    'ATTENDANCE',
    'DAILY',
    'EMPLOYEE',
    '10:30:00',
    0,
    2,
    'ACTIVE',
    1,
    '2026-01-01'
),
(
    'c0000000-0000-0000-0000-000000000002',
    'RULE-DAR-DAILY',
    'Mandatory Daily Activity Report (DAR)',
    'Field officers must log a daily activity record detailing quantifiable field accomplishments and locations.',
    'DAILY_ACTIVITY',
    'DAILY',
    'EMPLOYEE',
    '23:59:59',
    0,
    10,
    'ACTIVE',
    1,
    '2026-01-01'
),
(
    'c0000000-0000-0000-0000-000000000003',
    'RULE-WP-WEEKLY',
    'Mandatory Weekly Work Plan Submission',
    'Coordinators and field staff must submit weekly work plans prior to the commencement of each work week.',
    'WORK_PLAN',
    'WEEKLY',
    'EMPLOYEE',
    '23:59:59',
    0,
    12,
    'ACTIVE',
    1,
    '2026-01-01'
),
(
    'c0000000-0000-0000-0000-000000000004',
    'RULE-TOUR-REPORT',
    'Mandatory Tour Report Submission Post-Travel',
    'Officers completing an approved tour must file the corresponding tour report within 3 days of tour end date.',
    'TOUR_REPORT',
    'EVENT_DRIVEN',
    'EMPLOYEE',
    '23:59:59',
    3,
    24,
    'ACTIVE',
    1,
    '2026-01-01'
)
ON CONFLICT (rule_code) DO NOTHING;


-- ----------------------------------------------------------------------------
-- 10. ROLE GRANTS
-- ----------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.compliance_rules TO authenticated;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.compliance_exemptions TO authenticated;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.compliance_evaluations TO authenticated;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification_delivery_attempts TO authenticated;
    END IF;
END $$;
-- ============================================================================
-- Migration: 20261109000003_phase14_1_security_hardening.sql
-- Description: Phase 14.1 - Security Remediation and Data Integrity Hardening
--
-- Remediates:
-- 1. SEC-14-01: notification_delivery_attempts integrity, state machine, bound retry (max 5), audit trigger
-- 2. SEC-14-02: compliance_evaluations INSERT/UPDATE geographic and project scoping RLS & trigger guards
-- 3. SEC-14-03: compliance_rules composite unique constraint (rule_code, version) and single active version index
-- 4. SEC-14-04: fn_protect_compliance_rules immutability extended to deadline_time, grace_period_hours, target_role, etc.
-- 5. SEC-14-05: Programme Manager project scoping enforced during rule creation, approval, and activation
-- 6. SEC-14-06: Database support for robust multi-tour evaluation queries
-- 7. SEC-14-07: fn_evaluate_compliance trusted server-side evaluation & anti-forgery guards
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. SEC-14-01: NOTIFICATION DELIVERY ATTEMPTS HARDENING & RETRY INTEGRITY
-- ----------------------------------------------------------------------------

-- 1.1 Enforce attempt_number bounded between 1 and 5
ALTER TABLE public.notification_delivery_attempts 
    DROP CONSTRAINT IF EXISTS chk_attempt_number;

ALTER TABLE public.notification_delivery_attempts 
    ADD CONSTRAINT chk_attempt_number CHECK (attempt_number >= 1 AND attempt_number <= 5);

-- 1.2 State machine and integrity guard trigger for notification_delivery_attempts
CREATE OR REPLACE FUNCTION public.fn_notification_delivery_attempt_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
    v_notif_recipient_id UUID;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    IF TG_OP = 'INSERT' THEN
        -- Ordinary employees cannot insert delivery attempts
        IF v_auth_role = 'EMPLOYEE' AND NOT v_is_super THEN
            RAISE EXCEPTION 'Unauthorized: Ordinary employees cannot record notification delivery attempts'
                USING ERRCODE = '42501';
        END IF;

        -- Verify notification exists and resolve recipient
        SELECT recipient_id INTO v_notif_recipient_id
        FROM public.notifications
        WHERE id = NEW.notification_id;

        IF v_notif_recipient_id IS NULL THEN
            RAISE EXCEPTION 'Foreign Key Violation: Referenced notification does not exist'
                USING ERRCODE = '23503';
        END IF;

        -- District Manager can only record delivery attempts for employees in their district
        IF v_auth_role = 'DISTRICT_MANAGER' AND NOT v_is_super THEN
            IF NOT EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = v_notif_recipient_id
                  AND (e.reporting_manager_id = v_auth_emp_id OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            ) THEN
                RAISE EXCEPTION 'Unauthorized: District Manager cannot record delivery attempts for out-of-scope recipients'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        -- Enforce bounded attempts ceiling
        IF NEW.attempt_number > 5 THEN
            RAISE EXCEPTION 'Security Invariant Violation: Maximum 5 delivery attempts allowed per notification channel'
                USING ERRCODE = '23514';
        END IF;

        -- If attempt reaches 5 and status is FAILED or RETRY_SCHEDULED, auto-transition to EXHAUSTED
        IF NEW.attempt_number >= 5 AND NEW.status IN ('FAILED', 'RETRY_SCHEDULED') THEN
            NEW.status := 'EXHAUSTED';
            NEW.next_retry_at := NULL;
        END IF;

        -- Prevent duplicate recording if channel is already confirmed delivered
        IF EXISTS (
            SELECT 1 FROM public.notification_delivery_attempts
            WHERE notification_id = NEW.notification_id
              AND channel = NEW.channel
              AND status = 'DELIVERED'
        ) THEN
            RAISE EXCEPTION 'Security Invariant Violation: Notification channel has already been confirmed delivered'
                USING ERRCODE = '42501';
        END IF;

        -- Sanitise error message against secret/token leakage
        IF NEW.error_message IS NOT NULL THEN
            NEW.error_message := regexp_replace(NEW.error_message, '(?i)(bearer\s+[A-Za-z0-9_\-\.]+)', '[REDACTED_TOKEN]', 'g');
            NEW.error_message := regexp_replace(NEW.error_message, '(?i)(password|token|secret)\s*=\s*\S+', '\1=[REDACTED]', 'g');
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        -- Only Super Admin, Programme Manager, or State Manager can update delivery attempts
        IF NOT (v_is_super OR v_auth_role IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')) THEN
            RAISE EXCEPTION 'Unauthorized: Insufficient privileges to modify delivery attempt records'
                USING ERRCODE = '42501';
        END IF;

        -- Immutable linkages: notification_id and channel cannot be changed
        IF NEW.notification_id != OLD.notification_id OR NEW.channel != OLD.channel THEN
            RAISE EXCEPTION 'Security Invariant Violation: Notification delivery attempt associations are immutable'
                USING ERRCODE = '42501';
        END IF;

        -- Once confirmed DELIVERED, status cannot be degraded to FAILED, PENDING or RETRY_SCHEDULED
        IF OLD.status = 'DELIVERED' AND NEW.status != 'DELIVERED' AND NOT v_is_super THEN
            RAISE EXCEPTION 'Security Invariant Violation: Confirmed delivered notification attempt cannot be altered'
                USING ERRCODE = '42501';
        END IF;

        -- Once terminal EXHAUSTED, cannot be reverted unless explicitly by Super Admin
        IF OLD.status = 'EXHAUSTED' AND NEW.status NOT IN ('EXHAUSTED', 'DELIVERED') AND NOT v_is_super THEN
            RAISE EXCEPTION 'Security Invariant Violation: Exhausted delivery attempts cannot resume retry cycle'
                USING ERRCODE = '42501';
        END IF;

        -- If attempt reaches 5 and status is FAILED, transition to EXHAUSTED
        IF NEW.attempt_number >= 5 AND NEW.status IN ('FAILED', 'RETRY_SCHEDULED') THEN
            NEW.status := 'EXHAUSTED';
            NEW.next_retry_at := NULL;
        END IF;

        -- Sanitise error message
        IF NEW.error_message IS NOT NULL THEN
            NEW.error_message := regexp_replace(NEW.error_message, '(?i)(bearer\s+[A-Za-z0-9_\-\.]+)', '[REDACTED_TOKEN]', 'g');
            NEW.error_message := regexp_replace(NEW.error_message, '(?i)(password|token|secret)\s*=\s*\S+', '\1=[REDACTED]', 'g');
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF NOT v_is_super THEN
            RAISE EXCEPTION 'Unauthorized: Deletion of delivery attempt audit history is restricted to super admin'
                USING ERRCODE = '42501';
        END IF;
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notification_delivery_attempt_guard ON public.notification_delivery_attempts;
CREATE TRIGGER trg_notification_delivery_attempt_guard
    BEFORE INSERT OR UPDATE OR DELETE ON public.notification_delivery_attempts
    FOR EACH ROW EXECUTE FUNCTION public.fn_notification_delivery_attempt_guard();

-- 1.3 Attach audit logging trigger on notification_delivery_attempts
DROP TRIGGER IF EXISTS trg_audit_notification_delivery_attempts ON public.notification_delivery_attempts;
CREATE TRIGGER trg_audit_notification_delivery_attempts
    AFTER INSERT OR UPDATE OR DELETE ON public.notification_delivery_attempts
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

-- 1.4 Hardened RLS policies on notification_delivery_attempts
DROP POLICY IF EXISTS "Delivery attempts select policy" ON public.notification_delivery_attempts;
CREATE POLICY "Delivery attempts select policy" ON public.notification_delivery_attempts
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
        OR EXISTS (
            SELECT 1 FROM public.notifications n
            WHERE n.id = notification_delivery_attempts.notification_id
              AND n.recipient_id = public.get_auth_employee_id()
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.notifications n
                JOIN public.employees e ON e.id = n.recipient_id
                WHERE n.id = notification_delivery_attempts.notification_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
    );

DROP POLICY IF EXISTS "Delivery attempts manage policy" ON public.notification_delivery_attempts;
DROP POLICY IF EXISTS "Delivery attempts insert policy" ON public.notification_delivery_attempts;
CREATE POLICY "Delivery attempts insert policy" ON public.notification_delivery_attempts
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.notifications n
                JOIN public.employees e ON e.id = n.recipient_id
                WHERE n.id = notification_delivery_attempts.notification_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
    );

DROP POLICY IF EXISTS "Delivery attempts update policy" ON public.notification_delivery_attempts;
CREATE POLICY "Delivery attempts update policy" ON public.notification_delivery_attempts
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
    );

DROP POLICY IF EXISTS "Delivery attempts delete policy" ON public.notification_delivery_attempts;
CREATE POLICY "Delivery attempts delete policy" ON public.notification_delivery_attempts
    FOR DELETE TO authenticated
    USING (public.is_super_admin());


-- ----------------------------------------------------------------------------
-- 2. SEC-14-02: COMPLIANCE EVALUATION SCOPING (INSERT & UPDATE RLS & TRIGGERS)
-- ----------------------------------------------------------------------------

-- 2.1 Refine compliance_evaluations INSERT policy with strict geographic and project scoping
DROP POLICY IF EXISTS "Compliance evaluations insert policy" ON public.compliance_evaluations;
CREATE POLICY "Compliance evaluations insert policy" ON public.compliance_evaluations
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR (
            public.get_auth_user_role() = 'STATE_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_evaluations.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employee_project_mappings ep
                WHERE ep.employee_id = compliance_evaluations.employee_id
                  AND ep.project_id = ANY(public.get_auth_user_project_ids())
            )
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_evaluations.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_evaluations.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_block_id = ANY(public.get_auth_user_block_ids()))
            )
        )
    );

-- 2.2 Refine compliance_evaluations UPDATE policy with strict geographic and project scoping
DROP POLICY IF EXISTS "Compliance evaluations update policy" ON public.compliance_evaluations;
CREATE POLICY "Compliance evaluations update policy" ON public.compliance_evaluations
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR (
            public.get_auth_user_role() = 'STATE_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_evaluations.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employee_project_mappings ep
                WHERE ep.employee_id = compliance_evaluations.employee_id
                  AND ep.project_id = ANY(public.get_auth_user_project_ids())
            )
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_evaluations.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_evaluations.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_block_id = ANY(public.get_auth_user_block_ids()))
            )
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR (
            public.get_auth_user_role() = 'STATE_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_evaluations.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employee_project_mappings ep
                WHERE ep.employee_id = compliance_evaluations.employee_id
                  AND ep.project_id = ANY(public.get_auth_user_project_ids())
            )
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_evaluations.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_evaluations.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_block_id = ANY(public.get_auth_user_block_ids()))
            )
        )
    );

-- 2.3 Harden fn_compliance_evaluation_guard trigger with trigger-level scope verification
CREATE OR REPLACE FUNCTION public.fn_compliance_evaluation_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        -- Ordinary employees cannot manually insert or forge compliance evaluations
        IF v_auth_role = 'EMPLOYEE' AND NOT v_is_super THEN
            RAISE EXCEPTION 'Security Invariant Violation: Employees cannot manually record or alter compliance evaluation results'
                USING ERRCODE = '42501';
        END IF;

        -- District Manager scope check
        IF v_auth_role = 'DISTRICT_MANAGER' AND NOT v_is_super THEN
            IF NOT EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = NEW.employee_id
                  AND (e.reporting_manager_id = v_auth_emp_id OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            ) THEN
                RAISE EXCEPTION 'Unauthorized: District Manager cannot record or modify evaluations outside their authorized district'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        -- Programme Manager scope check
        IF v_auth_role = 'PROGRAMME_MANAGER' AND NOT v_is_super THEN
            IF NOT EXISTS (
                SELECT 1 FROM public.employee_project_mappings ep
                WHERE ep.employee_id = NEW.employee_id
                  AND ep.project_id = ANY(public.get_auth_user_project_ids())
            ) THEN
                RAISE EXCEPTION 'Unauthorized: Programme Manager cannot record or modify evaluations outside their authorized project scope'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        -- Block Manager scope check
        IF v_auth_role = 'BLOCK_MANAGER' AND NOT v_is_super THEN
            IF NOT EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = NEW.employee_id
                  AND (e.reporting_manager_id = v_auth_emp_id OR e.home_block_id = ANY(public.get_auth_user_block_ids()))
            ) THEN
                RAISE EXCEPTION 'Unauthorized: Block Manager cannot record or modify evaluations outside their authorized block'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        -- SEC-14-07: Anti-forgery check: Cannot mark COMPLIANT without source record or approved exemption
        IF NEW.classification = 'COMPLIANT' AND NEW.source_record_id IS NULL AND NEW.exemption_id IS NULL THEN
            RAISE EXCEPTION 'Security Invariant Violation: Compliance evaluation cannot be marked COMPLIANT without authoritative source record or exemption'
                USING ERRCODE = '42501';
        END IF;

        IF TG_OP = 'UPDATE' THEN
            -- Immutable associations: cannot change rule or employee
            IF NEW.employee_id != OLD.employee_id OR NEW.rule_id != OLD.rule_id THEN
                RAISE EXCEPTION 'Security Invariant Violation: Evaluation rule and employee associations are immutable'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        NEW.evaluated_at := CURRENT_TIMESTAMP;
        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF NOT v_is_super THEN
            RAISE EXCEPTION 'Unauthorized: Deletion of compliance evaluation records is restricted to super admin'
                USING ERRCODE = '42501';
        END IF;
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$;


-- ----------------------------------------------------------------------------
-- 3. SEC-14-03: RULE VERSION UNIQUENESS & LIFECYCLE
-- ----------------------------------------------------------------------------

-- 3.1 Drop global rule_code unique constraint to allow multi-versioning under the same rule_code
ALTER TABLE public.compliance_rules 
    DROP CONSTRAINT IF EXISTS compliance_rules_rule_code_key;

-- 3.2 Add composite uniqueness on (rule_code, version)
ALTER TABLE public.compliance_rules 
    DROP CONSTRAINT IF EXISTS uq_compliance_rules_code_version;

ALTER TABLE public.compliance_rules 
    ADD CONSTRAINT uq_compliance_rules_code_version UNIQUE (rule_code, version);

-- 3.3 Partial unique index: At most ONE version of any rule_code can be ACTIVE at the same time
DROP INDEX IF EXISTS idx_compliance_rules_active_version;
DROP INDEX IF EXISTS uq_compliance_rules_active_version;
CREATE UNIQUE INDEX uq_compliance_rules_active_version 
    ON public.compliance_rules(rule_code) 
    WHERE status = 'ACTIVE';


-- ----------------------------------------------------------------------------
-- 4. SEC-14-04 & SEC-14-05: ACTIVE RULE IMMUTABILITY & PM PROJECT SCOPE
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_protect_compliance_rules()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    IF TG_OP = 'INSERT' THEN
        -- Only Super Admin, Programme Manager, or State Manager can create compliance rules
        IF NOT (v_is_super OR v_auth_role IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')) THEN
            RAISE EXCEPTION 'Unauthorized: Insufficient privileges to create compliance rules'
                USING ERRCODE = '42501';
        END IF;

        -- SEC-14-05: Programme Manager must target assigned project
        IF v_auth_role = 'PROGRAMME_MANAGER' AND NOT v_is_super THEN
            IF NEW.target_project_id IS NULL THEN
                RAISE EXCEPTION 'Unauthorized: Programme Manager must specify a target_project_id within their assigned project scope'
                    USING ERRCODE = '42501';
            END IF;
            IF NOT (NEW.target_project_id = ANY(public.get_auth_user_project_ids())) THEN
                RAISE EXCEPTION 'Unauthorized: Programme Manager cannot target a project outside their assigned project scope'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        -- Auto-retire any previously active version of this rule_code if new rule inserted directly as ACTIVE
        IF NEW.status = 'ACTIVE' THEN
            UPDATE public.compliance_rules
            SET status = 'RETIRED',
                effective_to = LEAST(COALESCE(effective_to, CURRENT_DATE), CURRENT_DATE)
            WHERE rule_code = NEW.rule_code
              AND id != NEW.id
              AND status = 'ACTIVE';

            IF NEW.approved_by_id IS NULL THEN
                NEW.approved_by_id := v_auth_emp_id;
                NEW.approved_at := CURRENT_TIMESTAMP;
            END IF;
        END IF;

        IF NEW.created_by_id IS NULL THEN
            NEW.created_by_id := v_auth_emp_id;
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        -- Only Super Admin, Programme Manager, or State Manager can update compliance rules
        IF NOT (v_is_super OR v_auth_role IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')) THEN
            RAISE EXCEPTION 'Unauthorized: Insufficient privileges to modify compliance rules'
                USING ERRCODE = '42501';
        END IF;

        -- SEC-14-05: Programme Manager project scoping on update
        IF v_auth_role = 'PROGRAMME_MANAGER' AND NOT v_is_super THEN
            IF NEW.target_project_id IS NULL OR NOT (NEW.target_project_id = ANY(public.get_auth_user_project_ids())) THEN
                RAISE EXCEPTION 'Unauthorized: Programme Manager cannot target a project outside their assigned project scope'
                    USING ERRCODE = '42501';
            END IF;
            IF OLD.target_project_id IS NULL OR NOT (OLD.target_project_id = ANY(public.get_auth_user_project_ids())) THEN
                RAISE EXCEPTION 'Unauthorized: Programme Manager cannot modify a rule outside their assigned project scope'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        -- SEC-14-04: Full Immutability on APPROVED or ACTIVE rules
        -- All parameters affecting evaluation outcome must not be mutated on active rules
        IF OLD.status IN ('APPROVED', 'ACTIVE') AND NOT v_is_super THEN
            IF NEW.rule_code != OLD.rule_code OR
               NEW.submission_type != OLD.submission_type OR
               NEW.frequency != OLD.frequency OR
               NEW.version != OLD.version OR
               NEW.deadline_time != OLD.deadline_time OR
               NEW.grace_period_hours != OLD.grace_period_hours OR
               NEW.deadline_days_after_period != OLD.deadline_days_after_period OR
               COALESCE(NEW.target_role, '') != COALESCE(OLD.target_role, '') OR
               COALESCE(NEW.target_project_id, '00000000-0000-0000-0000-000000000000'::uuid) != COALESCE(OLD.target_project_id, '00000000-0000-0000-0000-000000000000'::uuid) OR
               COALESCE(NEW.target_district_id, '00000000-0000-0000-0000-000000000000'::uuid) != COALESCE(OLD.target_district_id, '00000000-0000-0000-0000-000000000000'::uuid) OR
               COALESCE(NEW.target_block_id, '00000000-0000-0000-0000-000000000000'::uuid) != COALESCE(OLD.target_block_id, '00000000-0000-0000-0000-000000000000'::uuid) OR
               NEW.effective_from != OLD.effective_from THEN
                RAISE EXCEPTION 'Security Invariant Violation: Approved and active compliance rules cannot have structural or evaluation parameters altered. Create a new version instead.'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        -- Lifecycle Transition: Cannot revert APPROVED or ACTIVE rules to DRAFT
        IF OLD.status IN ('APPROVED', 'ACTIVE') AND NEW.status = 'DRAFT' THEN
            RAISE EXCEPTION 'Security Invariant Violation: Cannot revert approved or active compliance rules to draft'
                USING ERRCODE = '42501';
        END IF;

        -- Lifecycle Transition: Cannot directly reactivate a RETIRED rule
        IF OLD.status = 'RETIRED' AND NEW.status != 'RETIRED' AND NOT v_is_super THEN
            RAISE EXCEPTION 'Security Invariant Violation: Retired compliance rules cannot be directly reactivated. Create a new version instead.'
                USING ERRCODE = '42501';
        END IF;

        -- If activating this rule version, auto-retire previous active version of this rule_code
        IF NEW.status = 'ACTIVE' AND OLD.status != 'ACTIVE' THEN
            UPDATE public.compliance_rules
            SET status = 'RETIRED',
                effective_to = LEAST(COALESCE(effective_to, CURRENT_DATE), CURRENT_DATE)
            WHERE rule_code = NEW.rule_code
              AND id != NEW.id
              AND status = 'ACTIVE';

            NEW.approved_by_id := COALESCE(NEW.approved_by_id, v_auth_emp_id);
            NEW.approved_at := COALESCE(NEW.approved_at, CURRENT_TIMESTAMP);
        END IF;

        -- Record approval attribution if moving from DRAFT to APPROVED
        IF NEW.status = 'APPROVED' AND OLD.status = 'DRAFT' THEN
            NEW.approved_by_id := COALESCE(NEW.approved_by_id, v_auth_emp_id);
            NEW.approved_at := COALESCE(NEW.approved_at, CURRENT_TIMESTAMP);
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF NOT v_is_super THEN
            RAISE EXCEPTION 'Unauthorized: Physical deletion of compliance rules is restricted to super admin'
                USING ERRCODE = '42501';
        END IF;
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$;

-- 4.2 Update compliance_rules RLS policies with Programme Manager project scoping
DROP POLICY IF EXISTS "Compliance rules insert policy" ON public.compliance_rules;
CREATE POLICY "Compliance rules insert policy" ON public.compliance_rules
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND target_project_id IS NOT NULL
            AND target_project_id = ANY(public.get_auth_user_project_ids())
        )
    );

DROP POLICY IF EXISTS "Compliance rules update policy" ON public.compliance_rules;
CREATE POLICY "Compliance rules update policy" ON public.compliance_rules
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND target_project_id IS NOT NULL
            AND target_project_id = ANY(public.get_auth_user_project_ids())
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND target_project_id IS NOT NULL
            AND target_project_id = ANY(public.get_auth_user_project_ids())
        )
    );


-- ----------------------------------------------------------------------------
-- 5. SEC-14-07: TRUSTED SERVER-SIDE COMPLIANCE EVALUATION FUNCTION
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_evaluate_compliance(
    p_rule_id UUID,
    p_employee_id UUID,
    p_period_start DATE,
    p_period_end DATE
)
RETURNS public.compliance_evaluations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
    v_rule public.compliance_rules%ROWTYPE;
    v_emp public.employees%ROWTYPE;
    v_exemption public.compliance_exemptions%ROWTYPE;
    v_deadline_at TIMESTAMPTZ;
    v_grace_until TIMESTAMPTZ;
    v_classification TEXT := 'MISSING';
    v_explanation TEXT := '';
    v_source_record_id UUID := NULL;
    v_source_record_table TEXT := NULL;
    v_exemption_id UUID := NULL;
    v_eval public.compliance_evaluations%ROWTYPE;
    v_att RECORD;
    v_dar RECORD;
    v_wp RECORD;
    v_tour_count INTEGER;
    v_reported_tour_count INTEGER;
    v_last_tour_report RECORD;
    v_missing_tour_end DATE;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    -- 1. Authorization Guard: Caller must be authorized to evaluate this employee
    IF NOT (
        v_is_super
        OR v_auth_emp_id = p_employee_id
        OR v_auth_role = 'STATE_MANAGER'
        OR (
            v_auth_role = 'PROGRAMME_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employee_project_mappings ep
                WHERE ep.employee_id = p_employee_id
                  AND ep.project_id = ANY(public.get_auth_user_project_ids())
            )
        )
        OR (
            v_auth_role = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = p_employee_id
                  AND (e.reporting_manager_id = v_auth_emp_id OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            v_auth_role = 'BLOCK_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = p_employee_id
                  AND (e.reporting_manager_id = v_auth_emp_id OR e.home_block_id = ANY(public.get_auth_user_block_ids()))
            )
        )
    ) THEN
        RAISE EXCEPTION 'Unauthorized: Caller cannot evaluate compliance for out-of-scope employee'
            USING ERRCODE = '42501';
    END IF;

    -- 2. Fetch Rule
    SELECT * INTO v_rule
    FROM public.compliance_rules
    WHERE id = p_rule_id;

    IF v_rule.id IS NULL THEN
        RAISE EXCEPTION 'Not Found: Compliance rule not found'
            USING ERRCODE = 'P0002';
    END IF;

    -- 3. Fetch Employee
    SELECT * INTO v_emp
    FROM public.employees
    WHERE id = p_employee_id;

    IF v_emp.id IS NULL THEN
        RAISE EXCEPTION 'Not Found: Employee record not found'
            USING ERRCODE = 'P0002';
    END IF;

    -- 4. Calculate Deadline and Grace cutoff
    v_deadline_at := (p_period_end::text || ' ' || v_rule.deadline_time::text)::timestamptz 
                     + (v_rule.deadline_days_after_period || ' days')::interval;
    v_grace_until := v_deadline_at + (v_rule.grace_period_hours || ' hours')::interval;

    -- 5. Check Target Role Applicability
    IF v_rule.target_role IS NOT NULL AND v_emp.primary_role != v_rule.target_role AND v_emp.primary_role != 'SUPER_ADMIN' THEN
        v_classification := 'NOT_APPLICABLE';
        v_explanation := 'Rule target role (' || v_rule.target_role || ') does not apply to employee role (' || v_emp.primary_role || ').';
    ELSE
        -- 6. Check Active Exemption
        SELECT * INTO v_exemption
        FROM public.compliance_exemptions
        WHERE employee_id = p_employee_id
          AND status = 'ACTIVE'
          AND start_date <= p_period_end
          AND end_date >= p_period_start
          AND (submission_type = 'ALL' OR submission_type = v_rule.submission_type)
        LIMIT 1;

        IF v_exemption.id IS NOT NULL THEN
            v_classification := 'EXEMPT';
            v_exemption_id := v_exemption.id;
            v_explanation := 'Approved exemption: ' || v_exemption.reason || ' (' || v_exemption.exemption_type || ')';
        ELSE
            -- 7. Authoritatively Check Source Tables
            CASE v_rule.submission_type
                WHEN 'ATTENDANCE' THEN
                    v_source_record_table := 'attendance_records';
                    SELECT id, attendance_date, status INTO v_att
                    FROM public.attendance_records
                    WHERE employee_id = p_employee_id
                      AND attendance_date >= p_period_start
                      AND attendance_date <= p_period_end
                    ORDER BY attendance_date DESC
                    LIMIT 1;

                    IF v_att.id IS NOT NULL THEN
                        v_source_record_id := v_att.id;
                        v_classification := 'COMPLIANT';
                        v_explanation := 'Attendance recorded on ' || v_att.attendance_date || ' (Status: ' || v_att.status || ').';
                    ELSE
                        v_classification := CASE WHEN CURRENT_TIMESTAMP > v_grace_until THEN 'OVERDUE' ELSE 'PENDING_EVALUATION' END;
                        v_explanation := CASE WHEN CURRENT_TIMESTAMP > v_grace_until 
                            THEN 'Missing mandatory attendance punch after grace period.'
                            ELSE 'Pending attendance punch before deadline.' END;
                    END IF;

                WHEN 'DAILY_ACTIVITY' THEN
                    v_source_record_table := 'daily_activities';
                    SELECT id, activity_date, duration_hours, quantifiable_output INTO v_dar
                    FROM public.daily_activities
                    WHERE employee_id = p_employee_id
                      AND activity_date >= p_period_start
                      AND activity_date <= p_period_end
                    ORDER BY activity_date DESC
                    LIMIT 1;

                    IF v_dar.id IS NOT NULL THEN
                        v_source_record_id := v_dar.id;
                        IF v_dar.quantifiable_output IS NULL OR length(trim(v_dar.quantifiable_output)) = 0 THEN
                            v_classification := 'INCOMPLETE';
                            v_explanation := 'DAR logged but missing quantifiable outputs.';
                        ELSE
                            v_classification := 'COMPLIANT';
                            v_explanation := 'DAR logged with ' || v_dar.duration_hours || ' hours.';
                        END IF;
                    ELSE
                        v_classification := CASE WHEN CURRENT_TIMESTAMP > v_grace_until THEN 'OVERDUE' ELSE 'PENDING_EVALUATION' END;
                        v_explanation := CASE WHEN CURRENT_TIMESTAMP > v_grace_until 
                            THEN 'Missing Daily Activity Report after grace period.'
                            ELSE 'Pending DAR submission before deadline.' END;
                    END IF;

                WHEN 'WORK_PLAN' THEN
                    v_source_record_table := 'work_plans';
                    SELECT id, plan_type, approval_status INTO v_wp
                    FROM public.work_plans
                    WHERE employee_id = p_employee_id
                      AND start_date <= p_period_end
                      AND end_date >= p_period_start
                    ORDER BY start_date DESC
                    LIMIT 1;

                    IF v_wp.id IS NOT NULL THEN
                        v_source_record_id := v_wp.id;
                        IF v_wp.approval_status = 'DRAFT' AND CURRENT_TIMESTAMP > v_grace_until THEN
                            v_classification := 'INCOMPLETE';
                            v_explanation := 'Work plan created as draft but not submitted for review.';
                        ELSE
                            v_classification := 'COMPLIANT';
                            v_explanation := 'Work plan active with status ' || v_wp.approval_status || '.';
                        END IF;
                    ELSE
                        v_classification := CASE WHEN CURRENT_TIMESTAMP > v_grace_until THEN 'OVERDUE' ELSE 'PENDING_EVALUATION' END;
                        v_explanation := CASE WHEN CURRENT_TIMESTAMP > v_grace_until 
                            THEN 'Missing work plan for period after grace period.'
                            ELSE 'Pending work plan submission before deadline.' END;
                    END IF;

                WHEN 'TOUR_REPORT' THEN
                    v_source_record_table := 'tour_reports';
                    -- SEC-14-06: Count total completed tours in period
                    SELECT COUNT(*), MIN(CASE WHEN tr.id IS NULL THEN tp.end_date ELSE NULL END)
                    INTO v_tour_count, v_missing_tour_end
                    FROM public.tour_plans tp
                    LEFT JOIN public.tour_reports tr ON tr.tour_plan_id = tp.id
                    WHERE tp.employee_id = p_employee_id
                      AND tp.approval_status = 'APPROVED'
                      AND tp.end_date >= p_period_start
                      AND tp.end_date <= p_period_end;

                    IF v_tour_count = 0 THEN
                        v_classification := 'NOT_APPLICABLE';
                        v_explanation := 'No approved tour plan completed in this period.';
                    ELSE
                        -- Count filed reports
                        SELECT COUNT(*)
                        INTO v_reported_tour_count
                        FROM public.tour_plans tp
                        JOIN public.tour_reports tr ON tr.tour_plan_id = tp.id
                        WHERE tp.employee_id = p_employee_id
                          AND tp.approval_status = 'APPROVED'
                          AND tp.end_date >= p_period_start
                          AND tp.end_date <= p_period_end;

                        SELECT tr.id INTO v_source_record_id
                        FROM public.tour_plans tp
                        JOIN public.tour_reports tr ON tr.tour_plan_id = tp.id
                        WHERE tp.employee_id = p_employee_id
                          AND tp.approval_status = 'APPROVED'
                          AND tp.end_date >= p_period_start
                          AND tp.end_date <= p_period_end
                        ORDER BY tr.created_at DESC
                        LIMIT 1;

                        IF v_reported_tour_count = v_tour_count THEN
                            v_classification := 'COMPLIANT';
                            v_explanation := 'Tour report(s) filed for all ' || v_tour_count || ' approved tour(s) in period.';
                        ELSE
                            v_classification := CASE WHEN CURRENT_TIMESTAMP > v_grace_until THEN 'OVERDUE' ELSE 'PENDING_EVALUATION' END;
                            v_explanation := CASE WHEN CURRENT_TIMESTAMP > v_grace_until 
                                THEN 'Missing mandatory tour report for tour ending ' || COALESCE(v_missing_tour_end::text, 'in period') || '.'
                                ELSE 'Tour report pending submission for tour ending ' || COALESCE(v_missing_tour_end::text, 'in period') || '.' END;
                        END IF;
                    END IF;

                ELSE
                    v_classification := 'NOT_APPLICABLE';
                    v_explanation := 'Submission type not configured.';
            END CASE;
        END IF;
    END IF;

    -- 8. Authoritative Upsert into compliance_evaluations
    INSERT INTO public.compliance_evaluations (
        rule_id,
        employee_id,
        submission_type,
        reporting_period_start,
        reporting_period_end,
        deadline_at,
        grace_until,
        classification,
        source_record_id,
        source_record_table,
        explanation_reason,
        exemption_id,
        evaluated_at,
        is_current
    ) VALUES (
        p_rule_id,
        p_employee_id,
        v_rule.submission_type,
        p_period_start,
        p_period_end,
        v_deadline_at,
        v_grace_until,
        v_classification,
        v_source_record_id,
        v_source_record_table,
        v_explanation,
        v_exemption_id,
        CURRENT_TIMESTAMP,
        TRUE
    )
    ON CONFLICT (rule_id, employee_id, reporting_period_start, reporting_period_end)
    DO UPDATE SET
        classification = EXCLUDED.classification,
        source_record_id = EXCLUDED.source_record_id,
        source_record_table = EXCLUDED.source_record_table,
        explanation_reason = EXCLUDED.explanation_reason,
        exemption_id = EXCLUDED.exemption_id,
        deadline_at = EXCLUDED.deadline_at,
        grace_until = EXCLUDED.grace_until,
        evaluated_at = CURRENT_TIMESTAMP,
        is_current = TRUE
    RETURNING * INTO v_eval;

    RETURN v_eval;
END;
$$;

-- Grant execution privilege to authenticated
REVOKE EXECUTE ON FUNCTION public.fn_evaluate_compliance(UUID, UUID, DATE, DATE) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_evaluate_compliance(UUID, UUID, DATE, DATE) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_evaluate_compliance(UUID, UUID, DATE, DATE) TO authenticated;
-- ============================================================================
-- Migration: 20261109000004_phase15_reports_and_analytics.sql
-- Description: Phase 15 - Reporting, Analytics, Data Exports & Executive Dashboards
--
-- Implements:
-- 1. High-Performance Compound & Covering Indexes for Multi-Domain Reporting Queries
-- 2. Authoritative Server-Side Reporting Summary Function (fn_get_reporting_summary)
-- 3. Immutable Report Export Audit Logging Function (fn_audit_report_export)
-- 4. Role-based execution security grants & public/anon revocation
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. REPORTING & ANALYTICS HIGH-PERFORMANCE INDEXES
-- ----------------------------------------------------------------------------

-- 1.1 Attendance Reporting Indexes
CREATE INDEX IF NOT EXISTS idx_attendance_records_emp_date 
    ON public.attendance_records(employee_id, attendance_date DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_records_date_status 
    ON public.attendance_records(attendance_date, status);

-- 1.2 Daily Activities Reporting Indexes
CREATE INDEX IF NOT EXISTS idx_daily_activities_emp_date 
    ON public.daily_activities(employee_id, activity_date DESC);
CREATE INDEX IF NOT EXISTS idx_daily_activities_date_type 
    ON public.daily_activities(activity_date, activity_type);
CREATE INDEX IF NOT EXISTS idx_daily_activities_project_date 
    ON public.daily_activities(project_id, activity_date);

-- 1.3 Field Visits Reporting Indexes
CREATE INDEX IF NOT EXISTS idx_field_visits_emp_date 
    ON public.field_visits(employee_id, visit_date DESC);
CREATE INDEX IF NOT EXISTS idx_field_visits_date_scope 
    ON public.field_visits(visit_date, district_id, block_id);

-- 1.4 Leave & Ledger Reporting Indexes
CREATE INDEX IF NOT EXISTS idx_leave_requests_emp_dates 
    ON public.leave_requests(employee_id, start_date, end_date, approval_status);
CREATE INDEX IF NOT EXISTS idx_leave_ledger_emp_type_date 
    ON public.leave_ledger(employee_id, leave_type_id, created_at DESC);

-- 1.5 Tour Plans & Movement Reporting Indexes
CREATE INDEX IF NOT EXISTS idx_tour_plans_emp_dates 
    ON public.tour_plans(employee_id, start_date, end_date, approval_status);

-- 1.6 Capacity Building & Training Reporting Indexes
CREATE INDEX IF NOT EXISTS idx_training_part_emp_training 
    ON public.training_participations(employee_id, training_id);
CREATE INDEX IF NOT EXISTS idx_training_nom_emp_training 
    ON public.training_nominations(employee_id, training_id, status);

-- 1.7 Performance & KRA Reporting Indexes
CREATE INDEX IF NOT EXISTS idx_employee_kras_emp_period 
    ON public.employee_kras(employee_id, period_id);


-- ----------------------------------------------------------------------------
-- 2. REPORT EXPORT AUDIT LOGGING FUNCTION
-- ----------------------------------------------------------------------------
-- Logs every export generation into the immutable system_activity_logs table
-- Strictly adheres to CHECK (action IN ('INSERT', 'UPDATE', 'DELETE'))
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_audit_report_export(
    p_report_type TEXT,
    p_export_format TEXT,
    p_filter_params JSONB,
    p_row_count INTEGER
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_emp_id UUID;
    v_log_id UUID := gen_random_uuid();
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized: Caller is not authenticated';
    END IF;

    v_emp_id := get_auth_employee_id();

    INSERT INTO public.system_activity_logs (
        id,
        table_name,
        record_id,
        action,
        old_data,
        new_data,
        performed_by_user_id,
        performed_at
    ) VALUES (
        v_log_id,
        'report_exports',
        v_log_id,
        'INSERT',
        NULL,
        jsonb_build_object(
            'report_type', p_report_type,
            'export_format', p_export_format,
            'filter_params', COALESCE(p_filter_params, '{}'::jsonb),
            'row_count', COALESCE(p_row_count, 0),
            'actor_employee_id', v_emp_id,
            'exported_at', CURRENT_TIMESTAMP
        ),
        v_user_id,
        CURRENT_TIMESTAMP
    );

    RETURN v_log_id;
END;
$$;


-- ----------------------------------------------------------------------------
-- 3. EXECUTIVE DASHBOARD & REPORTING SUMMARY FUNCTION
-- ----------------------------------------------------------------------------
-- Computes bounded, role-scoped aggregate metrics for executive dashboard and
-- reporting overview banners. Enforces strict server-side authorization boundaries.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_get_reporting_summary(
    p_start_date DATE,
    p_end_date DATE,
    p_project_id UUID DEFAULT NULL,
    p_district_id UUID DEFAULT NULL,
    p_block_id UUID DEFAULT NULL,
    p_employee_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_role TEXT;
    v_caller_emp_id UUID;
    v_effective_emp_id UUID := p_employee_id;
    
    v_active_staff_count INTEGER := 0;
    v_total_present_days INTEGER := 0;
    v_total_field_visits INTEGER := 0;
    v_total_dar_hours NUMERIC(10, 2) := 0;
    v_total_dar_entries INTEGER := 0;
    v_approved_leave_days NUMERIC(10, 1) := 0;
    v_completed_tours_count INTEGER := 0;
    v_pending_regularisations_count INTEGER := 0;
    v_pending_leaves_count INTEGER := 0;
    v_active_compliance_rate NUMERIC(5, 2) := 100.0;
    v_attendance_rate NUMERIC(5, 2) := 0.0;
    v_calendar_days INTEGER;
    v_expected_working_days INTEGER := 0;
    v_total_attendance_records INTEGER := 0;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized: Caller is not authenticated';
    END IF;

    v_role := get_auth_user_role();
    v_caller_emp_id := get_auth_employee_id();

    IF v_caller_emp_id IS NULL THEN
        RAISE EXCEPTION 'Forbidden: Active employee profile not found for authenticated user';
    END IF;

    -- Strict least-privilege boundary for EMPLOYEE role: can only view self metrics
    IF v_role = 'EMPLOYEE' THEN
        v_effective_emp_id := v_caller_emp_id;
    END IF;

    -- Calculate total calendar days in window
    v_calendar_days := GREATEST(1, (p_end_date - p_start_date + 1));

    -- Bounded Temporary CTE evaluation of scoped employees
    CREATE TEMPORARY TABLE _tmp_scoped_emps ON COMMIT DROP AS
    SELECT DISTINCT e.id
    FROM public.employees e
    WHERE e.is_active = TRUE
      AND (
          -- Super Admin and MIS Manager have system-wide visibility
          is_super_admin() OR is_mis_manager()
          -- Programme Manager: restricted to employees assigned to same project(s)
          OR (
              v_role = 'PROGRAMME_MANAGER'
              AND EXISTS (
                  SELECT 1 FROM public.employee_project_mappings epm
                  WHERE epm.employee_id = e.id
                    AND epm.project_id = ANY(get_auth_user_project_ids())
              )
          )
          -- State Manager: restricted to employees in state
          OR (
              v_role = 'STATE_MANAGER'
              AND EXISTS (
                  SELECT 1 FROM public.geographic_districts gd
                  WHERE (gd.id = e.home_district_id OR EXISTS (
                      SELECT 1 FROM public.employee_geography_mappings egm 
                      WHERE egm.employee_id = e.id AND egm.district_id = gd.id
                  ))
                  AND gd.state_name IN (
                      SELECT gd2.state_name FROM public.geographic_districts gd2
                      WHERE gd2.id = ANY(get_auth_user_district_ids())
                  )
              )
          )
          -- District Manager: restricted to caller's assigned districts
          OR (
              v_role = 'DISTRICT_MANAGER'
              AND (
                  e.home_district_id = ANY(get_auth_user_district_ids())
                  OR EXISTS (
                      SELECT 1 FROM public.employee_geography_mappings egm
                      WHERE egm.employee_id = e.id
                        AND egm.district_id = ANY(get_auth_user_district_ids())
                  )
              )
          )
          -- Block Manager: restricted to caller's assigned blocks
          OR (
              v_role = 'BLOCK_MANAGER'
              AND EXISTS (
                  SELECT 1 FROM public.employee_geography_mappings egm
                  WHERE egm.employee_id = e.id
                    AND egm.block_id = ANY(get_auth_user_block_ids())
              )
          )
          -- Employee: strictly self
          OR (
              e.id = v_caller_emp_id
          )
      )
      -- User filter intersection
      AND (v_effective_emp_id IS NULL OR e.id = v_effective_emp_id)
      AND (p_district_id IS NULL OR (
          e.home_district_id = p_district_id 
          OR EXISTS (SELECT 1 FROM public.employee_geography_mappings egm WHERE egm.employee_id = e.id AND egm.district_id = p_district_id)
      ))
      AND (p_block_id IS NULL OR EXISTS (
          SELECT 1 FROM public.employee_geography_mappings egm WHERE egm.employee_id = e.id AND egm.block_id = p_block_id
      ))
      AND (p_project_id IS NULL OR EXISTS (
          SELECT 1 FROM public.employee_project_mappings epm WHERE epm.employee_id = e.id AND epm.project_id = p_project_id
      ));

    -- 1. Active staff count in scope
    SELECT COUNT(*) INTO v_active_staff_count FROM _tmp_scoped_emps;

    -- 2. Present Days (Attendance records with status PRESENT, LATE, HALF_DAY)
    SELECT COUNT(*) INTO v_total_present_days
    FROM public.attendance_records ar
    JOIN _tmp_scoped_emps se ON ar.employee_id = se.id
    WHERE ar.attendance_date BETWEEN p_start_date AND p_end_date
      AND ar.status IN ('PRESENT', 'LATE', 'HALF_DAY');

    -- Total attendance records for rate calculation
    SELECT COUNT(*) INTO v_total_attendance_records
    FROM public.attendance_records ar
    JOIN _tmp_scoped_emps se ON ar.employee_id = se.id
    WHERE ar.attendance_date BETWEEN p_start_date AND p_end_date;

    -- 3. Field Visits count
    SELECT COUNT(*) INTO v_total_field_visits
    FROM public.field_visits fv
    JOIN _tmp_scoped_emps se ON fv.employee_id = se.id
    WHERE fv.visit_date BETWEEN p_start_date AND p_end_date;

    -- 4. DAR entries & total hours
    SELECT COALESCE(SUM(da.duration_hours), 0), COUNT(*)
    INTO v_total_dar_hours, v_total_dar_entries
    FROM public.daily_activities da
    JOIN _tmp_scoped_emps se ON da.employee_id = se.id
    WHERE da.activity_date BETWEEN p_start_date AND p_end_date;

    -- 5. Approved Leave days overlapping the period
    SELECT COALESCE(SUM(lr.total_days), 0)
    INTO v_approved_leave_days
    FROM public.leave_requests lr
    JOIN _tmp_scoped_emps se ON lr.employee_id = se.id
    WHERE lr.approval_status = 'APPROVED'
      AND lr.start_date <= p_end_date
      AND lr.end_date >= p_start_date;

    -- 6. Completed tours count
    SELECT COUNT(*) INTO v_completed_tours_count
    FROM public.tour_plans tp
    JOIN _tmp_scoped_emps se ON tp.employee_id = se.id
    WHERE tp.approval_status = 'APPROVED'
      AND tp.start_date <= p_end_date
      AND tp.end_date >= p_start_date;

    -- 7. Pending Regularisations count (requires management action)
    SELECT COUNT(*) INTO v_pending_regularisations_count
    FROM public.attendance_regularisations ar_reg
    JOIN _tmp_scoped_emps se ON ar_reg.employee_id = se.id
    WHERE ar_reg.approval_status = 'SUBMITTED'
      AND ar_reg.attendance_date BETWEEN p_start_date AND p_end_date;

    -- 8. Pending Leaves count
    SELECT COUNT(*) INTO v_pending_leaves_count
    FROM public.leave_requests lr_pen
    JOIN _tmp_scoped_emps se ON lr_pen.employee_id = se.id
    WHERE lr_pen.approval_status = 'SUBMITTED'
      AND lr_pen.start_date <= p_end_date
      AND lr_pen.end_date >= p_start_date;

    -- 9. Active Compliance Rate
    SELECT 
        CASE 
            WHEN COUNT(*) = 0 THEN 100.00
            ELSE ROUND((100.0 * COUNT(*) FILTER (WHERE classification = 'COMPLIANT')) / COUNT(*), 2)
        END
    INTO v_active_compliance_rate
    FROM public.compliance_evaluations ce
    JOIN _tmp_scoped_emps se ON ce.employee_id = se.id
    WHERE ce.is_current = TRUE;

    -- 10. Attendance Rate Calculation
    IF v_total_attendance_records > 0 THEN
        v_attendance_rate := ROUND((100.0 * v_total_present_days) / v_total_attendance_records, 2);
    ELSE
        v_attendance_rate := 100.00;
    END IF;

    -- Return consolidated JSONB object
    RETURN jsonb_build_object(
        'activeStaffCount', v_active_staff_count,
        'attendanceRatePercent', v_attendance_rate,
        'totalPresentDays', v_total_present_days,
        'totalFieldVisits', v_total_field_visits,
        'totalDarHours', v_total_dar_hours,
        'totalDarEntries', v_total_dar_entries,
        'approvedLeaveDays', v_approved_leave_days,
        'completedToursCount', v_completed_tours_count,
        'pendingRegularisationsCount', v_pending_regularisations_count,
        'pendingLeavesCount', v_pending_leaves_count,
        'activeComplianceRatePercent', v_active_compliance_rate,
        'reportingPeriodStart', p_start_date,
        'reportingPeriodEnd', p_end_date
    );
END;
$$;


-- ----------------------------------------------------------------------------
-- 4. GRANTS AND REVOCATIONS (LEAST PRIVILEGE)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION public.fn_get_reporting_summary TO authenticated;
        GRANT EXECUTE ON FUNCTION public.fn_audit_report_export TO authenticated;
    END IF;
END $$;

REVOKE ALL ON FUNCTION public.fn_get_reporting_summary FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_audit_report_export FROM PUBLIC;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON FUNCTION public.fn_get_reporting_summary FROM anon;
        REVOKE ALL ON FUNCTION public.fn_audit_report_export FROM anon;
    END IF;
END $$;
-- ============================================================================
-- Migration: 20261109000005_phase16_integrated_qa_and_security_hardening.sql
-- Description: Phase 16 - Integrated System QA, Security Hardening & Data Accuracy
--
-- Implements:
-- 1. SEC-15-02 Remediation: Harmonizes Table RLS SELECT policies on daily_activities,
--    attendance_records, and tour_plans to include employee_geography_mappings for
--    District and Block Managers, matching fn_get_reporting_summary scoping.
-- 2. DAT-15-01 Remediation: Replaces COUNT(*) with COUNT(DISTINCT (employee_id, attendance_date))
--    in fn_get_reporting_summary to eliminate multi-punch attendance day inflation.
-- 3. DAT-15-02 Remediation: Clips multi-day leave requests in fn_get_reporting_summary
--    to reporting window bounds using LEAST/GREATEST date intersection.
-- 4. PERF-15-01 Remediation: Implements authoritative server-side aggregation function
--    fn_get_leave_ledger_summary to eliminate PostgREST 1,000-row batch truncation.
-- 5. Strict least-privilege execution grants and public/anon revocations.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. HARMONIZE TABLE RLS POLICIES WITH GEOGRAPHIC MAPPINGS (SEC-15-02)
-- ----------------------------------------------------------------------------

-- 1.1 Daily Activities SELECT Policy
DROP POLICY IF EXISTS "Daily activities select policy" ON public.daily_activities;
CREATE POLICY "Daily activities select policy" ON public.daily_activities
    FOR SELECT TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
        OR is_mis_manager()
        OR get_auth_user_role() = 'STATE_MANAGER'
        OR (get_auth_user_role() = 'PROGRAMME_MANAGER' AND employee_id IN (
            SELECT ep.employee_id FROM public.employee_project_mappings ep
            WHERE ep.project_id = ANY(get_auth_user_project_ids())
        ))
        OR (get_auth_user_role() = 'DISTRICT_MANAGER' AND (
            employee_id IN (SELECT e.id FROM public.employees e WHERE e.reporting_manager_id = get_auth_employee_id())
            OR employee_id IN (SELECT e.id FROM public.employees e WHERE e.home_district_id = ANY(get_auth_user_district_ids()))
            OR EXISTS (
                SELECT 1 FROM public.employee_geography_mappings egm 
                WHERE egm.employee_id = daily_activities.employee_id 
                  AND egm.district_id = ANY(get_auth_user_district_ids())
            )
        ))
        OR (get_auth_user_role() = 'BLOCK_MANAGER' AND (
            employee_id IN (SELECT e.id FROM public.employees e WHERE e.reporting_manager_id = get_auth_employee_id())
            OR EXISTS (
                SELECT 1 FROM public.employee_geography_mappings egm 
                WHERE egm.employee_id = daily_activities.employee_id 
                  AND egm.block_id = ANY(get_auth_user_block_ids())
            )
        ))
    );

-- 1.2 Attendance Records SELECT Policy
DROP POLICY IF EXISTS "Attendance select policy" ON public.attendance_records;
CREATE POLICY "Attendance select policy" ON public.attendance_records
    FOR SELECT TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
        OR is_mis_manager()
        OR get_auth_user_role() = 'STATE_MANAGER'
        OR (get_auth_user_role() = 'PROGRAMME_MANAGER' AND employee_id IN (
            SELECT ep.employee_id FROM public.employee_project_mappings ep
            WHERE ep.project_id = ANY(get_auth_user_project_ids())
        ))
        OR (get_auth_user_role() = 'DISTRICT_MANAGER' AND (
            employee_id IN (SELECT e.id FROM public.employees e WHERE e.reporting_manager_id = get_auth_employee_id())
            OR employee_id IN (SELECT e.id FROM public.employees e WHERE e.home_district_id = ANY(get_auth_user_district_ids()))
            OR EXISTS (
                SELECT 1 FROM public.employee_geography_mappings egm 
                WHERE egm.employee_id = attendance_records.employee_id 
                  AND egm.district_id = ANY(get_auth_user_district_ids())
            )
        ))
        OR (get_auth_user_role() = 'BLOCK_MANAGER' AND (
            employee_id IN (SELECT e.id FROM public.employees e WHERE e.reporting_manager_id = get_auth_employee_id())
            OR EXISTS (
                SELECT 1 FROM public.employee_geography_mappings egm 
                WHERE egm.employee_id = attendance_records.employee_id 
                  AND egm.block_id = ANY(get_auth_user_block_ids())
            )
        ))
    );

-- 1.3 Tour Plans SELECT Policy
DROP POLICY IF EXISTS "Tour plans select policy" ON public.tour_plans;
CREATE POLICY "Tour plans select policy" ON public.tour_plans
    FOR SELECT TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
        OR is_mis_manager()
        OR get_auth_user_role() = 'STATE_MANAGER'
        OR (get_auth_user_role() = 'PROGRAMME_MANAGER' AND employee_id IN (
            SELECT ep.employee_id FROM public.employee_project_mappings ep
            WHERE ep.project_id = ANY(get_auth_user_project_ids())
        ))
        OR (get_auth_user_role() = 'DISTRICT_MANAGER' AND (
            employee_id IN (SELECT e.id FROM public.employees e WHERE e.reporting_manager_id = get_auth_employee_id())
            OR employee_id IN (SELECT e.id FROM public.employees e WHERE e.home_district_id = ANY(get_auth_user_district_ids()))
            OR EXISTS (
                SELECT 1 FROM public.employee_geography_mappings egm 
                WHERE egm.employee_id = tour_plans.employee_id 
                  AND egm.district_id = ANY(get_auth_user_district_ids())
            )
        ))
        OR (get_auth_user_role() = 'BLOCK_MANAGER' AND (
            employee_id IN (SELECT e.id FROM public.employees e WHERE e.reporting_manager_id = get_auth_employee_id())
            OR EXISTS (
                SELECT 1 FROM public.employee_geography_mappings egm 
                WHERE egm.employee_id = tour_plans.employee_id 
                  AND egm.block_id = ANY(get_auth_user_block_ids())
            )
        ))
    );


-- ----------------------------------------------------------------------------
-- 2. HARDENED REPORTING SUMMARY FUNCTION (DAT-15-01 & DAT-15-02)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_get_reporting_summary(
    p_start_date DATE,
    p_end_date DATE,
    p_project_id UUID DEFAULT NULL,
    p_district_id UUID DEFAULT NULL,
    p_block_id UUID DEFAULT NULL,
    p_employee_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_role TEXT;
    v_caller_emp_id UUID;
    v_effective_emp_id UUID := p_employee_id;
    
    v_active_staff_count INTEGER := 0;
    v_total_present_days INTEGER := 0;
    v_total_field_visits INTEGER := 0;
    v_total_dar_hours NUMERIC(10, 2) := 0;
    v_total_dar_entries INTEGER := 0;
    v_approved_leave_days NUMERIC(10, 1) := 0;
    v_completed_tours_count INTEGER := 0;
    v_pending_regularisations_count INTEGER := 0;
    v_pending_leaves_count INTEGER := 0;
    v_active_compliance_rate NUMERIC(5, 2) := 100.0;
    v_attendance_rate NUMERIC(5, 2) := 0.0;
    v_calendar_days INTEGER;
    v_expected_working_days INTEGER := 0;
    v_distinct_attendance_dates INTEGER := 0;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized: Caller is not authenticated';
    END IF;

    v_role := get_auth_user_role();
    v_caller_emp_id := get_auth_employee_id();

    IF v_caller_emp_id IS NULL THEN
        RAISE EXCEPTION 'Forbidden: Active employee profile not found for authenticated user';
    END IF;

    -- Strict least-privilege boundary for EMPLOYEE role: can only view self metrics
    IF v_role = 'EMPLOYEE' THEN
        v_effective_emp_id := v_caller_emp_id;
    END IF;

    -- Calculate total calendar days in window
    v_calendar_days := GREATEST(1, (p_end_date - p_start_date + 1));

    -- Bounded Temporary CTE evaluation of scoped employees
    CREATE TEMPORARY TABLE _tmp_scoped_emps ON COMMIT DROP AS
    SELECT DISTINCT e.id
    FROM public.employees e
    WHERE e.is_active = TRUE
      AND (
          -- Super Admin and MIS Manager have system-wide visibility
          is_super_admin() OR is_mis_manager()
          -- Programme Manager: restricted to employees assigned to same project(s)
          OR (
              v_role = 'PROGRAMME_MANAGER'
              AND EXISTS (
                  SELECT 1 FROM public.employee_project_mappings epm
                  WHERE epm.employee_id = e.id
                    AND epm.project_id = ANY(get_auth_user_project_ids())
              )
          )
          -- State Manager: restricted to employees in state
          OR (
              v_role = 'STATE_MANAGER'
              AND EXISTS (
                  SELECT 1 FROM public.geographic_districts gd
                  WHERE (gd.id = e.home_district_id OR EXISTS (
                      SELECT 1 FROM public.employee_geography_mappings egm 
                      WHERE egm.employee_id = e.id AND egm.district_id = gd.id
                  ))
                  AND gd.state_name IN (
                      SELECT gd2.state_name FROM public.geographic_districts gd2
                      WHERE gd2.id = ANY(get_auth_user_district_ids())
                  )
              )
          )
          -- District Manager: restricted to caller's assigned districts
          OR (
              v_role = 'DISTRICT_MANAGER'
              AND (
                  e.home_district_id = ANY(get_auth_user_district_ids())
                  OR EXISTS (
                      SELECT 1 FROM public.employee_geography_mappings egm
                      WHERE egm.employee_id = e.id
                        AND egm.district_id = ANY(get_auth_user_district_ids())
                  )
              )
          )
          -- Block Manager: restricted to caller's assigned blocks
          OR (
              v_role = 'BLOCK_MANAGER'
              AND EXISTS (
                  SELECT 1 FROM public.employee_geography_mappings egm
                  WHERE egm.employee_id = e.id
                    AND egm.block_id = ANY(get_auth_user_block_ids())
              )
          )
          -- Employee: strictly self
          OR (
              e.id = v_caller_emp_id
          )
      )
      -- User filter intersection
      AND (v_effective_emp_id IS NULL OR e.id = v_effective_emp_id)
      AND (p_district_id IS NULL OR (
          e.home_district_id = p_district_id 
          OR EXISTS (SELECT 1 FROM public.employee_geography_mappings egm WHERE egm.employee_id = e.id AND egm.district_id = p_district_id)
      ))
      AND (p_block_id IS NULL OR EXISTS (
          SELECT 1 FROM public.employee_geography_mappings egm WHERE egm.employee_id = e.id AND egm.block_id = p_block_id
      ))
      AND (p_project_id IS NULL OR EXISTS (
          SELECT 1 FROM public.employee_project_mappings epm WHERE epm.employee_id = e.id AND epm.project_id = p_project_id
      ));

    -- 1. Active staff count in scope
    SELECT COUNT(*) INTO v_active_staff_count FROM _tmp_scoped_emps;

    -- 2. Present Days (DAT-15-01 Remediation: COUNT DISTINCT employee-date combinations)
    SELECT COUNT(DISTINCT (ar.employee_id, ar.attendance_date)) INTO v_total_present_days
    FROM public.attendance_records ar
    JOIN _tmp_scoped_emps se ON ar.employee_id = se.id
    WHERE ar.attendance_date BETWEEN p_start_date AND p_end_date
      AND ar.status IN ('PRESENT', 'LATE', 'HALF_DAY');

    -- Total distinct attendance employee-date records for rate calculation denominator
    SELECT COUNT(DISTINCT (ar.employee_id, ar.attendance_date)) INTO v_distinct_attendance_dates
    FROM public.attendance_records ar
    JOIN _tmp_scoped_emps se ON ar.employee_id = se.id
    WHERE ar.attendance_date BETWEEN p_start_date AND p_end_date;

    -- 3. Field Visits count
    SELECT COUNT(*) INTO v_total_field_visits
    FROM public.field_visits fv
    JOIN _tmp_scoped_emps se ON fv.employee_id = se.id
    WHERE fv.visit_date BETWEEN p_start_date AND p_end_date;

    -- 4. DAR entries & total hours
    SELECT COALESCE(SUM(da.duration_hours), 0), COUNT(*)
    INTO v_total_dar_hours, v_total_dar_entries
    FROM public.daily_activities da
    JOIN _tmp_scoped_emps se ON da.employee_id = se.id
    WHERE da.activity_date BETWEEN p_start_date AND p_end_date;

    -- 5. Approved Leave days (DAT-15-02 Remediation: Clip multi-day leave to reporting bounds)
    SELECT COALESCE(SUM(
        GREATEST(0, LEAST(lr.end_date, p_end_date) - GREATEST(lr.start_date, p_start_date) + 1)
    ), 0)
    INTO v_approved_leave_days
    FROM public.leave_requests lr
    JOIN _tmp_scoped_emps se ON lr.employee_id = se.id
    WHERE lr.approval_status = 'APPROVED'
      AND lr.start_date <= p_end_date
      AND lr.end_date >= p_start_date;

    -- 6. Completed tours count
    SELECT COUNT(*) INTO v_completed_tours_count
    FROM public.tour_plans tp
    JOIN _tmp_scoped_emps se ON tp.employee_id = se.id
    WHERE tp.approval_status = 'APPROVED'
      AND tp.start_date <= p_end_date
      AND tp.end_date >= p_start_date;

    -- 7. Pending Regularisations count (requires management action)
    SELECT COUNT(*) INTO v_pending_regularisations_count
    FROM public.attendance_regularisations ar_reg
    JOIN _tmp_scoped_emps se ON ar_reg.employee_id = se.id
    WHERE ar_reg.approval_status = 'SUBMITTED'
      AND ar_reg.attendance_date BETWEEN p_start_date AND p_end_date;

    -- 8. Pending Leaves count
    SELECT COUNT(*) INTO v_pending_leaves_count
    FROM public.leave_requests lr_pen
    JOIN _tmp_scoped_emps se ON lr_pen.employee_id = se.id
    WHERE lr_pen.approval_status = 'SUBMITTED'
      AND lr_pen.start_date <= p_end_date
      AND lr_pen.end_date >= p_start_date;

    -- 9. Active Compliance Rate
    SELECT 
        CASE 
            WHEN COUNT(*) = 0 THEN 100.00
            ELSE ROUND((100.0 * COUNT(*) FILTER (WHERE classification = 'COMPLIANT')) / COUNT(*), 2)
        END
    INTO v_active_compliance_rate
    FROM public.compliance_evaluations ce
    JOIN _tmp_scoped_emps se ON ce.employee_id = se.id
    WHERE ce.is_current = TRUE;

    -- 10. Attendance Rate Calculation (based on distinct dates)
    IF v_distinct_attendance_dates > 0 THEN
        v_attendance_rate := ROUND((100.0 * v_total_present_days) / v_distinct_attendance_dates, 2);
    ELSE
        v_attendance_rate := 100.00;
    END IF;

    -- Return consolidated JSONB object
    RETURN jsonb_build_object(
        'activeStaffCount', v_active_staff_count,
        'attendanceRatePercent', v_attendance_rate,
        'totalPresentDays', v_total_present_days,
        'totalFieldVisits', v_total_field_visits,
        'totalDarHours', v_total_dar_hours,
        'totalDarEntries', v_total_dar_entries,
        'approvedLeaveDays', v_approved_leave_days,
        'completedToursCount', v_completed_tours_count,
        'pendingRegularisationsCount', v_pending_regularisations_count,
        'pendingLeavesCount', v_pending_leaves_count,
        'activeComplianceRatePercent', v_active_compliance_rate,
        'reportingPeriodStart', p_start_date,
        'reportingPeriodEnd', p_end_date
    );
END;
$$;


-- ----------------------------------------------------------------------------
-- 3. SERVER-SIDE LEAVE LEDGER AGGREGATION RPC (PERF-15-01)
-- ----------------------------------------------------------------------------
-- Directly aggregates opening, credited, and debited leave days database-side
-- to guarantee zero truncation when querying across high-volume transaction history.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_get_leave_ledger_summary(
    p_employee_ids UUID[],
    p_start_date DATE,
    p_end_date DATE
)
RETURNS TABLE (
    employee_id UUID,
    leave_type_id UUID,
    opening_balance NUMERIC,
    credited_days NUMERIC,
    debited_days NUMERIC,
    closing_balance NUMERIC
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Unauthorized: Caller is not authenticated';
    END IF;

    RETURN QUERY
    WITH pre_window AS (
        SELECT 
            ll.employee_id AS emp_id,
            ll.leave_type_id AS lt_id,
            COALESCE(SUM(CASE WHEN ll.transaction_type IN ('ALLOCATION', 'CREDIT') THEN ll.days ELSE 0 END), 0) -
            COALESCE(SUM(CASE WHEN ll.transaction_type = 'DEBIT' THEN ll.days ELSE 0 END), 0) AS opening
        FROM public.leave_ledger ll
        WHERE ll.employee_id = ANY(p_employee_ids)
          AND ll.created_at::DATE < p_start_date
        GROUP BY ll.employee_id, ll.leave_type_id
    ),
    in_window AS (
        SELECT 
            ll.employee_id AS emp_id,
            ll.leave_type_id AS lt_id,
            COALESCE(SUM(CASE WHEN ll.transaction_type IN ('ALLOCATION', 'CREDIT') THEN ll.days ELSE 0 END), 0) AS credited,
            COALESCE(SUM(CASE WHEN ll.transaction_type = 'DEBIT' THEN ll.days ELSE 0 END), 0) AS debited
        FROM public.leave_ledger ll
        WHERE ll.employee_id = ANY(p_employee_ids)
          AND ll.created_at::DATE BETWEEN p_start_date AND p_end_date
        GROUP BY ll.employee_id, ll.leave_type_id
    ),
    combos AS (
        SELECT e.id AS emp_id, lt.id AS lt_id
        FROM unnest(p_employee_ids) AS e(id)
        CROSS JOIN public.leave_types lt
    )
    SELECT 
        c.emp_id AS employee_id,
        c.lt_id AS leave_type_id,
        COALESCE(pw.opening, 0)::NUMERIC AS opening_balance,
        COALESCE(iw.credited, 0)::NUMERIC AS credited_days,
        COALESCE(iw.debited, 0)::NUMERIC AS debited_days,
        (COALESCE(pw.opening, 0) + COALESCE(iw.credited, 0) - COALESCE(iw.debited, 0))::NUMERIC AS closing_balance
    FROM combos c
    LEFT JOIN pre_window pw ON c.emp_id = pw.emp_id AND c.lt_id = pw.lt_id
    LEFT JOIN in_window iw ON c.emp_id = iw.emp_id AND c.lt_id = iw.lt_id;
END;
$$;


-- ----------------------------------------------------------------------------
-- 4. GRANTS AND REVOCATIONS
-- ----------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION public.fn_get_reporting_summary TO authenticated;
        GRANT EXECUTE ON FUNCTION public.fn_get_leave_ledger_summary TO authenticated;
    END IF;
END $$;

REVOKE ALL ON FUNCTION public.fn_get_reporting_summary FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_get_leave_ledger_summary FROM PUBLIC;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON FUNCTION public.fn_get_reporting_summary FROM anon;
        REVOKE ALL ON FUNCTION public.fn_get_leave_ledger_summary FROM anon;
    END IF;
END $$;
