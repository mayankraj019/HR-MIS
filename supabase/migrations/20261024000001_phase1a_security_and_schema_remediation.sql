-- ============================================================================
-- Enterprise HR MIS: Phase 1A Security and Schema Remediation Migration
-- Project: Swayamshree Project (SSP 2.0) - BAIF Livelihoods (Gujarat)
-- Target: PostgreSQL 16+ on Supabase Managed Engine
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ROLE MODEL CORRECTION & EXISTING DATA SAFETY
-- ----------------------------------------------------------------------------
-- The seven agreed account types:
--   1. SUPER_ADMIN
--   2. PROGRAMME_MANAGER
--   3. STATE_MANAGER
--   4. DISTRICT_MANAGER
--   5. BLOCK_MANAGER
--   6. MIS_MANAGER
--   7. EMPLOYEE

-- Safely migrate any existing legacy role values to the seven agreed account types
UPDATE employees
SET primary_role = CASE
    WHEN primary_role = 'SYSTEM_ADMIN' THEN 'SUPER_ADMIN'
    WHEN primary_role = 'HR_ADMIN' THEN 'SUPER_ADMIN'
    WHEN primary_role = 'PROJECT_COORDINATOR' THEN 'PROGRAMME_MANAGER'
    WHEN primary_role = 'SENIOR_MANAGEMENT' THEN 'PROGRAMME_MANAGER'
    WHEN primary_role = 'GEOGRAPHY_COORDINATOR' THEN 'DISTRICT_MANAGER'
    WHEN primary_role = 'REPORTING_MANAGER' THEN 'BLOCK_MANAGER'
    WHEN primary_role = 'EMPLOYEE' THEN 'EMPLOYEE'
    ELSE 'EMPLOYEE'
END;

-- Update the check constraint on employees.primary_role
ALTER TABLE employees DROP CONSTRAINT IF EXISTS employees_primary_role_check;
ALTER TABLE employees ADD CONSTRAINT employees_primary_role_check CHECK (
    primary_role IN (
        'SUPER_ADMIN',
        'PROGRAMME_MANAGER',
        'STATE_MANAGER',
        'DISTRICT_MANAGER',
        'BLOCK_MANAGER',
        'MIS_MANAGER',
        'EMPLOYEE'
    )
);

-- Set default role to EMPLOYEE (least privilege)
ALTER TABLE employees ALTER COLUMN primary_role SET DEFAULT 'EMPLOYEE';

-- ----------------------------------------------------------------------------
-- 2. ADMINISTRATIVE GEOGRAPHY MAPPINGS TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS employee_geography_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    district_id UUID NOT NULL REFERENCES geographic_districts(id) ON DELETE RESTRICT,
    block_id UUID REFERENCES geographic_blocks(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (employee_id, district_id, block_id)
);

ALTER TABLE employee_geography_mappings ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 3. SECURITY DEFINER HELPER FUNCTIONS
-- ----------------------------------------------------------------------------
-- Resolves the active employee record ID for the authenticated session
CREATE OR REPLACE FUNCTION get_auth_employee_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT id FROM employees WHERE user_id = auth.uid() AND is_active = TRUE LIMIT 1;
$$;

-- Resolves the primary role of the authenticated session
CREATE OR REPLACE FUNCTION get_auth_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT primary_role FROM employees WHERE user_id = auth.uid() AND is_active = TRUE LIMIT 1;
$$;

-- Checks if session belongs to SUPER_ADMIN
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

-- Checks if session belongs to MIS_MANAGER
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

-- Returns array of project IDs assigned to the session employee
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

-- Returns array of district IDs assigned to the session employee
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

-- Returns array of block IDs assigned to the session employee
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

-- ----------------------------------------------------------------------------
-- 4. ROLE ESCALATION & PROFILE INTEGRITY PROTECTION TRIGGER
-- ----------------------------------------------------------------------------
-- Prevents non-super-admins from modifying their own or others' roles/activation status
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

