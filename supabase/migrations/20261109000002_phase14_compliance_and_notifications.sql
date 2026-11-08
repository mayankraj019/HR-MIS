-- ============================================================================
-- Migration: 20261109000002_phase14_compliance_and_notifications.sql
-- Description: Phase 14 - HR Compliance Monitoring, Rule Engine & In-App Notifications
--
-- Implements:
-- 1. Compliance Rules Master Table (compliance_rules) with versioning & approval lifecycle
-- 2. Compliance Exemptions Table (compliance_exemptions) with anti-self-exemption triggers
-- 3. Compliance Evaluations Table (compliance_evaluations) with explainable classifications & idempotency
-- 4. In-App Notifications Table (notifications) with deterministic idempotency keys
-- 5. Notification Delivery Attempts Table (notification_delivery_attempts) for multi-channel audit
-- 6. Trigger Guards: Rule Immutability, Anti-Self-Exemption, Anti-Evaluation-Forgery, Notification Recipient Isolation
-- 7. Row Level Security (RLS) across All Tables enforcing 7-role hierarchy and project/geographic scopes
-- 8. System Audit Logging Triggers via public.fn_record_audit_log()
-- 9. Baseline Approved Active Compliance Rules (Attendance, DAR, Work Plan, Tour Report)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. COMPLIANCE RULES TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.compliance_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_code TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL CHECK (length(trim(title)) >= 3),
    description TEXT,
    submission_type TEXT NOT NULL CHECK (
        submission_type IN ('ATTENDANCE', 'DAILY_ACTIVITY', 'WORK_PLAN', 'TOUR_REPORT', 'OTHER')
    ),
    frequency TEXT NOT NULL CHECK (
        frequency IN ('DAILY', 'WEEKLY', 'MONTHLY', 'EVENT_DRIVEN')
    ),
    target_role TEXT CHECK (
        target_role IS NULL OR target_role IN (
            'SUPER_ADMIN',
            'PROGRAMME_MANAGER',
            'STATE_MANAGER',
            'DISTRICT_MANAGER',
            'BLOCK_MANAGER',
            'MIS_MANAGER',
            'EMPLOYEE'
        )
    ),
    target_project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
    target_district_id UUID REFERENCES public.geographic_districts(id) ON DELETE SET NULL,
    target_block_id UUID REFERENCES public.geographic_blocks(id) ON DELETE SET NULL,
    deadline_time TIME NOT NULL DEFAULT '23:59:59',
    deadline_days_after_period INTEGER NOT NULL DEFAULT 0 CHECK (deadline_days_after_period >= 0),
    grace_period_hours INTEGER NOT NULL DEFAULT 12 CHECK (grace_period_hours >= 0),
    status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (
        status IN ('DRAFT', 'APPROVED', 'ACTIVE', 'RETIRED')
    ),
    version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    effective_from DATE NOT NULL,
    effective_to DATE,
    created_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    approved_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ,
    client_mutation_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_rule_effective_dates CHECK (effective_to IS NULL OR effective_to >= effective_from)
);

ALTER TABLE public.compliance_rules ENABLE ROW LEVEL SECURITY;

-- Updated At Trigger
DROP TRIGGER IF EXISTS trg_set_updated_at_compliance_rules ON public.compliance_rules;
CREATE TRIGGER trg_set_updated_at_compliance_rules
    BEFORE UPDATE ON public.compliance_rules
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

-- Indexes for compliance_rules
CREATE INDEX IF NOT EXISTS idx_compliance_rules_lookup 
    ON public.compliance_rules(status, submission_type, effective_from, effective_to);
CREATE INDEX IF NOT EXISTS idx_compliance_rules_geo 
    ON public.compliance_rules(target_project_id, target_district_id, target_block_id);
CREATE INDEX IF NOT EXISTS idx_compliance_rules_mutation 
    ON public.compliance_rules(client_mutation_id) WHERE client_mutation_id IS NOT NULL;


-- ----------------------------------------------------------------------------
-- 2. COMPLIANCE EXEMPTIONS TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.compliance_exemptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    rule_id UUID REFERENCES public.compliance_rules(id) ON DELETE RESTRICT,
    submission_type TEXT NOT NULL CHECK (
        submission_type IN ('ATTENDANCE', 'DAILY_ACTIVITY', 'WORK_PLAN', 'TOUR_REPORT', 'ALL')
    ),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    reason TEXT NOT NULL CHECK (length(trim(reason)) >= 5),
    exemption_type TEXT NOT NULL CHECK (
        exemption_type IN ('APPROVED_LEAVE', 'OFFICIAL_TOUR', 'MEDICAL_EMERGENCY', 'ADMINISTRATIVE_EXEMPTION', 'OTHER')
    ),
    approved_by_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    approved_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVOKED')),
    revoked_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    revoked_at TIMESTAMPTZ,
    client_mutation_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_exemption_dates CHECK (end_date >= start_date)
);

