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
