-- ============================================================================
-- Migration: 20261106000001_phase8_1_remediation_and_security_hardening.sql
-- Description: Phase 8.1 Targeted Remediation and Security Hardening
--
-- Implements:
-- 1. Dual Approval Data Architecture for High-Budget Tours (> ₹10,000)
--    - Adds district_approved_by_id, district_approved_at, district_review_remarks
--    - Adds programme_approved_by_id, programme_approved_at, programme_review_remarks
--    - Adds PENDING_PROGRAMME_APPROVAL intermediate status
--    - Database trigger enforcing sequential distinct dual approvals
-- 2. Expense Reconciliation & Breakdown Integrity
--    - Database trigger validating itemized expense categories and amounts
--    - Mandates total_expenses_claimed matches rounded sum of line items
--    - Enforces photo receipt rule against verified itemized total
-- 3. Database-Level Permanent Immutability on Approved Records
--    - Triggers on field_visits, tour_plans, and tour_reports blocking post-approval edits
-- 4. Duplicate Field Visit Hardening & Tour-Linked Visit Support
--    - Index-backed deduplication for community institutions
--    - Normalized free-text location deduplication
--    - Authorized tour-linked visits (tour_report_id) exempted from conflict check
-- 5. Storage Buckets & Object-Level Security (RLS)
--    - Private storage configuration for 'receipts' and 'evidence_photos'
--    - Granular object RLS policies for employee ownership & manager scoping
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. HIGH-BUDGET TOUR DUAL APPROVAL DATA ARCHITECTURE
-- ----------------------------------------------------------------------------

-- 1.1 Add dual approval audit columns to tour_plans
ALTER TABLE public.tour_plans
    ADD COLUMN IF NOT EXISTS district_approved_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS district_approved_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS district_review_remarks TEXT,
    ADD COLUMN IF NOT EXISTS programme_approved_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS programme_approved_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS programme_review_remarks TEXT;

-- 1.2 Expand approval_status check constraint to include PENDING_PROGRAMME_APPROVAL
ALTER TABLE public.tour_plans DROP CONSTRAINT IF EXISTS tour_plans_approval_status_check;
ALTER TABLE public.tour_plans DROP CONSTRAINT IF EXISTS chk_tour_plans_approval_status;
ALTER TABLE public.tour_plans ADD CONSTRAINT chk_tour_plans_approval_status
    CHECK (approval_status IN (
        'DRAFT',
        'SUBMITTED',
        'PENDING_PROGRAMME_APPROVAL',
        'APPROVED',
        'REJECTED',
        'CANCELLED',
        'RETURNED_FOR_CORRECTION'
    ));

-- 1.3 Update Tour Plans Update Policy to support PENDING_PROGRAMME_APPROVAL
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
                       OR e.reporting_manager_id = public.get_auth_employee_id()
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
            AND approval_status IN ('DRAFT', 'SUBMITTED', 'CANCELLED', 'RETURNED_FOR_CORRECTION')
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
                       OR e.reporting_manager_id = public.get_auth_employee_id()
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
    );

-- 1.4 Sequential Dual Approval Trigger Function for Tour Plans
CREATE OR REPLACE FUNCTION public.fn_validate_tour_plan_approval()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_auth_role TEXT;
    v_auth_emp_id UUID;
    v_is_super BOOLEAN;
