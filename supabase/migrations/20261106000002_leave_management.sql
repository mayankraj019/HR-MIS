-- ============================================================================
-- Migration: 20261106000002_leave_management.sql
-- Description: Leave Management Engine, Atomic Ledger & Policy Invariants
--
-- Implements:
-- 1. Leave Types Configurable Policies (Annual Quota, Half-Day, Negative Balances)
-- 2. Leave Request Lifecycle (Draft, Submitted, Approved, Rejected, Cancelled, Regularised)
-- 3. Overlap & Conflict Prevention Trigger
-- 4. Atomic Transactional Leave Ledger Processing (Debit on Approval, Credit on Cancel)
-- 5. Permanent Database Immutability on Approved Records and Append-Only Ledger
-- 6. Role & Geographically Scoped Approval Hierarchy with Anti-Self-Approval
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. LEAVE TYPES SCHEMA EXPANSION & SEED DATA
-- ----------------------------------------------------------------------------

ALTER TABLE public.leave_types
    ADD COLUMN IF NOT EXISTS description TEXT,
    ADD COLUMN IF NOT EXISTS max_consecutive_days INT DEFAULT NULL,
    ADD COLUMN IF NOT EXISTS allow_half_day BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS allow_negative_balance BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS requires_approval BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS color_code TEXT DEFAULT '#3B82F6';

-- Seed / Update baseline leave types
INSERT INTO public.leave_types (id, code, name, annual_quota, carry_forward_allowed, allow_half_day, allow_negative_balance, color_code, description)
VALUES
    ('f0000001-0000-0000-0000-000000000001', 'CL', 'Casual Leave', 12, FALSE, TRUE, FALSE, '#10B981', 'Annual casual leave for personal commitments'),
    ('f0000001-0000-0000-0000-000000000002', 'SL', 'Sick Leave', 10, FALSE, TRUE, FALSE, '#F59E0B', 'Medical illness or health recovery leave'),
    ('f0000001-0000-0000-0000-000000000003', 'EL', 'Earned Leave', 18, TRUE, FALSE, FALSE, '#3B82F6', 'Privilege leave accrued for long service'),
    ('f0000001-0000-0000-0000-000000000004', 'COMP_OFF', 'Compensatory Off', 0, FALSE, TRUE, FALSE, '#8B5CF6', 'Compensatory off earned for working on weekends/holidays'),
    ('f0000001-0000-0000-0000-000000000005', 'LWP', 'Leave Without Pay', 0, FALSE, TRUE, TRUE, '#64748B', 'Unpaid leave when other quotas are exhausted')
ON CONFLICT (code) DO UPDATE SET
    annual_quota = EXCLUDED.annual_quota,
    carry_forward_allowed = EXCLUDED.carry_forward_allowed,
    allow_half_day = EXCLUDED.allow_half_day,
    allow_negative_balance = EXCLUDED.allow_negative_balance,
    color_code = EXCLUDED.color_code,
    description = EXCLUDED.description;


-- ----------------------------------------------------------------------------
-- 2. LEAVE REQUESTS SCHEMA EXPANSION & CONSTRAINTS
-- ----------------------------------------------------------------------------

ALTER TABLE public.leave_requests
    ADD COLUMN IF NOT EXISTS is_half_day BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS half_day_session TEXT,
    ADD COLUMN IF NOT EXISTS is_regularisation BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS regularisation_reason TEXT;

-- 2.1 Validate half day session
ALTER TABLE public.leave_requests DROP CONSTRAINT IF EXISTS chk_leave_requests_half_day_session;
ALTER TABLE public.leave_requests ADD CONSTRAINT chk_leave_requests_half_day_session
    CHECK (half_day_session IS NULL OR half_day_session IN ('FIRST_HALF', 'SECOND_HALF'));

-- 2.2 Half-day consistency: must be single date with 0.5 days
ALTER TABLE public.leave_requests DROP CONSTRAINT IF EXISTS chk_leave_requests_half_day_consistency;
ALTER TABLE public.leave_requests ADD CONSTRAINT chk_leave_requests_half_day_consistency
    CHECK (NOT is_half_day OR (start_date = end_date AND total_days = 0.5 AND half_day_session IS NOT NULL));

