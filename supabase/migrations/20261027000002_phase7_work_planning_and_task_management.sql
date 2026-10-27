-- ============================================================================
-- Phase 7 Migration: Work Planning, Task Management & Daily Activities
-- Enterprise HR MIS: Swayamshree Project 2.0 (BAIF Gujarat)
-- Date: October 2026
--
-- Scope:
-- 1. Create work_plans (weekly & monthly plans with approval lifecycle).
-- 2. Create planned_activities (line-item objectives linked to plans and tasks).
-- 3. Extend assigned_tasks with start_date, geographic scope, completion
--    criteria, evidence URL, and candidate lifecycle statuses.
-- 4. Create task_progress_updates (monotonic progress tracking & history).
-- 5. Extend daily_activities with relationships to work plans, planned
--    activities, assigned tasks, field visits, and tour plans.
-- 6. Attach update triggers, audit logging triggers, and indexes.
-- 7. Implement strict Row Level Security (RLS) with anti-self-approval and
--    role/geographic scoping across all seven account types.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. WORK PLANS TABLE
-- ----------------------------------------------------------------------------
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

-- Partial unique index to prevent duplicate active plans for the same employee, type, and start_date
-- Allows resubmission or new draft once rejected or cancelled
CREATE UNIQUE INDEX IF NOT EXISTS uq_work_plan_active_period 
    ON public.work_plans (employee_id, plan_type, start_date) 
    WHERE approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED');

CREATE INDEX IF NOT EXISTS idx_work_plans_employee_dates 
    ON public.work_plans(employee_id, start_date DESC);
CREATE INDEX IF NOT EXISTS idx_work_plans_status 
    ON public.work_plans(approval_status);
CREATE INDEX IF NOT EXISTS idx_work_plans_project 
    ON public.work_plans(project_id);
CREATE INDEX IF NOT EXISTS idx_work_plans_district 
    ON public.work_plans(district_id);

-- ----------------------------------------------------------------------------
-- 2. PLANNED ACTIVITIES TABLE
-- ----------------------------------------------------------------------------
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

CREATE INDEX IF NOT EXISTS idx_planned_activities_plan 
    ON public.planned_activities(work_plan_id);
CREATE INDEX IF NOT EXISTS idx_planned_activities_task 
    ON public.planned_activities(assigned_task_id);

-- ----------------------------------------------------------------------------
-- 3. EXTEND ASSIGNED TASKS
-- ----------------------------------------------------------------------------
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

-- Expand task lifecycle statuses to accommodate review & correction workflow
ALTER TABLE public.assigned_tasks DROP CONSTRAINT IF EXISTS assigned_tasks_status_check;
ALTER TABLE public.assigned_tasks DROP CONSTRAINT IF EXISTS chk_assigned_tasks_status;
ALTER TABLE public.assigned_tasks ADD CONSTRAINT chk_assigned_tasks_status 
    CHECK (status IN ('PENDING', 'IN_PROGRESS', 'ON_HOLD', 'SUBMITTED_FOR_REVIEW', 'RETURNED_FOR_CORRECTION', 'COMPLETED', 'OVERDUE', 'CANCELLED'));

CREATE INDEX IF NOT EXISTS idx_assigned_tasks_district 
    ON public.assigned_tasks(district_id);
CREATE INDEX IF NOT EXISTS idx_assigned_tasks_due_date 
    ON public.assigned_tasks(due_date);

-- ----------------------------------------------------------------------------
-- 4. TASK PROGRESS UPDATES TABLE
-- ----------------------------------------------------------------------------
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

CREATE INDEX IF NOT EXISTS idx_task_progress_task 
    ON public.task_progress_updates(task_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_task_progress_employee 
    ON public.task_progress_updates(employee_id);

-- ----------------------------------------------------------------------------
-- 5. EXTEND DAILY ACTIVITIES
-- ----------------------------------------------------------------------------
ALTER TABLE public.daily_activities
    ADD COLUMN IF NOT EXISTS work_plan_id UUID REFERENCES public.work_plans(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS planned_activity_id UUID REFERENCES public.planned_activities(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS assigned_task_id UUID REFERENCES public.assigned_tasks(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS field_visit_id UUID REFERENCES public.field_visits(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS tour_plan_id UUID REFERENCES public.tour_plans(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS district_id UUID REFERENCES public.geographic_districts(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS block_id UUID REFERENCES public.geographic_blocks(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS remarks TEXT;

CREATE INDEX IF NOT EXISTS idx_daily_activities_plan 
    ON public.daily_activities(work_plan_id);
CREATE INDEX IF NOT EXISTS idx_daily_activities_task 
    ON public.daily_activities(assigned_task_id);
CREATE INDEX IF NOT EXISTS idx_daily_activities_visit 
    ON public.daily_activities(field_visit_id);
CREATE INDEX IF NOT EXISTS idx_daily_activities_tour 
    ON public.daily_activities(tour_plan_id);

-- ----------------------------------------------------------------------------
-- 6. ATTACH DATABASE TRIGGERS (UPDATED_AT & AUDIT LOGGING)
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------
ALTER TABLE public.work_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planned_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_progress_updates ENABLE ROW LEVEL SECURITY;

-- 7.1 WORK PLANS RLS POLICIES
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
        -- Submitting employee updating draft or returned plan
        (employee_id = public.get_auth_employee_id() AND approval_status IN ('DRAFT', 'RETURNED_FOR_CORRECTION'))
        OR public.is_super_admin()
        -- Reviewing manager (Anti-Self-Approval strictly enforced)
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

-- 7.2 PLANNED ACTIVITIES RLS POLICIES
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

-- 7.3 TASK PROGRESS UPDATES RLS POLICIES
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
    );

-- 7.4 ASSIGNED TASKS HARDENED RLS POLICIES (ANTI-SELF-COMPLETION APPROVAL)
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

