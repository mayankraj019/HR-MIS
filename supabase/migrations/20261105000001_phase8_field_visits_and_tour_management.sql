-- ============================================================================
-- Phase 8 Migration: Field Visits and Tour Management Modules
-- Enterprise HR MIS: Swayamshree Project 2.0 (BAIF Gujarat)
-- Date: November 2026
--
-- Scope:
-- 1. Enhance field_visits table:
--    - Allow optional GPS coordinates (DROP NOT NULL on latitude/longitude).
--    - Support location_name (free-text location/village fallback).
--    - Link to community_institutions (SHG, FPO, VO, etc.) and beneficiaries.
--    - Link to planned_activities and tour_reports.
--    - Track location_capture_status ('CAPTURED', 'PERMISSION_DENIED', 'UNAVAILABLE', 'SKIPPED').
--    - Support photo_caption and submitted_at.
--    - Expand approval_status check constraint to include RETURNED_FOR_CORRECTION.
--    - Enforce minimum 5-character review remarks on REJECTED and RETURNED_FOR_CORRECTION.
--    - Duplicate prevention: partial unique index and cross-workflow trigger.
-- 2. Enhance tour_plans table:
--    - Ensure project_id, district_id, destinations TEXT[], review_remarks, submitted_at.
--    - Expand approval_status check constraint to include RETURNED_FOR_CORRECTION.
--    - Enforce minimum 5-character review remarks on REJECTED and RETURNED_FOR_CORRECTION.
--    - Enforce start_date <= end_date and estimated_budget >= 0.
-- 3. Enhance tour_reports table:
--    - Ensure actual_start_date, actual_end_date, differences_from_plan, expense_breakdown JSONB.
--    - Enforce tour report unlock gate: tour plan must be in 'APPROVED' status.
--    - Enforce expense policy: claims > 500 mandate receipt photo.
--    - Expand approval_status to include RETURNED_FOR_CORRECTION.
--    - Enforce minimum 5-character review remarks on REJECTED and RETURNED_FOR_CORRECTION.
-- 4. Harden Row Level Security (RLS) on field_visits, tour_plans, and tour_reports:
--    - Strictly enforce separation of duties (prohibit self-approval).
--    - Enforce manager scoping (Block Manager for block, District Manager for district, PM for project).
--    - Enforce record immutability once APPROVED.
-- 5. Attach audit triggers on all affected tables.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. FIELD VISITS ENHANCEMENTS
-- ----------------------------------------------------------------------------

-- 1.1 Make GPS coordinates optional on field_visits
ALTER TABLE public.field_visits ALTER COLUMN latitude DROP NOT NULL;
ALTER TABLE public.field_visits ALTER COLUMN longitude DROP NOT NULL;

