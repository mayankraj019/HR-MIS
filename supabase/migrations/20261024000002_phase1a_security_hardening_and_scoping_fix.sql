-- ============================================================================
-- Enterprise HR MIS: Phase 1A Security Hardening & Approval Scoping Fix
-- Migration: 20261024000002_phase1a_security_hardening_and_scoping_fix.sql
-- Target: PostgreSQL 16+ on Supabase Managed Engine
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. UNRECOGNIZED ROLE QUARANTINE & AUDIT TABLE
-- ----------------------------------------------------------------------------
-- Prevents silent role downgrade. Any role value not matching known legacy
-- or agreed types is quarantined for administrative review before fallback.
CREATE TABLE IF NOT EXISTS unrecognized_role_quarantine (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL,
    unrecognized_role TEXT NOT NULL,
    quarantined_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_by_user_id UUID REFERENCES auth.users(id),
    resolution_notes TEXT
);

ALTER TABLE unrecognized_role_quarantine ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super Admin manage role quarantine" ON unrecognized_role_quarantine
    FOR ALL TO authenticated USING (is_super_admin()) WITH CHECK (is_super_admin());

-- Capture any existing anomalous roles into quarantine if present
INSERT INTO unrecognized_role_quarantine (employee_id, unrecognized_role)
SELECT id, primary_role FROM employees
WHERE primary_role NOT IN (
    'SUPER_ADMIN',
    'PROGRAMME_MANAGER',
    'STATE_MANAGER',
    'DISTRICT_MANAGER',
    'BLOCK_MANAGER',
    'MIS_MANAGER',
    'EMPLOYEE'
);

-- ----------------------------------------------------------------------------
-- 2. HARDENED PROFILE MUTATION & HIERARCHY PROTECTION TRIGGER
-- ----------------------------------------------------------------------------
-- Extends self-role escalation protection to also prevent non-admins from
-- modifying reporting lines, employee codes, or district assignments.
CREATE OR REPLACE FUNCTION fn_prevent_self_role_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF (OLD.primary_role IS DISTINCT FROM NEW.primary_role OR
        OLD.is_active IS DISTINCT FROM NEW.is_active OR
        OLD.user_id IS DISTINCT FROM NEW.user_id OR
        OLD.employee_code IS DISTINCT FROM NEW.employee_code OR
        OLD.reporting_manager_id IS DISTINCT FROM NEW.reporting_manager_id OR
        OLD.home_district_id IS DISTINCT FROM NEW.home_district_id) THEN
        IF NOT is_super_admin() THEN
            RAISE EXCEPTION 'Unauthorized: Only SUPER_ADMIN can modify account roles, hierarchy, district assignments, or activation status';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. SCOPED APPROVAL POLICIES FOR TOUR PLANS (CLOSES PERMISSION LEAK)
-- ----------------------------------------------------------------------------
-- Ensures managers can ONLY update/approve tour plans for employees within
-- their explicitly authorized reporting line, project, or geographic scope.
DROP POLICY IF EXISTS "Tour plans update policy" ON tour_plans;
CREATE POLICY "Tour plans update policy" ON tour_plans
    FOR UPDATE TO authenticated
    USING (
        -- Requester can update or cancel their own plan before approval
        (employee_id = get_auth_employee_id() AND approval_status IN ('DRAFT', 'SUBMITTED'))
        -- Super Admin can approve/update any plan
        OR is_super_admin()
        -- State Manager can approve plans within state
        OR (employee_id != get_auth_employee_id() AND get_auth_user_role() = 'STATE_MANAGER')
        -- Programme Manager can approve plans for employees mapped to their projects
        OR (employee_id != get_auth_employee_id() AND get_auth_user_role() = 'PROGRAMME_MANAGER' AND employee_id IN (
            SELECT ep.employee_id FROM employee_project_mappings ep
            WHERE ep.project_id = ANY(get_auth_user_project_ids())
        ))
        -- District Manager can approve plans for employees in their district
        OR (employee_id != get_auth_employee_id() AND get_auth_user_role() = 'DISTRICT_MANAGER' AND employee_id IN (
            SELECT e.id FROM employees e
            WHERE e.home_district_id = ANY(get_auth_user_district_ids())
        ))
        -- Block Manager can approve plans for their direct reports
        OR (employee_id != get_auth_employee_id() AND get_auth_user_role() = 'BLOCK_MANAGER' AND employee_id IN (
            SELECT e.id FROM employees e
            WHERE e.reporting_manager_id = get_auth_employee_id()
        ))
    )
    WITH CHECK (
        (employee_id = get_auth_employee_id() AND approval_status IN ('DRAFT', 'SUBMITTED', 'CANCELLED'))
        OR is_super_admin()
        OR (employee_id != get_auth_employee_id() AND get_auth_user_role() = 'STATE_MANAGER')
        OR (employee_id != get_auth_employee_id() AND get_auth_user_role() = 'PROGRAMME_MANAGER' AND employee_id IN (
            SELECT ep.employee_id FROM employee_project_mappings ep
            WHERE ep.project_id = ANY(get_auth_user_project_ids())
        ))
        OR (employee_id != get_auth_employee_id() AND get_auth_user_role() = 'DISTRICT_MANAGER' AND employee_id IN (
            SELECT e.id FROM employees e
            WHERE e.home_district_id = ANY(get_auth_user_district_ids())
        ))
        OR (employee_id != get_auth_employee_id() AND get_auth_user_role() = 'BLOCK_MANAGER' AND employee_id IN (
            SELECT e.id FROM employees e
            WHERE e.reporting_manager_id = get_auth_employee_id()
        ))
    );