-- 2.3 Status Check Constraint: Expand to include REGULARISED
ALTER TABLE public.leave_requests DROP CONSTRAINT IF EXISTS leave_requests_approval_status_check;
ALTER TABLE public.leave_requests DROP CONSTRAINT IF EXISTS chk_leave_requests_approval_status;
ALTER TABLE public.leave_requests ADD CONSTRAINT chk_leave_requests_approval_status
    CHECK (approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED', 'REGULARISED'));

-- 2.4 Mandatory rejection remarks (minimum 5 characters)
ALTER TABLE public.leave_requests DROP CONSTRAINT IF EXISTS chk_leave_requests_rejection_reason;
ALTER TABLE public.leave_requests ADD CONSTRAINT chk_leave_requests_rejection_reason
    CHECK (approval_status != 'REJECTED' OR (rejection_reason IS NOT NULL AND length(trim(rejection_reason)) >= 5));

-- 2.5 Allow configurable negative balances for specific leave types (such as LWP)
-- Dynamic balance validation is enforced in fn_process_leave_ledger_transaction()
ALTER TABLE public.leave_ledger DROP CONSTRAINT IF EXISTS chk_leave_ledger_balance_nonnegative;


-- ----------------------------------------------------------------------------
-- 3. DUPLICATE & OVERLAPPING LEAVE REQUEST PREVENTION TRIGGER
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_prevent_conflicting_leave_requests()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_conflicting_id UUID;
    v_conflicting_start DATE;
    v_conflicting_end DATE;
BEGIN
    -- Only active requests (SUBMITTED, APPROVED, REGULARISED) are checked for conflicts
    IF NEW.approval_status IN ('SUBMITTED', 'APPROVED', 'REGULARISED') THEN
        IF NEW.is_half_day THEN
            -- Check if another request covers this date:
            -- Either a full day request, OR a half-day request for the same session (FIRST_HALF / SECOND_HALF)
            SELECT id, start_date, end_date
            INTO v_conflicting_id, v_conflicting_start, v_conflicting_end
            FROM public.leave_requests
            WHERE employee_id = NEW.employee_id
              AND id != COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::UUID)
              AND approval_status IN ('SUBMITTED', 'APPROVED', 'REGULARISED')
              AND NEW.start_date <= end_date
              AND NEW.end_date >= start_date
              AND (
                  is_half_day IS FALSE 
                  OR half_day_session = NEW.half_day_session
              )
            LIMIT 1;
        ELSE
            -- Full day request conflicts with ANY active request overlapping these dates
            SELECT id, start_date, end_date
            INTO v_conflicting_id, v_conflicting_start, v_conflicting_end
            FROM public.leave_requests
            WHERE employee_id = NEW.employee_id
              AND id != COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::UUID)
              AND approval_status IN ('SUBMITTED', 'APPROVED', 'REGULARISED')
              AND NEW.start_date <= end_date
              AND NEW.end_date >= start_date
            LIMIT 1;
        END IF;

        IF v_conflicting_id IS NOT NULL THEN
            RAISE EXCEPTION 'Conflicting leave request: An active leave request already covers % to % (request_id: %).',
                v_conflicting_start, v_conflicting_end, v_conflicting_id
                USING ERRCODE = '23505';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_conflicting_leave_requests ON public.leave_requests;
CREATE TRIGGER trg_prevent_conflicting_leave_requests
    BEFORE INSERT OR UPDATE OF start_date, end_date, approval_status, is_half_day, half_day_session
    ON public.leave_requests
    FOR EACH ROW EXECUTE FUNCTION public.fn_prevent_conflicting_leave_requests();


-- ----------------------------------------------------------------------------
-- 4. ATOMIC LEAVE BALANCE DEDUCTION & REVERSAL TRIGGER
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_process_leave_ledger_transaction()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_auth_emp_id UUID;
    v_auth_role TEXT;
    v_is_super BOOLEAN;
    v_current_balance NUMERIC(6, 2) := 0.00;
    v_allow_negative BOOLEAN := FALSE;
    v_new_balance NUMERIC(6, 2) := 0.00;
    v_existing_debit_id UUID;