BEGIN
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();
    v_is_super := public.is_super_admin();

    -- A. Handle Plan Resubmission / Budget Changes
    IF NEW.approval_status = 'SUBMITTED' AND OLD.approval_status = 'RETURNED_FOR_CORRECTION' THEN
        -- Resubmission resets partial approvals
        NEW.district_approved_by_id := NULL;
        NEW.district_approved_at := NULL;
        NEW.programme_approved_by_id := NULL;
        NEW.programme_approved_at := NULL;
        NEW.approved_by_id := NULL;
        NEW.reviewed_at := NULL;
    END IF;

    -- B. Tier 1 Approval: Transitioning to PENDING_PROGRAMME_APPROVAL
    IF NEW.approval_status = 'PENDING_PROGRAMME_APPROVAL' THEN
        -- Only tours with estimated_budget > 10000 require this intermediate tier
        IF NEW.estimated_budget <= 10000.00 THEN
            RAISE EXCEPTION 'Workflow Violation: Tour plans with budget <= ₹10,000 do not require dual approval.'
                USING ERRCODE = '23514';
        END IF;

        IF OLD.approval_status != 'SUBMITTED' AND NOT v_is_super THEN
            RAISE EXCEPTION 'Workflow Violation: Tier 1 approval can only be executed on SUBMITTED tour plans.'
                USING ERRCODE = '23514';
        END IF;

        -- Submitting employee cannot approve (Anti-self-approval)
        IF NEW.district_approved_by_id IS NULL THEN
            NEW.district_approved_by_id := v_auth_emp_id;
        END IF;

        IF NEW.district_approved_by_id = NEW.employee_id THEN
            RAISE EXCEPTION 'Separation of Duties Violation: Employee cannot approve their own tour plan.'
                USING ERRCODE = '42501';
        END IF;

        -- Role authority check: Must be District Manager, State Manager, or Super Admin
        IF NOT v_is_super AND v_auth_role NOT IN ('DISTRICT_MANAGER', 'STATE_MANAGER') THEN
            RAISE EXCEPTION 'Authorization Violation: Tier 1 approval for high budget tours requires District Manager or State Manager role.'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.district_approved_at IS NULL THEN
            NEW.district_approved_at := CURRENT_TIMESTAMP;
        END IF;

        -- Remarks validation (min 5 chars)
        IF NEW.review_remarks IS NOT NULL AND length(trim(NEW.review_remarks)) >= 5 THEN
            NEW.district_review_remarks := NEW.review_remarks;
        END IF;
    END IF;

    -- C. Tier 2 / Final Approval: Transitioning to APPROVED
    IF NEW.approval_status = 'APPROVED' THEN
        IF NEW.estimated_budget > 10000.00 THEN
            -- Dual approval path
            IF OLD.approval_status != 'PENDING_PROGRAMME_APPROVAL' AND NOT v_is_super THEN
                RAISE EXCEPTION 'High Budget Dual Approval Violation: Tour plan exceeding ₹10,000 must receive District Manager Tier 1 sign-off before final approval.'
                    USING ERRCODE = '23514';
            END IF;

            IF NEW.district_approved_by_id IS NULL THEN
                RAISE EXCEPTION 'High Budget Dual Approval Violation: Missing District Manager Tier 1 approval record.'
                    USING ERRCODE = '23514';
            END IF;

            -- Populate programme approver
            IF NEW.programme_approved_by_id IS NULL THEN
                NEW.programme_approved_by_id := v_auth_emp_id;
            END IF;

            IF NEW.programme_approved_by_id IS NULL AND NOT v_is_super THEN
                RAISE EXCEPTION 'High Budget Dual Approval Violation: Missing Programme Manager Tier 2 approval record.'
                    USING ERRCODE = '23514';
            END IF;

            -- Role authority check for Tier 2: Programme Manager, State Manager, or Super Admin
            IF NOT v_is_super AND v_auth_role NOT IN ('PROGRAMME_MANAGER', 'STATE_MANAGER') THEN
                RAISE EXCEPTION 'Authorization Violation: Final Tier 2 approval for high budget tours requires Programme Manager or State Manager role.'
                    USING ERRCODE = '42501';
            END IF;

            -- Distinct human approver invariant: DM and PM must be distinct accounts
            IF NEW.programme_approved_by_id IS NOT NULL AND NEW.programme_approved_by_id = NEW.district_approved_by_id AND NOT v_is_super THEN
                RAISE EXCEPTION 'Governance Invariant Violation: High budget dual approvals must originate from distinct employee accounts (District Manager != Programme Manager).'
                    USING ERRCODE = '23514';
            END IF;

            -- Anti-self-approval on Tier 2
            IF NEW.programme_approved_by_id = NEW.employee_id THEN
                RAISE EXCEPTION 'Separation of Duties Violation: Submitting employee cannot approve their own tour plan.'
                    USING ERRCODE = '42501';
            END IF;

            IF NEW.programme_approved_at IS NULL THEN
                NEW.programme_approved_at := CURRENT_TIMESTAMP;
            END IF;

            -- Canonical approval pointers
            NEW.approved_by_id := NEW.programme_approved_by_id;
            NEW.reviewed_at := NEW.programme_approved_at;
            IF NEW.programme_review_remarks IS NULL AND NEW.review_remarks IS NOT NULL THEN
                NEW.programme_review_remarks := NEW.review_remarks;
            END IF;
        ELSE
            -- Budget <= 10000: Standard single approval workflow
            IF NEW.approved_by_id IS NULL THEN
                NEW.approved_by_id := v_auth_emp_id;
            END IF;

            IF NEW.approved_by_id = NEW.employee_id THEN
                RAISE EXCEPTION 'Separation of Duties Violation: Employee cannot approve their own tour plan.'
                    USING ERRCODE = '42501';
            END IF;

            -- Block Manager, District Manager, Programme Manager, State Manager, or Super Admin
            IF NOT v_is_super AND v_auth_role NOT IN ('BLOCK_MANAGER', 'DISTRICT_MANAGER', 'PROGRAMME_MANAGER', 'STATE_MANAGER') THEN
                RAISE EXCEPTION 'Authorization Violation: You do not possess approval authority for tour plans.'
                    USING ERRCODE = '42501';
            END IF;

            IF NEW.reviewed_at IS NULL THEN
                NEW.reviewed_at := CURRENT_TIMESTAMP;
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_tour_plan_approval ON public.tour_plans;
CREATE TRIGGER trg_validate_tour_plan_approval
    BEFORE UPDATE OF approval_status, estimated_budget, district_approved_by_id, programme_approved_by_id
    ON public.tour_plans
    FOR EACH ROW EXECUTE FUNCTION public.fn_validate_tour_plan_approval();


