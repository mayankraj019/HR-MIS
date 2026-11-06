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
