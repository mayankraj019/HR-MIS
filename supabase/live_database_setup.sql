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
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
    activity_date DATE NOT NULL,
    activity_category TEXT NOT NULL,
    description TEXT NOT NULL,
    duration_hours NUMERIC(4, 2) NOT NULL CHECK (duration_hours > 0 AND duration_hours <= 24),
    output_achieved TEXT,
    challenges_faced TEXT,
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
    total_expense_claimed NUMERIC(10, 2) NOT NULL DEFAULT 0.0,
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
    p_user_id UUID DEFAULT NULL,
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