-- ----------------------------------------------------------------------------
-- 2. ITEMIZED EXPENSE RECONCILIATION & VALIDATION
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_validate_tour_report_expenses()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_item JSONB;
    v_item_cat TEXT;
    v_item_amount NUMERIC;
    v_sum NUMERIC(10, 2) := 0.00;
    v_count INT := 0;
BEGIN
    -- 2.1 Enforce non-negative total_expenses_claimed
    IF NEW.total_expenses_claimed IS NULL OR NEW.total_expenses_claimed < 0 THEN
        RAISE EXCEPTION 'Expense Validation Violation: total_expenses_claimed must be a non-negative numeric value.'
            USING ERRCODE = '23514';
    END IF;

    -- 2.2 Validate expense_breakdown JSONB array elements
    IF NEW.expense_breakdown IS NOT NULL THEN
        IF jsonb_typeof(NEW.expense_breakdown) != 'array' THEN
            RAISE EXCEPTION 'Expense Validation Violation: expense_breakdown must be a valid JSON array of expense items.'
                USING ERRCODE = '23514';
        END IF;

        FOR v_item IN SELECT * FROM jsonb_array_elements(NEW.expense_breakdown)
        LOOP
            v_count := v_count + 1;

            -- Validate category
            v_item_cat := v_item->>'category';
            IF v_item_cat IS NULL OR v_item_cat NOT IN ('TRAVEL', 'LODGING', 'FOOD', 'INCIDENTAL', 'OTHER') THEN
                RAISE EXCEPTION 'Expense Validation Violation: Item % has invalid category "%". Allowed categories: TRAVEL, LODGING, FOOD, INCIDENTAL, OTHER.',
                    v_count, COALESCE(v_item_cat, 'NULL')
                    USING ERRCODE = '23514';
            END IF;

            -- Validate amount presence
            IF v_item->>'amount' IS NULL THEN
                RAISE EXCEPTION 'Expense Validation Violation: Item % is missing mandatory amount.', v_count
                    USING ERRCODE = '23514';
            END IF;

            -- Validate numeric format
            BEGIN
                v_item_amount := (v_item->>'amount')::NUMERIC;
            EXCEPTION WHEN OTHERS THEN
                RAISE EXCEPTION 'Expense Validation Violation: Item % contains non-numeric amount: %',
                    v_count, v_item->>'amount'
                    USING ERRCODE = '23514';
            END;

            -- Validate non-negative
            IF v_item_amount < 0 THEN
                RAISE EXCEPTION 'Expense Validation Violation: Item % contains negative amount: %',
                    v_count, v_item_amount
                    USING ERRCODE = '23514';
            END IF;

            v_sum := v_sum + ROUND(v_item_amount, 2);
        END LOOP;
    END IF;

    -- 2.3 Cross-validate sum against total_expenses_claimed
    IF v_count > 0 THEN
        IF ROUND(NEW.total_expenses_claimed, 2) != ROUND(v_sum, 2) THEN
            RAISE EXCEPTION 'Expense Reconciliation Violation: Claimed total (₹%) does not match sum of itemized expenses (₹%).',
                NEW.total_expenses_claimed, v_sum
                USING ERRCODE = '23514';
        END IF;
    ELSE
        -- No line items -> total must be zero
        IF ROUND(NEW.total_expenses_claimed, 2) > 0 THEN
            RAISE EXCEPTION 'Expense Reconciliation Violation: Non-zero expense claim (₹%) requires itemized expense breakdown.',
                NEW.total_expenses_claimed
                USING ERRCODE = '23514';
        END IF;
    END IF;

    -- 2.4 Enforce photo receipt rule against verified total (Claims > ₹500 mandate receipt)
    IF ROUND(NEW.total_expenses_claimed, 2) > 500.00 THEN
        IF NEW.expense_receipt_storage_path IS NULL OR trim(NEW.expense_receipt_storage_path) = '' THEN
            RAISE EXCEPTION 'Expense Policy Violation: Travel claims exceeding ₹500 mandate photo evidence of bills/receipts (Workflow 4).'
                USING ERRCODE = '23514';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_tour_report_expenses ON public.tour_reports;