-- ----------------------------------------------------------------------------
-- 5. IMMUTABLE SYSTEM AUDIT LOGGING ENGINE
-- ----------------------------------------------------------------------------
-- Trigger function capturing INSERT, UPDATE, and DELETE on all core tables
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
    -- Resolve authenticated user (null for system/background jobs)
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

    -- Sanitize sensitive fields if present
    IF v_new_data IS NOT NULL THEN
        v_new_data := v_new_data - 'password' - 'access_token' - 'token' - 'service_role_key';
    END IF;
    IF v_old_data IS NOT NULL THEN
        v_old_data := v_old_data - 'password' - 'access_token' - 'token' - 'service_role_key';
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

-- Attach audit triggers to all transactional tables
DROP TRIGGER IF EXISTS trg_audit_employees ON employees;
CREATE TRIGGER trg_audit_employees
    AFTER INSERT OR UPDATE OR DELETE ON employees
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_employee_projects ON employee_project_mappings;
CREATE TRIGGER trg_audit_employee_projects
    AFTER INSERT OR UPDATE OR DELETE ON employee_project_mappings
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_employee_geography ON employee_geography_mappings;
CREATE TRIGGER trg_audit_employee_geography
    AFTER INSERT OR UPDATE OR DELETE ON employee_geography_mappings
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_attendance ON attendance_records;
CREATE TRIGGER trg_audit_attendance
    AFTER INSERT OR UPDATE OR DELETE ON attendance_records
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_field_visits ON field_visits;
CREATE TRIGGER trg_audit_field_visits
    AFTER INSERT OR UPDATE OR DELETE ON field_visits
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_daily_activities ON daily_activities;
CREATE TRIGGER trg_audit_daily_activities
    AFTER INSERT OR UPDATE OR DELETE ON daily_activities
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_tour_plans ON tour_plans;
CREATE TRIGGER trg_audit_tour_plans
    AFTER INSERT OR UPDATE OR DELETE ON tour_plans
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_tour_reports ON tour_reports;
CREATE TRIGGER trg_audit_tour_reports
    AFTER INSERT OR UPDATE OR DELETE ON tour_reports
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_leave_requests ON leave_requests;
CREATE TRIGGER trg_audit_leave_requests
    AFTER INSERT OR UPDATE OR DELETE ON leave_requests
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_leave_ledger ON leave_ledger;
CREATE TRIGGER trg_audit_leave_ledger
    AFTER INSERT OR UPDATE OR DELETE ON leave_ledger
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

-- Ensure strict immutability: Revoke write operations on system_activity_logs
REVOKE UPDATE, DELETE ON system_activity_logs FROM PUBLIC, authenticated, anon;

-- ----------------------------------------------------------------------------
-- 6. CORRECTED ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------

-- Drop legacy partial policies from baseline migration
DROP POLICY IF EXISTS "Employees can view own attendance" ON attendance_records;
DROP POLICY IF EXISTS "Employees can insert own attendance" ON attendance_records;
DROP POLICY IF EXISTS "Employees can view own field visits" ON field_visits;
DROP POLICY IF EXISTS "Employees can insert own field visits" ON field_visits;
DROP POLICY IF EXISTS "Employees can view own daily activities" ON daily_activities;
DROP POLICY IF EXISTS "Employees can insert own daily activities" ON daily_activities;

-- A. GEOGRAPHIC MASTER (Districts, Blocks, Villages)
DROP POLICY IF EXISTS "Admin modify geography districts" ON geographic_districts;
CREATE POLICY "Admin modify geography districts" ON geographic_districts
    FOR ALL TO authenticated USING (is_super_admin()) WITH CHECK (is_super_admin());

DROP POLICY IF EXISTS "Admin modify geography blocks" ON geographic_blocks;
CREATE POLICY "Admin modify geography blocks" ON geographic_blocks
    FOR ALL TO authenticated USING (is_super_admin()) WITH CHECK (is_super_admin());

DROP POLICY IF EXISTS "Admin modify geography villages" ON geographic_villages;
CREATE POLICY "Admin modify geography villages" ON geographic_villages
    FOR ALL TO authenticated USING (is_super_admin()) WITH CHECK (is_super_admin());

