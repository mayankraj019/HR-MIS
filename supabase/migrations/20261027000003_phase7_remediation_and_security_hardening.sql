-- ============================================================================
-- Phase 7 Remediation Migration: Security Hardening & Schema Reconciliation
-- Enterprise HR MIS: Swayamshree Project 2.0 (BAIF Gujarat)
-- Date: October 2026
--
-- Remediation Scope:
-- 1. SEC-07-01: Prevent task assignment to inactive employees at RLS and trigger level.
-- 2. SEC-07-02: Enforce strict block-level work-plan isolation for Block Managers.
-- 3. DAT-07-01: Enforce permanent database-level immutability on APPROVED work plans.
-- 4. DAT-07-02: Defensive schema reconciliation for daily_activities canonical columns.
-- 5. VAL-07-01: Enforce minimum 5 non-whitespace characters on review remarks for
--               RETURNED_FOR_CORRECTION and REJECTED work plans.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. SEC-07-01: PREVENT TASK ASSIGNMENT TO INACTIVE EMPLOYEES
-- ----------------------------------------------------------------------------

-- 1.1 Database Trigger: Reject task assignments to inactive employees unconditionally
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
            USING ERRCODE = '23503'; -- foreign_key_violation
    END IF;

    IF v_is_active = FALSE THEN
        RAISE EXCEPTION 'Security Invariant Violation: Tasks cannot be assigned to inactive or deactivated employees (employee_id: %).', NEW.employee_id
            USING ERRCODE = '23514'; -- check_violation
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_assigned_task ON public.assigned_tasks;
CREATE TRIGGER trg_validate_assigned_task
    BEFORE INSERT OR UPDATE OF employee_id ON public.assigned_tasks
    FOR EACH ROW EXECUTE FUNCTION public.fn_validate_assigned_task();