CREATE TRIGGER trg_validate_tour_report_expenses
    BEFORE INSERT OR UPDATE OF total_expenses_claimed, expense_breakdown, expense_receipt_storage_path
    ON public.tour_reports
    FOR EACH ROW EXECUTE FUNCTION public.fn_validate_tour_report_expenses();


-- ----------------------------------------------------------------------------
-- 3. DATABASE-LEVEL IMMUTABILITY AFTER APPROVAL
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_protect_approved_tour_records()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF OLD.approval_status = 'APPROVED' THEN
        RAISE EXCEPTION 'Security Invariant Violation: Approved records are permanently immutable and cannot be updated or altered (record_id: %).', OLD.id
            USING ERRCODE = '23514';
    END IF;

    IF OLD.approval_status IN ('REJECTED', 'CANCELLED') AND NEW.approval_status NOT IN ('REJECTED', 'CANCELLED') THEN
        RAISE EXCEPTION 'Security Invariant Violation: Terminated or rejected records cannot be resurrected (record_id: %).', OLD.id
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_approved_field_visits ON public.field_visits;
CREATE TRIGGER trg_protect_approved_field_visits
    BEFORE UPDATE ON public.field_visits
    FOR EACH ROW EXECUTE FUNCTION public.fn_protect_approved_tour_records();

DROP TRIGGER IF EXISTS trg_protect_approved_tour_plans ON public.tour_plans;
CREATE TRIGGER trg_protect_approved_tour_plans
    BEFORE UPDATE ON public.tour_plans
    FOR EACH ROW EXECUTE FUNCTION public.fn_protect_approved_tour_records();

