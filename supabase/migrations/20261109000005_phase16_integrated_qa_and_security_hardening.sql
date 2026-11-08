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