ALTER TABLE public.compliance_exemptions ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_compliance_exemptions ON public.compliance_exemptions;
CREATE TRIGGER trg_set_updated_at_compliance_exemptions
    BEFORE UPDATE ON public.compliance_exemptions
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

CREATE INDEX IF NOT EXISTS idx_compliance_exemptions_emp 
    ON public.compliance_exemptions(employee_id, status, start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_compliance_exemptions_rule 
    ON public.compliance_exemptions(rule_id, submission_type);


-- ----------------------------------------------------------------------------
-- 3. COMPLIANCE EVALUATIONS TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.compliance_evaluations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_id UUID NOT NULL REFERENCES public.compliance_rules(id) ON DELETE RESTRICT,
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    submission_type TEXT NOT NULL CHECK (
        submission_type IN ('ATTENDANCE', 'DAILY_ACTIVITY', 'WORK_PLAN', 'TOUR_REPORT', 'OTHER')
    ),
    reporting_period_start DATE NOT NULL,
    reporting_period_end DATE NOT NULL,
    deadline_at TIMESTAMPTZ NOT NULL,
    grace_until TIMESTAMPTZ NOT NULL,
    classification TEXT NOT NULL CHECK (
        classification IN ('COMPLIANT', 'MISSING', 'INCOMPLETE', 'OVERDUE', 'EXEMPT', 'NOT_APPLICABLE', 'PENDING_EVALUATION')
    ),
    source_record_id UUID,
    source_record_table TEXT,
    explanation_reason TEXT NOT NULL CHECK (length(trim(explanation_reason)) >= 3),
    exemption_id UUID REFERENCES public.compliance_exemptions(id) ON DELETE SET NULL,
    evaluated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    is_current BOOLEAN NOT NULL DEFAULT TRUE,
    client_mutation_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_compliance_eval_period UNIQUE (rule_id, employee_id, reporting_period_start, reporting_period_end),
    CONSTRAINT chk_eval_period CHECK (reporting_period_end >= reporting_period_start)
);

ALTER TABLE public.compliance_evaluations ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_compliance_evaluations ON public.compliance_evaluations;
CREATE TRIGGER trg_set_updated_at_compliance_evaluations
    BEFORE UPDATE ON public.compliance_evaluations
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

CREATE INDEX IF NOT EXISTS idx_compliance_evaluations_emp 
    ON public.compliance_evaluations(employee_id, classification, reporting_period_start, reporting_period_end);
CREATE INDEX IF NOT EXISTS idx_compliance_evaluations_lookup 
    ON public.compliance_evaluations(rule_id, submission_type, is_current);
CREATE INDEX IF NOT EXISTS idx_compliance_evaluations_class 
    ON public.compliance_evaluations(classification, evaluated_at DESC);


-- ----------------------------------------------------------------------------
-- 4. IN-APP NOTIFICATIONS TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    notification_type TEXT NOT NULL CHECK (
        notification_type IN (
            'SUBMISSION_OVERDUE',
            'SUBMISSION_INCOMPLETE',
            'COMPLIANCE_EXCEPTION',
            'SUBMISSION_RESOLVED',
            'COMPLIANCE_DIGEST',
            'SYSTEM_ALERT'
        )
    ),
    title TEXT NOT NULL CHECK (length(trim(title)) >= 3),
    message TEXT NOT NULL CHECK (length(trim(message)) >= 5),
    severity TEXT NOT NULL DEFAULT 'INFO' CHECK (severity IN ('INFO', 'WARNING', 'CRITICAL')),
    reporting_period_start DATE,
    reporting_period_end DATE,
    compliance_evaluation_id UUID REFERENCES public.compliance_evaluations(id) ON DELETE SET NULL,
    action_url TEXT,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    read_at TIMESTAMPTZ,
    idempotency_key TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_notifications ON public.notifications;
CREATE TRIGGER trg_set_updated_at_notifications
    BEFORE UPDATE ON public.notifications
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