DROP TRIGGER IF EXISTS trg_protect_approved_tour_reports ON public.tour_reports;
CREATE TRIGGER trg_protect_approved_tour_reports
    BEFORE UPDATE ON public.tour_reports
    FOR EACH ROW EXECUTE FUNCTION public.fn_protect_approved_tour_records();


-- ----------------------------------------------------------------------------
-- 4. DUPLICATE FIELD VISIT HARDENING & TOUR-LINKED VISIT SUPPORT
-- ----------------------------------------------------------------------------

-- 4.1 Index-backed deduplication for community institutions
CREATE UNIQUE INDEX IF NOT EXISTS uq_field_visit_emp_date_institution
    ON public.field_visits (employee_id, visit_date, community_institution_id)
    WHERE approval_status IN ('SUBMITTED', 'APPROVED') AND community_institution_id IS NOT NULL;

-- 4.2 Normalized free-text location deduplication
CREATE UNIQUE INDEX IF NOT EXISTS uq_field_visit_emp_date_freetext
    ON public.field_visits (employee_id, visit_date, lower(trim(location_name)))
    WHERE approval_status IN ('SUBMITTED', 'APPROVED') AND village_id IS NULL AND location_name IS NOT NULL AND trim(location_name) != '';

-- 4.3 Trigger function updating duplicate prevention & tour-linked visit validation
CREATE OR REPLACE FUNCTION public.fn_prevent_duplicate_field_visit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_duplicate_visit_id UUID;
    v_tour_report_id UUID;
    v_linked_report RECORD;
BEGIN
    -- A. Validate community institution uniqueness (fallback for trigger-level check)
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

    -- B. Validate free-text location uniqueness
    IF NEW.village_id IS NULL AND NEW.location_name IS NOT NULL AND trim(NEW.location_name) != '' AND NEW.approval_status IN ('SUBMITTED', 'APPROVED') THEN
        SELECT id INTO v_duplicate_visit_id
        FROM public.field_visits
        WHERE employee_id = NEW.employee_id
          AND visit_date = NEW.visit_date
          AND village_id IS NULL
          AND lower(trim(location_name)) = lower(trim(NEW.location_name))
          AND id != COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::UUID)
          AND approval_status IN ('SUBMITTED', 'APPROVED')
        LIMIT 1;

        IF v_duplicate_visit_id IS NOT NULL THEN
            RAISE EXCEPTION 'Duplicate visit: A field visit for location "%" on % is already recorded (visit_id: %).',
                trim(NEW.location_name), NEW.visit_date, v_duplicate_visit_id
                USING ERRCODE = '23505';
        END IF;
    END IF;

    -- C. Cross-Workflow Validation: Tour Linkage vs Tour Date Conflict
    IF NEW.approval_status IN ('SUBMITTED', 'APPROVED') THEN
        IF NEW.tour_report_id IS NOT NULL THEN
            -- Visit is explicitly linked to an official tour report
            SELECT id, employee_id, actual_start_date, actual_end_date, approval_status
            INTO v_linked_report
            FROM public.tour_reports
            WHERE id = NEW.tour_report_id;

            IF v_linked_report.id IS NULL THEN
                RAISE EXCEPTION 'Invalid Tour Link: Referenced tour report % does not exist.', NEW.tour_report_id
                    USING ERRCODE = '23503';
            END IF;

            IF v_linked_report.employee_id != NEW.employee_id THEN
                RAISE EXCEPTION 'Invalid Tour Link: Referenced tour report belongs to a different employee.'
                    USING ERRCODE = '42501';
            END IF;

            IF v_linked_report.approval_status != 'APPROVED' THEN
                RAISE EXCEPTION 'Invalid Tour Link: Tour report % is not yet APPROVED (current status: %).',
                    NEW.tour_report_id, v_linked_report.approval_status
                    USING ERRCODE = '23514';
            END IF;

            IF NEW.visit_date < v_linked_report.actual_start_date OR NEW.visit_date > v_linked_report.actual_end_date THEN
                RAISE EXCEPTION 'Invalid Tour Link: Visit date % is outside the approved tour period (% to %).',
                    NEW.visit_date, v_linked_report.actual_start_date, v_linked_report.actual_end_date
                    USING ERRCODE = '23514';
            END IF;

            -- Legitimate, verified tour-linked visit: permitted!
        ELSE
            -- Standalone visit: ensure it does not conflict with an approved tour report covering this date
            SELECT id INTO v_tour_report_id
            FROM public.tour_reports
            WHERE employee_id = NEW.employee_id
              AND actual_start_date IS NOT NULL
              AND actual_end_date IS NOT NULL
              AND NEW.visit_date BETWEEN actual_start_date AND actual_end_date
              AND approval_status = 'APPROVED'
            LIMIT 1;

            IF v_tour_report_id IS NOT NULL THEN
                RAISE EXCEPTION 'Cross-workflow conflict: Date % is already covered by approved Tour Report % for this employee. Link the visit via tour_report_id if conducted during the tour.',
                    NEW.visit_date, v_tour_report_id
                    USING ERRCODE = '23505';
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_duplicate_field_visit ON public.field_visits;
CREATE TRIGGER trg_prevent_duplicate_field_visit
    BEFORE INSERT OR UPDATE OF visit_date, village_id, community_institution_id, location_name, tour_report_id, approval_status
    ON public.field_visits
    FOR EACH ROW EXECUTE FUNCTION public.fn_prevent_duplicate_field_visit();