-- B. PROJECTS MASTER
DROP POLICY IF EXISTS "Admin modify projects" ON projects;
CREATE POLICY "Admin modify projects" ON projects
    FOR ALL TO authenticated USING (is_super_admin()) WITH CHECK (is_super_admin());

-- C. EMPLOYEES DIRECTORY
DROP POLICY IF EXISTS "Employees can view active staff" ON employees;
CREATE POLICY "Employees can view active staff" ON employees
    FOR SELECT TO authenticated
    USING (is_active = TRUE OR is_super_admin() OR id = get_auth_employee_id());

DROP POLICY IF EXISTS "Super Admin can insert employees" ON employees;
CREATE POLICY "Super Admin can insert employees" ON employees
    FOR INSERT TO authenticated
    WITH CHECK (is_super_admin());

DROP POLICY IF EXISTS "Employee profile update policy" ON employees;
CREATE POLICY "Employee profile update policy" ON employees
    FOR UPDATE TO authenticated
    USING (id = get_auth_employee_id() OR is_super_admin())
    WITH CHECK (id = get_auth_employee_id() OR is_super_admin());

DROP POLICY IF EXISTS "Super Admin delete employees" ON employees;
CREATE POLICY "Super Admin delete employees" ON employees
    FOR DELETE TO authenticated
    USING (is_super_admin());

-- D. EMPLOYEE PROJECT MAPPINGS
DROP POLICY IF EXISTS "View project mappings" ON employee_project_mappings;
CREATE POLICY "View project mappings" ON employee_project_mappings
    FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Manage project mappings" ON employee_project_mappings;
CREATE POLICY "Manage project mappings" ON employee_project_mappings
    FOR ALL TO authenticated
    USING (is_super_admin() OR get_auth_user_role() = 'PROGRAMME_MANAGER')
    WITH CHECK (is_super_admin() OR get_auth_user_role() = 'PROGRAMME_MANAGER');

-- E. EMPLOYEE GEOGRAPHY MAPPINGS
DROP POLICY IF EXISTS "View geography mappings" ON employee_geography_mappings;
CREATE POLICY "View geography mappings" ON employee_geography_mappings
    FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Manage geography mappings" ON employee_geography_mappings;
CREATE POLICY "Manage geography mappings" ON employee_geography_mappings
    FOR ALL TO authenticated
    USING (is_super_admin() OR get_auth_user_role() = 'STATE_MANAGER')
    WITH CHECK (is_super_admin() OR get_auth_user_role() = 'STATE_MANAGER');

-- F. ATTENDANCE RECORDS
CREATE POLICY "Attendance select policy" ON attendance_records
    FOR SELECT TO authenticated
    USING (
        -- Self access
        employee_id = get_auth_employee_id()
        -- Super Admin & MIS Manager organization-wide read
        OR is_super_admin()
        OR is_mis_manager()
        -- State Manager state oversight
        OR get_auth_user_role() = 'STATE_MANAGER'
        -- Programme Manager project oversight
        OR (get_auth_user_role() = 'PROGRAMME_MANAGER' AND employee_id IN (
            SELECT ep.employee_id FROM employee_project_mappings ep
            WHERE ep.project_id = ANY(get_auth_user_project_ids())
        ))
        -- District Manager district oversight
        OR (get_auth_user_role() = 'DISTRICT_MANAGER' AND employee_id IN (
            SELECT e.id FROM employees e
            WHERE e.home_district_id = ANY(get_auth_user_district_ids())
        ))
        -- Block Manager block & reporting line oversight
        OR (get_auth_user_role() = 'BLOCK_MANAGER' AND employee_id IN (
            SELECT e.id FROM employees e
            WHERE e.reporting_manager_id = get_auth_employee_id()
        ))
    );

CREATE POLICY "Attendance insert policy" ON attendance_records
    FOR INSERT TO authenticated
    WITH CHECK (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
    );