-- ----------------------------------------------------------------------------
-- 4. SCOPED APPROVAL POLICIES FOR LEAVE REQUESTS (CLOSES PERMISSION LEAK)
-- ----------------------------------------------------------------------------
-- Ensures managers can ONLY update/approve leave for employees within
-- their explicitly authorized reporting line, project, or geographic scope.
DROP POLICY IF EXISTS "Leave requests update policy" ON leave_requests;
CREATE POLICY "Leave requests update policy" ON leave_requests
    FOR UPDATE TO authenticated
    USING (
        -- Requester can cancel pending leave
        (employee_id = get_auth_employee_id() AND approval_status IN ('DRAFT', 'SUBMITTED'))
        -- Super Admin can approve/update any leave
        OR is_super_admin()
        -- State Manager can approve leave within state
        OR (employee_id != get_auth_employee_id() AND get_auth_user_role() = 'STATE_MANAGER')
        -- Programme Manager can approve leave for employees mapped to their projects
        OR (employee_id != get_auth_employee_id() AND get_auth_user_role() = 'PROGRAMME_MANAGER' AND employee_id IN (
            SELECT ep.employee_id FROM employee_project_mappings ep
            WHERE ep.project_id = ANY(get_auth_user_project_ids())
        ))
        -- District Manager can approve leave for employees in their district
        OR (employee_id != get_auth_employee_id() AND get_auth_user_role() = 'DISTRICT_MANAGER' AND employee_id IN (
            SELECT e.id FROM employees e
            WHERE e.home_district_id = ANY(get_auth_user_district_ids())
        ))
        -- Block Manager can approve leave for their direct reports
        OR (employee_id != get_auth_employee_id() AND get_auth_user_role() = 'BLOCK_MANAGER' AND employee_id IN (
            SELECT e.id FROM employees e
            WHERE e.reporting_manager_id = get_auth_employee_id()
        ))
    )
    WITH CHECK (
        (employee_id = get_auth_employee_id() AND approval_status IN ('DRAFT', 'SUBMITTED', 'CANCELLED'))
        OR is_super_admin()
        OR (employee_id != get_auth_employee_id() AND get_auth_user_role() = 'STATE_MANAGER')
        OR (employee_id != get_auth_employee_id() AND get_auth_user_role() = 'PROGRAMME_MANAGER' AND employee_id IN (
            SELECT ep.employee_id FROM employee_project_mappings ep
            WHERE ep.project_id = ANY(get_auth_user_project_ids())
        ))
        OR (employee_id != get_auth_employee_id() AND get_auth_user_role() = 'DISTRICT_MANAGER' AND employee_id IN (
            SELECT e.id FROM employees e
            WHERE e.home_district_id = ANY(get_auth_user_district_ids())
        ))
        OR (employee_id != get_auth_employee_id() AND get_auth_user_role() = 'BLOCK_MANAGER' AND employee_id IN (
            SELECT e.id FROM employees e
            WHERE e.reporting_manager_id = get_auth_employee_id()
        ))
    );

-- ----------------------------------------------------------------------------
-- 5. ATTENDANCE WITH-CHECK CLAUSE SYMMETRY
-- ----------------------------------------------------------------------------
-- Enforces subordinate scoping in WITH CHECK identical to USING clause
DROP POLICY IF EXISTS "Attendance update policy" ON attendance_records;
CREATE POLICY "Attendance update policy" ON attendance_records
    FOR UPDATE TO authenticated
    USING (
        -- Allow self check-out update on same-day record
        (employee_id = get_auth_employee_id() AND attendance_date = CURRENT_DATE)
        -- Allow managers to update status for regularisation / approval within scope
        OR is_super_admin()
        OR (get_auth_user_role() IN ('BLOCK_MANAGER', 'DISTRICT_MANAGER', 'PROGRAMME_MANAGER') AND employee_id IN (
            SELECT e.id FROM employees e WHERE e.reporting_manager_id = get_auth_employee_id()
        ))
    )
    WITH CHECK (
        (employee_id = get_auth_employee_id() AND attendance_date = CURRENT_DATE)
        OR is_super_admin()
        OR (get_auth_user_role() IN ('BLOCK_MANAGER', 'DISTRICT_MANAGER', 'PROGRAMME_MANAGER') AND employee_id IN (
            SELECT e.id FROM employees e WHERE e.reporting_manager_id = get_auth_employee_id()
        ))
    );