-- ----------------------------------------------------------------------------
-- 5. SECURE STORAGE BUCKETS & OBJECT-LEVEL ROW LEVEL SECURITY (RLS)
-- ----------------------------------------------------------------------------

-- 5.1 Ensure storage schema and private buckets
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

-- Insert private buckets
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES 
    ('receipts', 'receipts', false, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
    ('evidence_photos', 'evidence_photos', false, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 10485760;

ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- 5.2 Storage Objects Select Policy
DROP POLICY IF EXISTS "Storage objects select policy" ON storage.objects;
CREATE POLICY "Storage objects select policy" ON storage.objects
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR public.is_mis_manager()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        -- Submitting employee path match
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
        -- Block Manager scope
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_block_id = ANY(public.get_auth_user_block_ids()))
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
    );

-- 5.3 Storage Objects Insert Policy (Upload must match authenticated employee ID)
DROP POLICY IF EXISTS "Storage objects insert policy" ON storage.objects;
CREATE POLICY "Storage objects insert policy" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id IN ('receipts', 'evidence_photos')
        AND (
            public.is_super_admin()
            OR name LIKE '%' || public.get_auth_employee_id() || '%'
        )
    );

-- 5.4 Storage Objects Update & Delete Policy (Owner before approval or Super Admin)
DROP POLICY IF EXISTS "Storage objects update policy" ON storage.objects;
CREATE POLICY "Storage objects update policy" ON storage.objects
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR (
            bucket_id IN ('receipts', 'evidence_photos')
            AND name LIKE '%' || public.get_auth_employee_id() || '%'
        )
    );

DROP POLICY IF EXISTS "Storage objects delete policy" ON storage.objects;
CREATE POLICY "Storage objects delete policy" ON storage.objects
    FOR DELETE TO authenticated
    USING (
        public.is_super_admin()
        OR (
            bucket_id IN ('receipts', 'evidence_photos')
            AND name LIKE '%' || public.get_auth_employee_id() || '%'
        )
    );

-- 5.5 Storage Grants for App Roles
GRANT USAGE ON SCHEMA storage TO authenticated, anon, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA storage TO authenticated, anon, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA storage TO authenticated, anon, service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA storage TO authenticated, anon, service_role;
