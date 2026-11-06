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