-- 1.2 Harden RLS Policy: "Tasks insert managers"
DROP POLICY IF EXISTS "Tasks insert managers" ON public.assigned_tasks;
CREATE POLICY "Tasks insert managers" ON public.assigned_tasks
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR (
            -- Assigner must be authenticated as self and hold a managerial role
            assigned_by_id = public.get_auth_employee_id()
            AND public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            -- Target employee must be ACTIVE
            AND EXISTS (
                SELECT 1 FROM public.employees target_e
                WHERE target_e.id = employee_id
                  AND target_e.is_active = TRUE
            )
            -- Assignee must be in direct reporting hierarchy or within manager's authorized scope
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

-- ----------------------------------------------------------------------------
-- 2. SEC-07-02: ENFORCE BLOCK-LEVEL WORK-PLAN ISOLATION
-- ----------------------------------------------------------------------------

-- 2.1 Refined Work Plans SELECT Policy: Disaggregate DISTRICT_MANAGER and BLOCK_MANAGER
DROP POLICY IF EXISTS "Work plans select policy" ON public.work_plans;
CREATE POLICY "Work plans select policy" ON public.work_plans
    FOR SELECT TO authenticated
    USING (
        -- Owner
        employee_id = public.get_auth_employee_id()
        -- Admin & MIS Oversight
        OR public.is_super_admin()
        OR public.is_mis_manager()
        -- State Manager: State-wide visibility
        OR (public.get_auth_user_role() = 'STATE_MANAGER')
        -- Programme Manager: Project-scoped visibility
        OR (public.get_auth_user_role() = 'PROGRAMME_MANAGER' AND employee_id IN (
            SELECT ep.employee_id FROM public.employee_project_mappings ep
            WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
              AND ep.is_active = TRUE
        ))
        -- District Manager: District-scoped visibility
        OR (public.get_auth_user_role() = 'DISTRICT_MANAGER' AND (
            employee_id IN (SELECT id FROM public.employees WHERE reporting_manager_id = public.get_auth_employee_id())
            OR employee_id IN (SELECT id FROM public.employees WHERE home_district_id = ANY(public.get_auth_user_district_ids()))
            OR district_id = ANY(public.get_auth_user_district_ids())
        ))
        -- Block Manager: Strictly Block-scoped visibility (Direct reports, assigned blocks, or plan block)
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

-- 2.2 Refined Work Plans UPDATE Policy: Enforce Block isolation and Anti-Self-Approval
DROP POLICY IF EXISTS "Work plans update policy" ON public.work_plans;
CREATE POLICY "Work plans update policy" ON public.work_plans
    FOR UPDATE TO authenticated
    USING (
        -- Submitting employee updating draft or returned plan
        (employee_id = public.get_auth_employee_id() AND approval_status IN ('DRAFT', 'RETURNED_FOR_CORRECTION'))
        OR public.is_super_admin()
        -- Reviewing manager (Anti-Self-Approval strictly enforced: employee_id != current user)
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

-- ----------------------------------------------------------------------------
-- 3. DAT-07-01: ENFORCE APPROVED WORK-PLAN IMMUTABILITY
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_protect_approved_work_plan()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- 1. If already APPROVED, reject all modifications
    IF OLD.approval_status = 'APPROVED' THEN
        RAISE EXCEPTION 'Security Invariant Violation: Approved work plans are permanently immutable and cannot be updated (plan_id: %).', OLD.id
            USING ERRCODE = '23514'; -- check_violation
    END IF;

    -- 2. Prevent reviving terminated plans
    IF OLD.approval_status IN ('REJECTED', 'CANCELLED') AND NEW.approval_status NOT IN ('REJECTED', 'CANCELLED') THEN
        RAISE EXCEPTION 'Security Invariant Violation: Terminated work plans cannot be resurrected (plan_id: %).', OLD.id
            USING ERRCODE = '23514';
    END IF;

    -- 3. Database-level Anti-Self-Approval on ratification
    IF NEW.approval_status = 'APPROVED' AND NEW.reviewed_by_id = NEW.employee_id THEN
        RAISE EXCEPTION 'Security Invariant Violation: Employees cannot approve their own work plans (employee_id: %).', NEW.employee_id
            USING ERRCODE = '42501'; -- insufficient_privilege
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_approved_work_plans ON public.work_plans;
CREATE TRIGGER trg_protect_approved_work_plans
    BEFORE UPDATE ON public.work_plans
    FOR EACH ROW EXECUTE FUNCTION public.fn_protect_approved_work_plan();

-- ----------------------------------------------------------------------------
-- 4. VAL-07-01: ENFORCE REVIEW-REMARKS REQUIREMENT AT DATABASE LEVEL
-- ----------------------------------------------------------------------------

ALTER TABLE public.work_plans DROP CONSTRAINT IF EXISTS chk_work_plans_review_remarks;
ALTER TABLE public.work_plans ADD CONSTRAINT chk_work_plans_review_remarks
    CHECK (
        approval_status NOT IN ('RETURNED_FOR_CORRECTION', 'REJECTED')
        OR (review_remarks IS NOT NULL AND length(trim(review_remarks)) >= 5)
    );

-- ----------------------------------------------------------------------------
-- 5. DAT-07-02: DEFENSIVE SCHEMA RECONCILIATION FOR DAILY ACTIVITIES
-- ----------------------------------------------------------------------------

DO $$
BEGIN
    -- If legacy column 'activity_category' exists and 'activity_type' does not, rename it
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'daily_activities' AND column_name = 'activity_category'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'daily_activities' AND column_name = 'activity_type'
    ) THEN
        ALTER TABLE public.daily_activities RENAME COLUMN activity_category TO activity_type;
    END IF;

    -- If legacy column 'description' exists and 'location_description' does not, rename it
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'daily_activities' AND column_name = 'description'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'daily_activities' AND column_name = 'location_description'
    ) THEN
        ALTER TABLE public.daily_activities RENAME COLUMN description TO location_description;
    END IF;

    -- If legacy column 'output_achieved' exists and 'quantifiable_output' does not, rename it
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'daily_activities' AND column_name = 'output_achieved'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'daily_activities' AND column_name = 'quantifiable_output'
    ) THEN
        ALTER TABLE public.daily_activities RENAME COLUMN output_achieved TO quantifiable_output;
    END IF;
END $$;