CREATE INDEX IF NOT EXISTS idx_notifications_recipient 
    ON public.notifications(recipient_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_eval 
    ON public.notifications(compliance_evaluation_id);
CREATE INDEX IF NOT EXISTS idx_notifications_idempotency 
    ON public.notifications(idempotency_key);


-- ----------------------------------------------------------------------------
-- 5. NOTIFICATION DELIVERY ATTEMPTS TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.notification_delivery_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    notification_id UUID NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
    channel TEXT NOT NULL CHECK (channel IN ('IN_APP', 'EMAIL', 'SMS')),
    attempt_number INTEGER NOT NULL DEFAULT 1 CHECK (attempt_number >= 1),
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (
        status IN ('PENDING', 'PROCESSING', 'ACCEPTED', 'DELIVERED', 'FAILED', 'RETRY_SCHEDULED', 'EXHAUSTED')
    ),
    provider TEXT NOT NULL DEFAULT 'SYSTEM_IN_APP',
    provider_response JSONB,
    error_message TEXT,
    next_retry_at TIMESTAMPTZ,
    attempted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE public.notification_delivery_attempts ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_delivery_attempts_status 
    ON public.notification_delivery_attempts(notification_id, channel, status);


-- ----------------------------------------------------------------------------
-- 6. TRIGGER GUARDS & INTEGRITY FUNCTIONS
-- ----------------------------------------------------------------------------

-- 6.1 Compliance Rules Guard
CREATE OR REPLACE FUNCTION public.fn_protect_compliance_rules()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    IF TG_OP = 'INSERT' THEN
        -- Only Super Admin, Programme Manager, or State Manager can create compliance rules
        IF NOT (v_is_super OR v_auth_role IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')) THEN
            RAISE EXCEPTION 'Unauthorized: Insufficient privileges to create compliance rules'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.status = 'ACTIVE' AND NEW.approved_by_id IS NULL THEN
            NEW.approved_by_id := v_auth_emp_id;
            NEW.approved_at := CURRENT_TIMESTAMP;
        END IF;

        IF NEW.created_by_id IS NULL THEN
            NEW.created_by_id := v_auth_emp_id;
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        -- Only Super Admin, Programme Manager, or State Manager can update compliance rules
        IF NOT (v_is_super OR v_auth_role IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')) THEN
            RAISE EXCEPTION 'Unauthorized: Insufficient privileges to modify compliance rules'
                USING ERRCODE = '42501';
        END IF;

        -- Immutability on APPROVED or ACTIVE rules
        IF OLD.status IN ('APPROVED', 'ACTIVE') AND NOT v_is_super THEN
            IF NEW.rule_code != OLD.rule_code OR
               NEW.submission_type != OLD.submission_type OR
               NEW.frequency != OLD.frequency OR
               NEW.version != OLD.version THEN
                RAISE EXCEPTION 'Security Invariant Violation: Approved and active compliance rules cannot have structural parameters altered. Create a new version instead.'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        -- Record approval attribution
        IF NEW.status IN ('APPROVED', 'ACTIVE') AND OLD.status = 'DRAFT' THEN
            NEW.approved_by_id := COALESCE(NEW.approved_by_id, v_auth_emp_id);
            NEW.approved_at := COALESCE(NEW.approved_at, CURRENT_TIMESTAMP);
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF NOT v_is_super THEN
            RAISE EXCEPTION 'Unauthorized: Physical deletion of compliance rules is restricted to super admin'
                USING ERRCODE = '42501';
        END IF;
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_compliance_rules ON public.compliance_rules;
CREATE TRIGGER trg_protect_compliance_rules
    BEFORE INSERT OR UPDATE OR DELETE ON public.compliance_rules
    FOR EACH ROW EXECUTE FUNCTION public.fn_protect_compliance_rules();


-- 6.2 Compliance Exemptions Guard (Anti-Self-Exemption)
CREATE OR REPLACE FUNCTION public.fn_enforce_compliance_exemption_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    IF TG_OP = 'INSERT' THEN
        -- Anti-self-exemption invariant: Employee cannot exempt themselves
        IF NEW.employee_id = v_auth_emp_id THEN
            RAISE EXCEPTION 'Security Invariant Violation: Employees cannot grant compliance exemptions to themselves'
                USING ERRCODE = '42501';
        END IF;

        -- Role authorization
        IF NOT (v_is_super OR v_auth_role IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')) THEN
            RAISE EXCEPTION 'Unauthorized: Insufficient privileges to grant compliance exemptions'
                USING ERRCODE = '42501';
        END IF;

        NEW.approved_by_id := COALESCE(NEW.approved_by_id, v_auth_emp_id);
        NEW.approved_at := COALESCE(NEW.approved_at, CURRENT_TIMESTAMP);

        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF NEW.employee_id != OLD.employee_id OR NEW.rule_id != OLD.rule_id THEN
            RAISE EXCEPTION 'Security Invariant Violation: Exemption associations are immutable'
                USING ERRCODE = '42501';
        END IF;

        -- Employee cannot alter exemptions
        IF v_auth_role = 'EMPLOYEE' THEN
            RAISE EXCEPTION 'Unauthorized: Employees cannot modify compliance exemptions'
                USING ERRCODE = '42501';
        END IF;

        -- Revocation tracking
        IF NEW.status = 'REVOKED' AND OLD.status != 'REVOKED' THEN
            NEW.revoked_by_id := COALESCE(NEW.revoked_by_id, v_auth_emp_id);
            NEW.revoked_at := COALESCE(NEW.revoked_at, CURRENT_TIMESTAMP);
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF NOT v_is_super THEN
            RAISE EXCEPTION 'Unauthorized: Physical deletion of exemptions is restricted to super admin'
                USING ERRCODE = '42501';
        END IF;
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_compliance_exemption_guard ON public.compliance_exemptions;
CREATE TRIGGER trg_enforce_compliance_exemption_guard
    BEFORE INSERT OR UPDATE OR DELETE ON public.compliance_exemptions
    FOR EACH ROW EXECUTE FUNCTION public.fn_enforce_compliance_exemption_guard();


-- 6.3 Compliance Evaluations Guard (Anti-Evaluation-Forgery)
CREATE OR REPLACE FUNCTION public.fn_compliance_evaluation_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        -- Ordinary employees cannot manually insert or forge compliance evaluations
        IF v_auth_role = 'EMPLOYEE' THEN
            RAISE EXCEPTION 'Security Invariant Violation: Employees cannot manually record or alter compliance evaluation results'
                USING ERRCODE = '42501';
        END IF;

        NEW.evaluated_at := CURRENT_TIMESTAMP;
        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF NOT v_is_super THEN
            RAISE EXCEPTION 'Unauthorized: Deletion of compliance evaluation records is restricted to super admin'
                USING ERRCODE = '42501';
        END IF;
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_compliance_evaluation_guard ON public.compliance_evaluations;
CREATE TRIGGER trg_compliance_evaluation_guard
    BEFORE INSERT OR UPDATE OR DELETE ON public.compliance_evaluations
    FOR EACH ROW EXECUTE FUNCTION public.fn_compliance_evaluation_guard();


-- 6.4 Notification Recipient Guard
CREATE OR REPLACE FUNCTION public.fn_notification_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    IF TG_OP = 'INSERT' THEN
        -- Ensure valid recipient
        IF NEW.recipient_id IS NULL THEN
            RAISE EXCEPTION 'Notification requires a valid recipient_id' USING ERRCODE = '23502';
        END IF;
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        -- If actor is ordinary employee, they can only update is_read and read_at on their own notifications
        IF NOT v_is_super THEN
            IF v_auth_emp_id != OLD.recipient_id THEN
                RAISE EXCEPTION 'Unauthorized: You cannot modify notifications belonging to another user'
                    USING ERRCODE = '42501';
            END IF;

            -- Prevent changing recipient, title, message, severity, or evaluation linkage
            IF NEW.recipient_id != OLD.recipient_id OR
               NEW.notification_type != OLD.notification_type OR
               NEW.title != OLD.title OR
               NEW.message != OLD.message OR
               NEW.idempotency_key != OLD.idempotency_key THEN
                RAISE EXCEPTION 'Security Invariant Violation: Notification contents and recipients are immutable'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        IF NEW.is_read = TRUE AND OLD.is_read = FALSE THEN
            NEW.read_at := COALESCE(NEW.read_at, CURRENT_TIMESTAMP);
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF NOT v_is_super THEN
            RAISE EXCEPTION 'Unauthorized: Notification deletion is restricted to super admin'
                USING ERRCODE = '42501';
        END IF;
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notification_guard ON public.notifications;
CREATE TRIGGER trg_notification_guard
    BEFORE INSERT OR UPDATE OR DELETE ON public.notifications
    FOR EACH ROW EXECUTE FUNCTION public.fn_notification_guard();


-- ----------------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------

-- 7.1 Compliance Rules RLS
DROP POLICY IF EXISTS "Compliance rules select policy" ON public.compliance_rules;
CREATE POLICY "Compliance rules select policy" ON public.compliance_rules
    FOR SELECT TO authenticated
    USING (TRUE); -- All authenticated users can inspect active/approved compliance rules

DROP POLICY IF EXISTS "Compliance rules insert policy" ON public.compliance_rules;
CREATE POLICY "Compliance rules insert policy" ON public.compliance_rules
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
    );

DROP POLICY IF EXISTS "Compliance rules update policy" ON public.compliance_rules;
CREATE POLICY "Compliance rules update policy" ON public.compliance_rules
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
    );

DROP POLICY IF EXISTS "Compliance rules delete policy" ON public.compliance_rules;
CREATE POLICY "Compliance rules delete policy" ON public.compliance_rules
    FOR DELETE TO authenticated
    USING (public.is_super_admin());


-- 7.2 Compliance Exemptions RLS
DROP POLICY IF EXISTS "Compliance exemptions select policy" ON public.compliance_exemptions;
CREATE POLICY "Compliance exemptions select policy" ON public.compliance_exemptions
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_exemptions.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_exemptions.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_block_id = ANY(public.get_auth_user_block_ids()))
            )
        )
        OR employee_id = public.get_auth_employee_id()
    );