BEGIN
    v_auth_emp_id := public.get_auth_employee_id();
    v_auth_role := public.get_auth_user_role();
    v_is_super := public.is_super_admin();

    -- Case 1: Transitioning to APPROVED or REGULARISED
    IF OLD.approval_status != NEW.approval_status AND NEW.approval_status IN ('APPROVED', 'REGULARISED') THEN
        -- Anti-self-approval check
        IF NEW.approved_by_id IS NULL THEN
            NEW.approved_by_id := v_auth_emp_id;
        END IF;

        IF NEW.approved_by_id = NEW.employee_id AND NOT v_is_super THEN
            RAISE EXCEPTION 'Separation of Duties Violation: You cannot approve your own leave request.'
                USING ERRCODE = '42501';
        END IF;

        -- Role check
        IF NOT v_is_super AND v_auth_role NOT IN ('BLOCK_MANAGER', 'DISTRICT_MANAGER', 'PROGRAMME_MANAGER', 'STATE_MANAGER') THEN
            RAISE EXCEPTION 'Authorization Violation: You do not possess approval authority for leave requests.'
                USING ERRCODE = '42501';
        END IF;

        -- Check current balance for employee and leave type
        SELECT COALESCE(SUM(CASE WHEN transaction_type IN ('ALLOCATION', 'CREDIT') THEN days ELSE -days END), 0.00)
        INTO v_current_balance
        FROM public.leave_ledger
        WHERE employee_id = NEW.employee_id AND leave_type_id = NEW.leave_type_id;

        -- Check if negative balance allowed
        SELECT allow_negative_balance INTO v_allow_negative
        FROM public.leave_types
        WHERE id = NEW.leave_type_id;

        IF NOT COALESCE(v_allow_negative, FALSE) AND v_current_balance < NEW.total_days THEN
            RAISE EXCEPTION 'Insufficient leave balance: Available balance is % days, but % days were requested.',
                v_current_balance, NEW.total_days
                USING ERRCODE = '23514';
        END IF;

        v_new_balance := v_current_balance - NEW.total_days;

        -- Insert DEBIT transaction into ledger atomically
        INSERT INTO public.leave_ledger (
            employee_id,
            leave_type_id,
            transaction_type,
            days,
            balance_after,
            reference_id,
            notes,
            created_by
        ) VALUES (
            NEW.employee_id,
            NEW.leave_type_id,
            'DEBIT',
            NEW.total_days,
            v_new_balance,
            NEW.id,
            CASE WHEN NEW.approval_status = 'REGULARISED' THEN 'Leave regularisation approved deduction' ELSE 'Approved leave deduction' END,
            auth.uid()
        );

        NEW.reviewed_at := CURRENT_TIMESTAMP;
    END IF;

    -- Case 2: Cancellation of an already APPROVED or REGULARISED leave request -> Credit Reversal
    IF OLD.approval_status IN ('APPROVED', 'REGULARISED') AND NEW.approval_status = 'CANCELLED' THEN
        -- Verify that a previous DEBIT was recorded for this leave request
        SELECT id INTO v_existing_debit_id
        FROM public.leave_ledger
        WHERE reference_id = NEW.id AND transaction_type = 'DEBIT'
        LIMIT 1;

        IF v_existing_debit_id IS NOT NULL THEN
            -- Calculate current balance
            SELECT COALESCE(SUM(CASE WHEN transaction_type IN ('ALLOCATION', 'CREDIT') THEN days ELSE -days END), 0.00)
            INTO v_current_balance
            FROM public.leave_ledger
            WHERE employee_id = NEW.employee_id AND leave_type_id = NEW.leave_type_id;

            v_new_balance := v_current_balance + NEW.total_days;

            -- Record CREDIT reversal into ledger atomically
            INSERT INTO public.leave_ledger (
                employee_id,
                leave_type_id,
                transaction_type,
                days,
                balance_after,
                reference_id,
                notes,
                created_by
            ) VALUES (
                NEW.employee_id,
                NEW.leave_type_id,
                'CREDIT',
                NEW.total_days,
                v_new_balance,
                NEW.id,
                'Cancellation credit reversal for approved leave request',
                auth.uid()
            );
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_process_leave_ledger_transaction ON public.leave_requests;
CREATE TRIGGER trg_process_leave_ledger_transaction
    BEFORE UPDATE OF approval_status
    ON public.leave_requests
    FOR EACH ROW EXECUTE FUNCTION public.fn_process_leave_ledger_transaction();


-- ----------------------------------------------------------------------------
-- 5. IMMUTABILITY & AUDIT PROTECTION ON LEAVE RECORDS
-- ----------------------------------------------------------------------------

-- 5.1 Approved Leave Requests Immutability Guard
CREATE OR REPLACE FUNCTION public.fn_protect_approved_leave_records()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF OLD.approval_status IN ('APPROVED', 'REGULARISED') THEN
        -- Allow state transition to CANCELLED
        IF NEW.approval_status = 'CANCELLED' THEN
            RETURN NEW;
        END IF;

        -- Otherwise core attributes are strictly immutable
        IF NEW.start_date != OLD.start_date
           OR NEW.end_date != OLD.end_date
           OR NEW.total_days != OLD.total_days
           OR NEW.leave_type_id != OLD.leave_type_id
           OR NEW.employee_id != OLD.employee_id THEN
            RAISE EXCEPTION 'Security Invariant Violation: Approved leave records cannot be altered or modified (record_id: %).', OLD.id
                USING ERRCODE = '23514';
        END IF;
    END IF;

    -- Prevent resurrection of CANCELLED or REJECTED records back to active states
    IF OLD.approval_status IN ('CANCELLED', 'REJECTED') AND NEW.approval_status NOT IN ('CANCELLED', 'REJECTED') THEN
        RAISE EXCEPTION 'Security Invariant Violation: Terminated or rejected leave requests cannot be resurrected (record_id: %).', OLD.id
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_approved_leave_records ON public.leave_requests;
CREATE TRIGGER trg_protect_approved_leave_records
    BEFORE UPDATE ON public.leave_requests
    FOR EACH ROW EXECUTE FUNCTION public.fn_protect_approved_leave_records();