CREATE POLICY "Attendance update policy" ON attendance_records
    FOR UPDATE TO authenticated
    USING (
        -- Allow self check-out update on same-day record
        (employee_id = get_auth_employee_id() AND attendance_date = CURRENT_DATE)
        -- Allow managers to update status for regularisation / approval
        OR is_super_admin()
        OR (get_auth_user_role() IN ('BLOCK_MANAGER', 'DISTRICT_MANAGER', 'PROGRAMME_MANAGER') AND employee_id IN (
            SELECT e.id FROM employees e WHERE e.reporting_manager_id = get_auth_employee_id()
        ))
    )
    WITH CHECK (
        (employee_id = get_auth_employee_id() AND attendance_date = CURRENT_DATE)
        OR is_super_admin()
        OR (get_auth_user_role() IN ('BLOCK_MANAGER', 'DISTRICT_MANAGER', 'PROGRAMME_MANAGER'))
    );

CREATE POLICY "Attendance delete policy" ON attendance_records
    FOR DELETE TO authenticated
    USING (is_super_admin());

-- G. FIELD VISITS
CREATE POLICY "Field visits select policy" ON field_visits
    FOR SELECT TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
        OR is_mis_manager()
        OR get_auth_user_role() = 'STATE_MANAGER'
        OR (get_auth_user_role() = 'PROGRAMME_MANAGER' AND project_id = ANY(get_auth_user_project_ids()))
        OR (get_auth_user_role() = 'DISTRICT_MANAGER' AND district_id = ANY(get_auth_user_district_ids()))
        OR (get_auth_user_role() = 'BLOCK_MANAGER' AND (block_id = ANY(get_auth_user_block_ids()) OR employee_id IN (
            SELECT e.id FROM employees e WHERE e.reporting_manager_id = get_auth_employee_id()
        )))
    );

CREATE POLICY "Field visits insert policy" ON field_visits
    FOR INSERT TO authenticated
    WITH CHECK (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
    );

CREATE POLICY "Field visits update policy" ON field_visits
    FOR UPDATE TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
    )
    WITH CHECK (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
    );

CREATE POLICY "Field visits delete policy" ON field_visits
    FOR DELETE TO authenticated
    USING (is_super_admin());

-- H. DAILY ACTIVITIES (DAR)
CREATE POLICY "Daily activities select policy" ON daily_activities
    FOR SELECT TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
        OR is_mis_manager()
        OR get_auth_user_role() = 'STATE_MANAGER'
        OR (get_auth_user_role() = 'PROGRAMME_MANAGER' AND project_id = ANY(get_auth_user_project_ids()))
        OR (get_auth_user_role() IN ('DISTRICT_MANAGER', 'BLOCK_MANAGER') AND employee_id IN (
            SELECT e.id FROM employees e WHERE e.reporting_manager_id = get_auth_employee_id()
        ))
    );

CREATE POLICY "Daily activities insert policy" ON daily_activities
    FOR INSERT TO authenticated
    WITH CHECK (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
    );

CREATE POLICY "Daily activities update policy" ON daily_activities
    FOR UPDATE TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
    )
    WITH CHECK (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
    );

CREATE POLICY "Daily activities delete policy" ON daily_activities
    FOR DELETE TO authenticated
    USING (is_super_admin());

-- I. TOUR PLANS
CREATE POLICY "Tour plans select policy" ON tour_plans
    FOR SELECT TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
        OR is_mis_manager()
        OR get_auth_user_role() = 'STATE_MANAGER'
        OR (get_auth_user_role() IN ('PROGRAMME_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER') AND employee_id IN (
            SELECT e.id FROM employees e WHERE e.reporting_manager_id = get_auth_employee_id()
        ))
    );

CREATE POLICY "Tour plans insert policy" ON tour_plans
    FOR INSERT TO authenticated
    WITH CHECK (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
    );