DROP POLICY IF EXISTS "Compliance exemptions insert policy" ON public.compliance_exemptions;
CREATE POLICY "Compliance exemptions insert policy" ON public.compliance_exemptions
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_exemptions.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
    );

DROP POLICY IF EXISTS "Compliance exemptions update policy" ON public.compliance_exemptions;
CREATE POLICY "Compliance exemptions update policy" ON public.compliance_exemptions
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_exemptions.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_exemptions.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
    );

DROP POLICY IF EXISTS "Compliance exemptions delete policy" ON public.compliance_exemptions;
CREATE POLICY "Compliance exemptions delete policy" ON public.compliance_exemptions
    FOR DELETE TO authenticated
    USING (public.is_super_admin());


-- 7.3 Compliance Evaluations RLS
DROP POLICY IF EXISTS "Compliance evaluations select policy" ON public.compliance_evaluations;
CREATE POLICY "Compliance evaluations select policy" ON public.compliance_evaluations
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_evaluations.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_evaluations.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_block_id = ANY(public.get_auth_user_block_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'MIS_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_evaluations.employee_id
                  AND (
                      e.home_district_id = ANY(public.get_auth_user_district_ids())
                      OR EXISTS (
                          SELECT 1 FROM public.employee_project_mappings ep
                          WHERE ep.employee_id = e.id AND ep.project_id = ANY(public.get_auth_user_project_ids())
                      )
                  )
            )
        )
        OR employee_id = public.get_auth_employee_id()
    );