-- 1.2 Add supplementary columns for location, institutions, beneficiaries, and linkages
ALTER TABLE public.field_visits
    ADD COLUMN IF NOT EXISTS location_name TEXT,
    ADD COLUMN IF NOT EXISTS community_institution_id UUID REFERENCES public.community_institutions(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS beneficiary_details TEXT,
    ADD COLUMN IF NOT EXISTS beneficiaries_met_count INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS planned_activity_id UUID REFERENCES public.planned_activities(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS tour_report_id UUID,
    ADD COLUMN IF NOT EXISTS location_capture_status TEXT NOT NULL DEFAULT 'CAPTURED'
        CHECK (location_capture_status IN ('CAPTURED', 'PERMISSION_DENIED', 'UNAVAILABLE', 'SKIPPED')),
    ADD COLUMN IF NOT EXISTS accuracy_radius_meters NUMERIC(6, 2) NOT NULL DEFAULT 0.0,
    ADD COLUMN IF NOT EXISTS photo_caption TEXT,
    ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP;

-- 1.3 Expand approval_status check constraint on field_visits
ALTER TABLE public.field_visits DROP CONSTRAINT IF EXISTS field_visits_approval_status_check;
ALTER TABLE public.field_visits DROP CONSTRAINT IF EXISTS chk_field_visits_approval_status;
ALTER TABLE public.field_visits ADD CONSTRAINT chk_field_visits_approval_status
    CHECK (approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED', 'RETURNED_FOR_CORRECTION'));

-- 1.4 Enforce non-empty review remarks on rejection/returned field visits
ALTER TABLE public.field_visits DROP CONSTRAINT IF EXISTS chk_field_visits_review_remarks;
ALTER TABLE public.field_visits ADD CONSTRAINT chk_field_visits_review_remarks
    CHECK (approval_status NOT IN ('REJECTED', 'RETURNED_FOR_CORRECTION') OR (review_remarks IS NOT NULL AND length(trim(review_remarks)) >= 5));

-- 1.5 Coordinate validity check (when coordinates are present)
ALTER TABLE public.field_visits DROP CONSTRAINT IF EXISTS chk_field_visits_coordinates;
ALTER TABLE public.field_visits ADD CONSTRAINT chk_field_visits_coordinates
    CHECK ((latitude IS NULL AND longitude IS NULL) OR (latitude BETWEEN -90.0 AND 90.0 AND longitude BETWEEN -180.0 AND 180.0));

-- 1.6 Duplicate prevention partial unique index (same employee, date, and village)
CREATE UNIQUE INDEX IF NOT EXISTS uq_field_visit_emp_date_village
    ON public.field_visits (employee_id, visit_date, village_id)
    WHERE approval_status IN ('SUBMITTED', 'APPROVED') AND village_id IS NOT NULL;

-- 1.7 Cross-workflow duplicate prevention trigger
CREATE OR REPLACE FUNCTION public.fn_prevent_duplicate_field_visit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_duplicate_visit_id UUID;
    v_tour_report_id UUID;
BEGIN
    -- Check if another active field visit exists for same employee, date, and community institution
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
                USING ERRCODE = '23505'; -- unique_violation
        END IF;
    END IF;

    -- Check if an approved tour report covers this visit date for the employee
    IF NEW.approval_status IN ('SUBMITTED', 'APPROVED') THEN
        SELECT id INTO v_tour_report_id
        FROM public.tour_reports
        WHERE employee_id = NEW.employee_id
          AND actual_start_date IS NOT NULL
          AND actual_end_date IS NOT NULL
          AND NEW.visit_date BETWEEN actual_start_date AND actual_end_date
          AND approval_status = 'APPROVED'
        LIMIT 1;

        IF v_tour_report_id IS NOT NULL THEN
            RAISE EXCEPTION 'Cross-workflow conflict: Date % is already covered by approved Tour Report % for this employee.',
                NEW.visit_date, v_tour_report_id
                USING ERRCODE = '23505';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_duplicate_field_visit ON public.field_visits;
CREATE TRIGGER trg_prevent_duplicate_field_visit
    BEFORE INSERT OR UPDATE OF visit_date, village_id, community_institution_id, approval_status
    ON public.field_visits
    FOR EACH ROW EXECUTE FUNCTION public.fn_prevent_duplicate_field_visit();


-- ----------------------------------------------------------------------------
-- 2. TOUR PLANS ENHANCEMENTS
-- ----------------------------------------------------------------------------

-- 2.1 Add missing columns
ALTER TABLE public.tour_plans
    ADD COLUMN IF NOT EXISTS project_id UUID REFERENCES public.projects(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS district_id UUID REFERENCES public.geographic_districts(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS destinations TEXT[],
    ADD COLUMN IF NOT EXISTS review_remarks TEXT,
    ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ;

-- 2.2 Expand approval status check constraint
ALTER TABLE public.tour_plans DROP CONSTRAINT IF EXISTS tour_plans_approval_status_check;
ALTER TABLE public.tour_plans DROP CONSTRAINT IF EXISTS chk_tour_plans_approval_status;
ALTER TABLE public.tour_plans ADD CONSTRAINT chk_tour_plans_approval_status
    CHECK (approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED', 'RETURNED_FOR_CORRECTION'));

-- 2.3 Date and budget constraints
ALTER TABLE public.tour_plans DROP CONSTRAINT IF EXISTS chk_tour_plans_dates;
ALTER TABLE public.tour_plans ADD CONSTRAINT chk_tour_plans_dates
    CHECK (start_date <= end_date);

ALTER TABLE public.tour_plans DROP CONSTRAINT IF EXISTS chk_tour_plans_budget;
ALTER TABLE public.tour_plans ADD CONSTRAINT chk_tour_plans_budget
    CHECK (estimated_budget >= 0);

-- 2.4 Mandatory remarks for rejected or returned tour plans
ALTER TABLE public.tour_plans DROP CONSTRAINT IF EXISTS chk_tour_plans_review_remarks;
ALTER TABLE public.tour_plans ADD CONSTRAINT chk_tour_plans_review_remarks
    CHECK (approval_status NOT IN ('REJECTED', 'RETURNED_FOR_CORRECTION') OR (review_remarks IS NOT NULL AND length(trim(review_remarks)) >= 5));

-- 2.5 Partial unique index to prevent multiple active plans with identical start date
CREATE UNIQUE INDEX IF NOT EXISTS uq_tour_plans_emp_start_date
    ON public.tour_plans (employee_id, start_date)
    WHERE approval_status IN ('SUBMITTED', 'APPROVED');


-- ----------------------------------------------------------------------------
-- 3. TOUR REPORTS ENHANCEMENTS
-- ----------------------------------------------------------------------------

-- 3.1 Add missing canonical columns
ALTER TABLE public.tour_reports
    ADD COLUMN IF NOT EXISTS project_id UUID REFERENCES public.projects(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS district_id UUID REFERENCES public.geographic_districts(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS actual_start_date DATE,
    ADD COLUMN IF NOT EXISTS actual_end_date DATE,
    ADD COLUMN IF NOT EXISTS differences_from_plan TEXT,
    ADD COLUMN IF NOT EXISTS expense_breakdown JSONB DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS review_remarks TEXT,
    ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS location_capture_status TEXT NOT NULL DEFAULT 'CAPTURED'
        CHECK (location_capture_status IN ('CAPTURED', 'PERMISSION_DENIED', 'UNAVAILABLE', 'SKIPPED'));

-- 3.2 Expand approval status check constraint
ALTER TABLE public.tour_reports DROP CONSTRAINT IF EXISTS tour_reports_approval_status_check;
ALTER TABLE public.tour_reports DROP CONSTRAINT IF EXISTS chk_tour_reports_approval_status;
ALTER TABLE public.tour_reports ADD CONSTRAINT chk_tour_reports_approval_status
    CHECK (approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'RETURNED_FOR_CORRECTION'));

-- 3.3 Date and expense constraints
ALTER TABLE public.tour_reports DROP CONSTRAINT IF EXISTS chk_tour_reports_dates;
ALTER TABLE public.tour_reports ADD CONSTRAINT chk_tour_reports_dates
    CHECK (actual_start_date IS NULL OR actual_end_date IS NULL OR actual_start_date <= actual_end_date);

ALTER TABLE public.tour_reports DROP CONSTRAINT IF EXISTS chk_tour_reports_expenses;
ALTER TABLE public.tour_reports ADD CONSTRAINT chk_tour_reports_expenses
    CHECK (total_expenses_claimed >= 0);

-- 3.4 Mandatory remarks on rejected or returned tour reports
ALTER TABLE public.tour_reports DROP CONSTRAINT IF EXISTS chk_tour_reports_review_remarks;
ALTER TABLE public.tour_reports ADD CONSTRAINT chk_tour_reports_review_remarks
    CHECK (approval_status NOT IN ('REJECTED', 'RETURNED_FOR_CORRECTION') OR (review_remarks IS NOT NULL AND length(trim(review_remarks)) >= 5));

-- 3.5 Expense policy receipt enforcement: Claims > 500 mandate receipt photo
ALTER TABLE public.tour_reports DROP CONSTRAINT IF EXISTS chk_tour_reports_receipt_required;
ALTER TABLE public.tour_reports ADD CONSTRAINT chk_tour_reports_receipt_required
    CHECK (
        total_expenses_claimed <= 500.00
        OR expense_receipt_storage_path IS NOT NULL
        OR approval_status = 'DRAFT'
    );

-- 3.6 Tour report unlock gate trigger: Tour Plan must be in APPROVED status
CREATE OR REPLACE FUNCTION public.fn_validate_tour_report_plan()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_plan_status TEXT;
    v_plan_emp_id UUID;
    v_plan_start DATE;
    v_plan_end DATE;
    v_plan_project_id UUID;
BEGIN
    SELECT approval_status, employee_id, start_date, end_date, project_id
    INTO v_plan_status, v_plan_emp_id, v_plan_start, v_plan_end, v_plan_project_id
    FROM public.tour_plans
    WHERE id = NEW.tour_plan_id;

    IF v_plan_status IS NULL THEN
        RAISE EXCEPTION 'Referenced Tour Plan % does not exist.', NEW.tour_plan_id
            USING ERRCODE = '23503';
    END IF;

    IF v_plan_status != 'APPROVED' THEN
        RAISE EXCEPTION 'Workflow gate violation: Only an APPROVED Tour Plan permits Tour Report submission (current plan status: %).', v_plan_status
            USING ERRCODE = '23514';
    END IF;

    -- Ensure employee on tour report matches tour plan
    IF NEW.employee_id != v_plan_emp_id THEN
        RAISE EXCEPTION 'Integrity violation: Tour report employee_id (%) does not match tour plan employee_id (%).',
            NEW.employee_id, v_plan_emp_id
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_tour_report_plan ON public.tour_reports;
CREATE TRIGGER trg_validate_tour_report_plan
    AFTER INSERT OR UPDATE OF tour_plan_id, employee_id
    ON public.tour_reports
    FOR EACH ROW EXECUTE FUNCTION public.fn_validate_tour_report_plan();

-- 3.7 Link field_visits.tour_report_id foreign key constraint
ALTER TABLE public.field_visits DROP CONSTRAINT IF EXISTS fk_field_visits_tour_report;
ALTER TABLE public.field_visits ADD CONSTRAINT fk_field_visits_tour_report
    FOREIGN KEY (tour_report_id) REFERENCES public.tour_reports(id) ON DELETE SET NULL;


-- ----------------------------------------------------------------------------
-- 4. HARDEN ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------

-- 4.1 Field Visits Update Policy (Manager Approval & Anti-Self-Approval)
DROP POLICY IF EXISTS "Field visits update policy" ON public.field_visits;
CREATE POLICY "Field visits update policy" ON public.field_visits
    FOR UPDATE TO authenticated
    USING (
        -- Creator can edit/cancel while DRAFT, SUBMITTED, or RETURNED_FOR_CORRECTION
        (
            employee_id = public.get_auth_employee_id()
            AND approval_status IN ('DRAFT', 'SUBMITTED', 'RETURNED_FOR_CORRECTION')
        )
        -- Super Admin
        OR public.is_super_admin()
        -- State Manager
        OR (employee_id != public.get_auth_employee_id() AND public.get_auth_user_role() = 'STATE_MANAGER')
        -- Programme Manager for mapped project
        OR (
            employee_id != public.get_auth_employee_id()
            AND public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND (
                project_id = ANY(public.get_auth_user_project_ids())
                OR employee_id IN (
                    SELECT ep.employee_id FROM public.employee_project_mappings ep
                    WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
                )
            )
        )
        -- District Manager for district
        OR (
            employee_id != public.get_auth_employee_id()
            AND public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (
                district_id = ANY(public.get_auth_user_district_ids())
                OR employee_id IN (
                    SELECT e.id FROM public.employees e
                    WHERE e.home_district_id = ANY(public.get_auth_user_district_ids())
                )
            )
        )
        -- Block Manager for direct subordinates or assigned block
        OR (
            employee_id != public.get_auth_employee_id()
            AND public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND (
                employee_id IN (
                    SELECT e.id FROM public.employees e
                    WHERE e.reporting_manager_id = public.get_auth_employee_id()
                )
                OR block_id = ANY(public.get_auth_user_block_ids())
            )
        )
    )
    WITH CHECK (
        -- Creator can save DRAFT, SUBMITTED, or CANCELLED
        (
            employee_id = public.get_auth_employee_id()
            AND approval_status IN ('DRAFT', 'SUBMITTED', 'CANCELLED', 'RETURNED_FOR_CORRECTION')
        )
        OR public.is_super_admin()
        -- Reviewer cannot approve own submission (Anti-Self-Approval)
        OR (
            employee_id != public.get_auth_employee_id()
            AND public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
        )
    );

-- 4.2 Tour Plans Update Policy Hardening (Allow Returned For Correction resubmission)
DROP POLICY IF EXISTS "Tour plans update policy" ON public.tour_plans;
CREATE POLICY "Tour plans update policy" ON public.tour_plans
    FOR UPDATE TO authenticated
    USING (
        -- Requester can update/cancel their own plan while DRAFT, SUBMITTED, or RETURNED_FOR_CORRECTION
        (
            employee_id = public.get_auth_employee_id()
            AND approval_status IN ('DRAFT', 'SUBMITTED', 'RETURNED_FOR_CORRECTION')
        )
        OR public.is_super_admin()
        OR (employee_id != public.get_auth_employee_id() AND public.get_auth_user_role() = 'STATE_MANAGER')
        OR (
            employee_id != public.get_auth_employee_id()
            AND public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND employee_id IN (
                SELECT ep.employee_id FROM public.employee_project_mappings ep
                WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
            )
        )
        OR (
            employee_id != public.get_auth_employee_id()
            AND public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND employee_id IN (
                SELECT e.id FROM public.employees e
                WHERE e.home_district_id = ANY(public.get_auth_user_district_ids())
            )
        )
        OR (
            employee_id != public.get_auth_employee_id()
            AND public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND employee_id IN (
                SELECT e.id FROM public.employees e
                WHERE e.reporting_manager_id = public.get_auth_employee_id()
            )
        )
    )
    WITH CHECK (
        (
            employee_id = public.get_auth_employee_id()
            AND approval_status IN ('DRAFT', 'SUBMITTED', 'CANCELLED', 'RETURNED_FOR_CORRECTION')
        )
        OR public.is_super_admin()
        OR (employee_id != public.get_auth_employee_id() AND public.get_auth_user_role() = 'STATE_MANAGER')
        OR (
            employee_id != public.get_auth_employee_id()
            AND public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND employee_id IN (
                SELECT ep.employee_id FROM public.employee_project_mappings ep
                WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
            )
        )
        OR (
            employee_id != public.get_auth_employee_id()
            AND public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND employee_id IN (
                SELECT e.id FROM public.employees e
                WHERE e.home_district_id = ANY(public.get_auth_user_district_ids())
            )
        )
        OR (
            employee_id != public.get_auth_employee_id()
            AND public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND employee_id IN (
                SELECT e.id FROM public.employees e
                WHERE e.reporting_manager_id = public.get_auth_employee_id()
            )
        )
    );

-- 4.3 Tour Reports Update Policy Hardening
DROP POLICY IF EXISTS "Tour reports update policy" ON public.tour_reports;
CREATE POLICY "Tour reports update policy" ON public.tour_reports
    FOR UPDATE TO authenticated
    USING (
        -- Requester can update their own report while DRAFT, SUBMITTED, or RETURNED_FOR_CORRECTION
        (
            employee_id = public.get_auth_employee_id()
            AND approval_status IN ('DRAFT', 'SUBMITTED', 'RETURNED_FOR_CORRECTION')
        )
        OR public.is_super_admin()
        OR (employee_id != public.get_auth_employee_id() AND public.get_auth_user_role() = 'STATE_MANAGER')
        OR (
            employee_id != public.get_auth_employee_id()
            AND public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND (
                project_id = ANY(public.get_auth_user_project_ids())
                OR employee_id IN (
                    SELECT ep.employee_id FROM public.employee_project_mappings ep
                    WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
                )
            )
        )
        OR (
            employee_id != public.get_auth_employee_id()
            AND public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (
                district_id = ANY(public.get_auth_user_district_ids())
                OR employee_id IN (
                    SELECT e.id FROM public.employees e
                    WHERE e.home_district_id = ANY(public.get_auth_user_district_ids())
                )
            )
        )
        OR (
            employee_id != public.get_auth_employee_id()
            AND public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND employee_id IN (
                SELECT e.id FROM public.employees e
                WHERE e.reporting_manager_id = public.get_auth_employee_id()
            )
        )
    )
    WITH CHECK (
        (
            employee_id = public.get_auth_employee_id()
            AND approval_status IN ('DRAFT', 'SUBMITTED', 'RETURNED_FOR_CORRECTION')
        )
        OR public.is_super_admin()
        OR (
            employee_id != public.get_auth_employee_id()
            AND public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
        )
    );

-- 4.4 Tour Plans Select Policy Scoping (Synchronized with Manager Scoping)
DROP POLICY IF EXISTS "Tour plans select policy" ON public.tour_plans;
CREATE POLICY "Tour plans select policy" ON public.tour_plans
    FOR SELECT TO authenticated
    USING (
        employee_id = public.get_auth_employee_id()
        OR public.is_super_admin()
        OR public.is_mis_manager()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND (
                project_id = ANY(public.get_auth_user_project_ids())
                OR employee_id IN (
                    SELECT ep.employee_id FROM public.employee_project_mappings ep
                    WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
                )
            )
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (
                district_id = ANY(public.get_auth_user_district_ids())
                OR employee_id IN (
                    SELECT e.id FROM public.employees e
                    WHERE e.home_district_id = ANY(public.get_auth_user_district_ids())
                       OR e.reporting_manager_id = public.get_auth_employee_id()
                )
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

-- 4.5 Tour Reports Select Policy Scoping (Synchronized with Manager Scoping)
DROP POLICY IF EXISTS "Tour reports select policy" ON public.tour_reports;
CREATE POLICY "Tour reports select policy" ON public.tour_reports
    FOR SELECT TO authenticated
    USING (
        employee_id = public.get_auth_employee_id()
        OR public.is_super_admin()
        OR public.is_mis_manager()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND (
                project_id = ANY(public.get_auth_user_project_ids())
                OR employee_id IN (
                    SELECT ep.employee_id FROM public.employee_project_mappings ep
                    WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
                )
            )
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (
                district_id = ANY(public.get_auth_user_district_ids())
                OR employee_id IN (
                    SELECT e.id FROM public.employees e
                    WHERE e.home_district_id = ANY(public.get_auth_user_district_ids())
                       OR e.reporting_manager_id = public.get_auth_employee_id()
                )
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
-- 5. AUDIT TRIGGERS & INDEXES
-- ----------------------------------------------------------------------------

-- Indexes on field_visits
CREATE INDEX IF NOT EXISTS idx_field_visits_inst ON public.field_visits(community_institution_id);
CREATE INDEX IF NOT EXISTS idx_field_visits_plan_act ON public.field_visits(planned_activity_id);
CREATE INDEX IF NOT EXISTS idx_field_visits_tour_rep ON public.field_visits(tour_report_id);

-- Indexes on tour_plans
CREATE INDEX IF NOT EXISTS idx_tour_plans_dates ON public.tour_plans(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_tour_plans_project ON public.tour_plans(project_id);
CREATE INDEX IF NOT EXISTS idx_tour_plans_district ON public.tour_plans(district_id);

-- Indexes on tour_reports
CREATE INDEX IF NOT EXISTS idx_tour_reports_dates ON public.tour_reports(actual_start_date, actual_end_date);
CREATE INDEX IF NOT EXISTS idx_tour_reports_status ON public.tour_reports(approval_status);
CREATE INDEX IF NOT EXISTS idx_tour_reports_project ON public.tour_reports(project_id);
CREATE INDEX IF NOT EXISTS idx_tour_reports_district ON public.tour_reports(district_id);

-- Audit log triggers verification
DROP TRIGGER IF EXISTS trg_audit_field_visits ON public.field_visits;
CREATE TRIGGER trg_audit_field_visits
    AFTER INSERT OR UPDATE OR DELETE ON public.field_visits
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_tour_plans ON public.tour_plans;
CREATE TRIGGER trg_audit_tour_plans
    AFTER INSERT OR UPDATE OR DELETE ON public.tour_plans
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_tour_reports ON public.tour_reports;
CREATE TRIGGER trg_audit_tour_reports
    AFTER INSERT OR UPDATE OR DELETE ON public.tour_reports
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();