CREATE POLICY "Tour plans update policy" ON tour_plans
    FOR UPDATE TO authenticated
    USING (
        -- Requester can update/cancel their own plan before approval
        (employee_id = get_auth_employee_id() AND approval_status IN ('DRAFT', 'SUBMITTED'))
        -- Approver can approve or reject with requester separation (cannot approve own tour plan)
        OR (is_super_admin())
        OR (employee_id != get_auth_employee_id() AND get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER'))
    )
    WITH CHECK (
        (employee_id = get_auth_employee_id() AND approval_status IN ('DRAFT', 'SUBMITTED', 'CANCELLED'))
        OR is_super_admin()
        OR (employee_id != get_auth_employee_id() AND get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER'))
    );

CREATE POLICY "Tour plans delete policy" ON tour_plans
    FOR DELETE TO authenticated
    USING (is_super_admin() OR (employee_id = get_auth_employee_id() AND approval_status = 'DRAFT'));

-- J. TOUR REPORTS
CREATE POLICY "Tour reports select policy" ON tour_reports
    FOR SELECT TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
        OR is_mis_manager()
        OR get_auth_user_role() = 'STATE_MANAGER'
        OR (get_auth_user_role() IN ('PROGRAMME_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER') AND employee_id IN (
            SELECT e.id FROM employees e WHERE e.reporting_manager_id = get_auth_employee_id()
        ))
    );

CREATE POLICY "Tour reports insert policy" ON tour_reports
    FOR INSERT TO authenticated
    WITH CHECK (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
    );

CREATE POLICY "Tour reports update policy" ON tour_reports
    FOR UPDATE TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
        OR (employee_id != get_auth_employee_id() AND get_auth_user_role() IN ('PROGRAMME_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER'))
    )
    WITH CHECK (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
        OR (employee_id != get_auth_employee_id())
    );

CREATE POLICY "Tour reports delete policy" ON tour_reports
    FOR DELETE TO authenticated
    USING (is_super_admin());

-- K. LEAVE MANAGEMENT
DROP POLICY IF EXISTS "Leave types read" ON leave_types;
CREATE POLICY "Leave types read" ON leave_types FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Admin manage leave types" ON leave_types;
CREATE POLICY "Admin manage leave types" ON leave_types
    FOR ALL TO authenticated USING (is_super_admin()) WITH CHECK (is_super_admin());

CREATE POLICY "Leave requests select policy" ON leave_requests
    FOR SELECT TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
        OR is_mis_manager()
        OR get_auth_user_role() = 'STATE_MANAGER'
        OR (get_auth_user_role() IN ('PROGRAMME_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER') AND employee_id IN (
            SELECT e.id FROM employees e WHERE e.reporting_manager_id = get_auth_employee_id()
        ))
    );

CREATE POLICY "Leave requests insert policy" ON leave_requests
    FOR INSERT TO authenticated
    WITH CHECK (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
    );

CREATE POLICY "Leave requests update policy" ON leave_requests
    FOR UPDATE TO authenticated
    USING (
        -- Requester can cancel pending leave
        (employee_id = get_auth_employee_id() AND approval_status IN ('DRAFT', 'SUBMITTED'))
        -- Approver can approve/reject with requester separation (cannot approve own leave)
        OR is_super_admin()
        OR (employee_id != get_auth_employee_id() AND get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER'))
    )
    WITH CHECK (
        (employee_id = get_auth_employee_id() AND approval_status IN ('DRAFT', 'SUBMITTED', 'CANCELLED'))
        OR is_super_admin()
        OR (employee_id != get_auth_employee_id() AND get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER'))
    );

CREATE POLICY "Leave requests delete policy" ON leave_requests
    FOR DELETE TO authenticated
    USING (is_super_admin() OR (employee_id = get_auth_employee_id() AND approval_status = 'DRAFT'));

-- L. LEAVE LEDGER
CREATE POLICY "Leave ledger select policy" ON leave_ledger
    FOR SELECT TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
        OR is_mis_manager()
        OR get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
    );

CREATE POLICY "Admin manage leave ledger" ON leave_ledger
    FOR ALL TO authenticated USING (is_super_admin()) WITH CHECK (is_super_admin());

-- M. SYSTEM ACTIVITY LOGS (AUDIT TRAIL)
CREATE POLICY "Audit trail select policy" ON system_activity_logs
    FOR SELECT TO authenticated
    USING (
        is_super_admin()
        OR is_mis_manager()
    );