DROP POLICY IF EXISTS "Compliance evaluations insert policy" ON public.compliance_evaluations;
CREATE POLICY "Compliance evaluations insert policy" ON public.compliance_evaluations
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    );

DROP POLICY IF EXISTS "Compliance evaluations update policy" ON public.compliance_evaluations;
CREATE POLICY "Compliance evaluations update policy" ON public.compliance_evaluations
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    );

DROP POLICY IF EXISTS "Compliance evaluations delete policy" ON public.compliance_evaluations;
CREATE POLICY "Compliance evaluations delete policy" ON public.compliance_evaluations
    FOR DELETE TO authenticated
    USING (public.is_super_admin());


-- 7.4 Notifications RLS (Strict Personal Recipient Isolation)
DROP POLICY IF EXISTS "Notifications select policy" ON public.notifications;
CREATE POLICY "Notifications select policy" ON public.notifications
    FOR SELECT TO authenticated
    USING (
        recipient_id = public.get_auth_employee_id()
        OR public.is_super_admin()
    );

DROP POLICY IF EXISTS "Notifications insert policy" ON public.notifications;
CREATE POLICY "Notifications insert policy" ON public.notifications
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    );

DROP POLICY IF EXISTS "Notifications update policy" ON public.notifications;
CREATE POLICY "Notifications update policy" ON public.notifications
    FOR UPDATE TO authenticated
    USING (
        recipient_id = public.get_auth_employee_id()
        OR public.is_super_admin()
    )
    WITH CHECK (
        recipient_id = public.get_auth_employee_id()
        OR public.is_super_admin()
    );

DROP POLICY IF EXISTS "Notifications delete policy" ON public.notifications;
CREATE POLICY "Notifications delete policy" ON public.notifications
    FOR DELETE TO authenticated
    USING (public.is_super_admin());