-- 5.2 Immutable, Append-Only Leave Ledger Guard
CREATE OR REPLACE FUNCTION public.fn_protect_leave_ledger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RAISE EXCEPTION 'Security Invariant Violation: Leave ledger entries are immutable financial audit records and cannot be updated or deleted.'
        USING ERRCODE = '23514';
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_leave_ledger ON public.leave_ledger;
CREATE TRIGGER trg_protect_leave_ledger
    BEFORE UPDATE OR DELETE ON public.leave_ledger
    FOR EACH ROW EXECUTE FUNCTION public.fn_protect_leave_ledger();


-- ----------------------------------------------------------------------------
-- 6. REFINED ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------

-- 6.1 Leave Requests Select Policy
DROP POLICY IF EXISTS "Leave requests select policy" ON public.leave_requests;
CREATE POLICY "Leave requests select policy" ON public.leave_requests
    FOR SELECT TO authenticated
    USING (
        employee_id = public.get_auth_employee_id()
        OR public.is_super_admin()
        OR public.is_mis_manager()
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

-- 6.2 Leave Requests Update Policy
DROP POLICY IF EXISTS "Leave requests update policy" ON public.leave_requests;
CREATE POLICY "Leave requests update policy" ON public.leave_requests
    FOR UPDATE TO authenticated
    USING (
        -- Requester can update DRAFT, or cancel pending / approved leave
        (
            employee_id = public.get_auth_employee_id()
            AND approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REGULARISED')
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
                   OR e.reporting_manager_id = public.get_auth_employee_id()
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
            AND approval_status IN ('DRAFT', 'SUBMITTED', 'CANCELLED')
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
                   OR e.reporting_manager_id = public.get_auth_employee_id()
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

-- 6.3 Leave Ledger Select Policy
DROP POLICY IF EXISTS "Leave ledger select policy" ON public.leave_ledger;
CREATE POLICY "Leave ledger select policy" ON public.leave_ledger
    FOR SELECT TO authenticated
    USING (
        employee_id = public.get_auth_employee_id()
        OR public.is_super_admin()
        OR public.is_mis_manager()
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
-- 7. LEAVE CALCULATION & ALLOCATION HELPER FUNCTIONS
-- ----------------------------------------------------------------------------

-- Helper function to fetch live employee balance summary
CREATE OR REPLACE FUNCTION public.fn_get_employee_leave_balances(p_employee_id UUID)
RETURNS TABLE (
    leave_type_id UUID,
    leave_code TEXT,
    leave_name TEXT,
    annual_quota INT,
    allocated_days NUMERIC,
    debited_days NUMERIC,
    credited_days NUMERIC,
    available_balance NUMERIC,
    color_code TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT 
        lt.id AS leave_type_id,
        lt.code AS leave_code,
        lt.name AS leave_name,
        lt.annual_quota,
        COALESCE(SUM(CASE WHEN ll.transaction_type = 'ALLOCATION' THEN ll.days ELSE 0 END), 0.0) AS allocated_days,
        COALESCE(SUM(CASE WHEN ll.transaction_type = 'DEBIT' THEN ll.days ELSE 0 END), 0.0) AS debited_days,
        COALESCE(SUM(CASE WHEN ll.transaction_type = 'CREDIT' THEN ll.days ELSE 0 END), 0.0) AS credited_days,
        COALESCE(SUM(CASE WHEN ll.transaction_type IN ('ALLOCATION', 'CREDIT') THEN ll.days ELSE -ll.days END), 0.0) AS available_balance,
        lt.color_code
    FROM public.leave_types lt
    LEFT JOIN public.leave_ledger ll ON ll.leave_type_id = lt.id AND ll.employee_id = p_employee_id
    WHERE lt.is_active = TRUE
    GROUP BY lt.id, lt.code, lt.name, lt.annual_quota, lt.color_code
    ORDER BY lt.code ASC;
$$;