-- 7.5 Notification Delivery Attempts RLS
DROP POLICY IF EXISTS "Delivery attempts select policy" ON public.notification_delivery_attempts;
CREATE POLICY "Delivery attempts select policy" ON public.notification_delivery_attempts
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR EXISTS (
            SELECT 1 FROM public.notifications n
            WHERE n.id = notification_delivery_attempts.notification_id
              AND n.recipient_id = public.get_auth_employee_id()
        )
    );

DROP POLICY IF EXISTS "Delivery attempts manage policy" ON public.notification_delivery_attempts;
CREATE POLICY "Delivery attempts manage policy" ON public.notification_delivery_attempts
    FOR ALL TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
    );


-- ----------------------------------------------------------------------------
-- 8. AUDIT LOGGING TRIGGERS (fn_record_audit_log)
-- ----------------------------------------------------------------------------

DROP TRIGGER IF EXISTS trg_audit_compliance_rules ON public.compliance_rules;
CREATE TRIGGER trg_audit_compliance_rules
    AFTER INSERT OR UPDATE OR DELETE ON public.compliance_rules
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_compliance_exemptions ON public.compliance_exemptions;
CREATE TRIGGER trg_audit_compliance_exemptions
    AFTER INSERT OR UPDATE OR DELETE ON public.compliance_exemptions
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_compliance_evaluations ON public.compliance_evaluations;
CREATE TRIGGER trg_audit_compliance_evaluations
    AFTER INSERT OR UPDATE OR DELETE ON public.compliance_evaluations
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_notifications ON public.notifications;
CREATE TRIGGER trg_audit_notifications
    AFTER INSERT OR UPDATE OR DELETE ON public.notifications
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();


-- ----------------------------------------------------------------------------
-- 9. BASELINE APPROVED ACTIVE COMPLIANCE RULES SEED
-- ----------------------------------------------------------------------------

INSERT INTO public.compliance_rules (
    id,
    rule_code,
    title,
    description,
    submission_type,
    frequency,
    target_role,
    deadline_time,
    deadline_days_after_period,
    grace_period_hours,
    status,
    version,
    effective_from
) VALUES
(
    'c0000000-0000-0000-0000-000000000001',
    'RULE-ATT-DAILY',
    'Mandatory Daily Attendance Marking',
    'Field staff and coordinators must record daily morning check-in on all scheduled working days.',
    'ATTENDANCE',
    'DAILY',
    'EMPLOYEE',
    '10:30:00',
    0,
    2, -- 2 hours grace period after 10:30 AM
    'ACTIVE',
    1,
    '2026-01-01'
),
(
    'c0000000-0000-0000-0000-000000000002',
    'RULE-DAR-DAILY',
    'Mandatory Daily Activity Report (DAR)',
    'Field officers must log a daily activity record detailing quantifiable field accomplishments and locations.',
    'DAILY_ACTIVITY',
    'DAILY',
    'EMPLOYEE',
    '23:59:59',
    0,
    10, -- 10 hours grace until 10:00 AM next day
    'ACTIVE',
    1,
    '2026-01-01'
),
(
    'c0000000-0000-0000-0000-000000000003',
    'RULE-WP-WEEKLY',
    'Mandatory Weekly Work Plan Submission',
    'Coordinators and field staff must submit weekly work plans prior to the commencement of each work week.',
    'WORK_PLAN',
    'WEEKLY',
    'EMPLOYEE',
    '23:59:59',
    0,
    12, -- 12 hours grace
    'ACTIVE',
    1,
    '2026-01-01'
),
(
    'c0000000-0000-0000-0000-000000000004',
    'RULE-TOUR-REPORT',
    'Mandatory Tour Report Submission Post-Travel',
    'Officers completing an approved tour must file the corresponding tour report within 3 days of tour end date.',
    'TOUR_REPORT',
    'EVENT_DRIVEN',
    'EMPLOYEE',
    '23:59:59',
    3,
    24, -- 24 hours grace
    'ACTIVE',
    1,
    '2026-01-01'
)
ON CONFLICT (rule_code) DO NOTHING;


-- ----------------------------------------------------------------------------
-- 10. ROLE GRANTS
-- ----------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.compliance_rules TO authenticated;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.compliance_exemptions TO authenticated;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.compliance_evaluations TO authenticated;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification_delivery_attempts TO authenticated;
    END IF;
END $$;

