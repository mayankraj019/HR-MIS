-- ============================================================================
-- Migration: 20261109000003_phase14_1_security_hardening.sql
-- Description: Phase 14.1 - Security Remediation and Data Integrity Hardening
--
-- Remediates:
-- 1. SEC-14-01: notification_delivery_attempts integrity, state machine, bound retry (max 5), audit trigger
-- 2. SEC-14-02: compliance_evaluations INSERT/UPDATE geographic and project scoping RLS & trigger guards
-- 3. SEC-14-03: compliance_rules composite unique constraint (rule_code, version) and single active version index
-- 4. SEC-14-04: fn_protect_compliance_rules immutability extended to deadline_time, grace_period_hours, target_role, etc.
-- 5. SEC-14-05: Programme Manager project scoping enforced during rule creation, approval, and activation
-- 6. SEC-14-06: Database support for robust multi-tour evaluation queries
-- 7. SEC-14-07: fn_evaluate_compliance trusted server-side evaluation & anti-forgery guards
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. SEC-14-01: NOTIFICATION DELIVERY ATTEMPTS HARDENING & RETRY INTEGRITY
-- ----------------------------------------------------------------------------

-- 1.1 Enforce attempt_number bounded between 1 and 5
ALTER TABLE public.notification_delivery_attempts 
    DROP CONSTRAINT IF EXISTS chk_attempt_number;

ALTER TABLE public.notification_delivery_attempts 
    ADD CONSTRAINT chk_attempt_number CHECK (attempt_number >= 1 AND attempt_number <= 5);

-- 1.2 State machine and integrity guard trigger for notification_delivery_attempts
CREATE OR REPLACE FUNCTION public.fn_notification_delivery_attempt_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
    v_notif_recipient_id UUID;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    IF TG_OP = 'INSERT' THEN
        -- Ordinary employees cannot insert delivery attempts
        IF v_auth_role = 'EMPLOYEE' AND NOT v_is_super THEN
            RAISE EXCEPTION 'Unauthorized: Ordinary employees cannot record notification delivery attempts'
                USING ERRCODE = '42501';
        END IF;

        -- Verify notification exists and resolve recipient
        SELECT recipient_id INTO v_notif_recipient_id
        FROM public.notifications
        WHERE id = NEW.notification_id;

        IF v_notif_recipient_id IS NULL THEN
            RAISE EXCEPTION 'Foreign Key Violation: Referenced notification does not exist'
                USING ERRCODE = '23503';
        END IF;

        -- District Manager can only record delivery attempts for employees in their district
        IF v_auth_role = 'DISTRICT_MANAGER' AND NOT v_is_super THEN
            IF NOT EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = v_notif_recipient_id
                  AND (e.reporting_manager_id = v_auth_emp_id OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            ) THEN
                RAISE EXCEPTION 'Unauthorized: District Manager cannot record delivery attempts for out-of-scope recipients'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        -- Enforce bounded attempts ceiling
        IF NEW.attempt_number > 5 THEN
            RAISE EXCEPTION 'Security Invariant Violation: Maximum 5 delivery attempts allowed per notification channel'
                USING ERRCODE = '23514';
        END IF;

        -- If attempt reaches 5 and status is FAILED or RETRY_SCHEDULED, auto-transition to EXHAUSTED
        IF NEW.attempt_number >= 5 AND NEW.status IN ('FAILED', 'RETRY_SCHEDULED') THEN
            NEW.status := 'EXHAUSTED';
            NEW.next_retry_at := NULL;
        END IF;

        -- Prevent duplicate recording if channel is already confirmed delivered
        IF EXISTS (
            SELECT 1 FROM public.notification_delivery_attempts
            WHERE notification_id = NEW.notification_id
              AND channel = NEW.channel
              AND status = 'DELIVERED'
        ) THEN
            RAISE EXCEPTION 'Security Invariant Violation: Notification channel has already been confirmed delivered'
                USING ERRCODE = '42501';
        END IF;

        -- Sanitise error message against secret/token leakage
        IF NEW.error_message IS NOT NULL THEN
            NEW.error_message := regexp_replace(NEW.error_message, '(?i)(bearer\s+[A-Za-z0-9_\-\.]+)', '[REDACTED_TOKEN]', 'g');
            NEW.error_message := regexp_replace(NEW.error_message, '(?i)(password|token|secret)\s*=\s*\S+', '\1=[REDACTED]', 'g');
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        -- Only Super Admin, Programme Manager, or State Manager can update delivery attempts
        IF NOT (v_is_super OR v_auth_role IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')) THEN
            RAISE EXCEPTION 'Unauthorized: Insufficient privileges to modify delivery attempt records'
                USING ERRCODE = '42501';
        END IF;

        -- Immutable linkages: notification_id and channel cannot be changed
        IF NEW.notification_id != OLD.notification_id OR NEW.channel != OLD.channel THEN
            RAISE EXCEPTION 'Security Invariant Violation: Notification delivery attempt associations are immutable'
                USING ERRCODE = '42501';
        END IF;

        -- Once confirmed DELIVERED, status cannot be degraded to FAILED, PENDING or RETRY_SCHEDULED
        IF OLD.status = 'DELIVERED' AND NEW.status != 'DELIVERED' AND NOT v_is_super THEN
            RAISE EXCEPTION 'Security Invariant Violation: Confirmed delivered notification attempt cannot be altered'
                USING ERRCODE = '42501';
        END IF;

        -- Once terminal EXHAUSTED, cannot be reverted unless explicitly by Super Admin
        IF OLD.status = 'EXHAUSTED' AND NEW.status NOT IN ('EXHAUSTED', 'DELIVERED') AND NOT v_is_super THEN
            RAISE EXCEPTION 'Security Invariant Violation: Exhausted delivery attempts cannot resume retry cycle'
                USING ERRCODE = '42501';
        END IF;

        -- If attempt reaches 5 and status is FAILED, transition to EXHAUSTED
        IF NEW.attempt_number >= 5 AND NEW.status IN ('FAILED', 'RETRY_SCHEDULED') THEN
            NEW.status := 'EXHAUSTED';
            NEW.next_retry_at := NULL;
        END IF;

        -- Sanitise error message
        IF NEW.error_message IS NOT NULL THEN
            NEW.error_message := regexp_replace(NEW.error_message, '(?i)(bearer\s+[A-Za-z0-9_\-\.]+)', '[REDACTED_TOKEN]', 'g');
            NEW.error_message := regexp_replace(NEW.error_message, '(?i)(password|token|secret)\s*=\s*\S+', '\1=[REDACTED]', 'g');
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF NOT v_is_super THEN
            RAISE EXCEPTION 'Unauthorized: Deletion of delivery attempt audit history is restricted to super admin'
                USING ERRCODE = '42501';
        END IF;
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notification_delivery_attempt_guard ON public.notification_delivery_attempts;
CREATE TRIGGER trg_notification_delivery_attempt_guard
    BEFORE INSERT OR UPDATE OR DELETE ON public.notification_delivery_attempts
    FOR EACH ROW EXECUTE FUNCTION public.fn_notification_delivery_attempt_guard();

-- 1.3 Attach audit logging trigger on notification_delivery_attempts
DROP TRIGGER IF EXISTS trg_audit_notification_delivery_attempts ON public.notification_delivery_attempts;
CREATE TRIGGER trg_audit_notification_delivery_attempts
    AFTER INSERT OR UPDATE OR DELETE ON public.notification_delivery_attempts
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

-- 1.4 Hardened RLS policies on notification_delivery_attempts
DROP POLICY IF EXISTS "Delivery attempts select policy" ON public.notification_delivery_attempts;
CREATE POLICY "Delivery attempts select policy" ON public.notification_delivery_attempts
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
        OR EXISTS (
            SELECT 1 FROM public.notifications n
            WHERE n.id = notification_delivery_attempts.notification_id
              AND n.recipient_id = public.get_auth_employee_id()
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.notifications n
                JOIN public.employees e ON e.id = n.recipient_id
                WHERE n.id = notification_delivery_attempts.notification_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
    );

DROP POLICY IF EXISTS "Delivery attempts manage policy" ON public.notification_delivery_attempts;
DROP POLICY IF EXISTS "Delivery attempts insert policy" ON public.notification_delivery_attempts;
CREATE POLICY "Delivery attempts insert policy" ON public.notification_delivery_attempts
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.notifications n
                JOIN public.employees e ON e.id = n.recipient_id
                WHERE n.id = notification_delivery_attempts.notification_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
    );

DROP POLICY IF EXISTS "Delivery attempts update policy" ON public.notification_delivery_attempts;
CREATE POLICY "Delivery attempts update policy" ON public.notification_delivery_attempts
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
    );

DROP POLICY IF EXISTS "Delivery attempts delete policy" ON public.notification_delivery_attempts;
CREATE POLICY "Delivery attempts delete policy" ON public.notification_delivery_attempts
    FOR DELETE TO authenticated
    USING (public.is_super_admin());


-- ----------------------------------------------------------------------------
-- 2. SEC-14-02: COMPLIANCE EVALUATION SCOPING (INSERT & UPDATE RLS & TRIGGERS)
-- ----------------------------------------------------------------------------

-- 2.1 Refine compliance_evaluations INSERT policy with strict geographic and project scoping
DROP POLICY IF EXISTS "Compliance evaluations insert policy" ON public.compliance_evaluations;
CREATE POLICY "Compliance evaluations insert policy" ON public.compliance_evaluations
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR (
            public.get_auth_user_role() = 'STATE_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_evaluations.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employee_project_mappings ep
                WHERE ep.employee_id = compliance_evaluations.employee_id
                  AND ep.project_id = ANY(public.get_auth_user_project_ids())
            )
        )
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
    );

-- 2.2 Refine compliance_evaluations UPDATE policy with strict geographic and project scoping
DROP POLICY IF EXISTS "Compliance evaluations update policy" ON public.compliance_evaluations;
CREATE POLICY "Compliance evaluations update policy" ON public.compliance_evaluations
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR (
            public.get_auth_user_role() = 'STATE_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_evaluations.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employee_project_mappings ep
                WHERE ep.employee_id = compliance_evaluations.employee_id
                  AND ep.project_id = ANY(public.get_auth_user_project_ids())
            )
        )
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
    )
    WITH CHECK (
        public.is_super_admin()
        OR (
            public.get_auth_user_role() = 'STATE_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = compliance_evaluations.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employee_project_mappings ep
                WHERE ep.employee_id = compliance_evaluations.employee_id
                  AND ep.project_id = ANY(public.get_auth_user_project_ids())
            )
        )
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
    );

-- 2.3 Harden fn_compliance_evaluation_guard trigger with trigger-level scope verification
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
        IF v_auth_role = 'EMPLOYEE' AND NOT v_is_super THEN
            RAISE EXCEPTION 'Security Invariant Violation: Employees cannot manually record or alter compliance evaluation results'
                USING ERRCODE = '42501';
        END IF;

        -- District Manager scope check
        IF v_auth_role = 'DISTRICT_MANAGER' AND NOT v_is_super THEN
            IF NOT EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = NEW.employee_id
                  AND (e.reporting_manager_id = v_auth_emp_id OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            ) THEN
                RAISE EXCEPTION 'Unauthorized: District Manager cannot record or modify evaluations outside their authorized district'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        -- Programme Manager scope check
        IF v_auth_role = 'PROGRAMME_MANAGER' AND NOT v_is_super THEN
            IF NOT EXISTS (
                SELECT 1 FROM public.employee_project_mappings ep
                WHERE ep.employee_id = NEW.employee_id
                  AND ep.project_id = ANY(public.get_auth_user_project_ids())
            ) THEN
                RAISE EXCEPTION 'Unauthorized: Programme Manager cannot record or modify evaluations outside their authorized project scope'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        -- Block Manager scope check
        IF v_auth_role = 'BLOCK_MANAGER' AND NOT v_is_super THEN
            IF NOT EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = NEW.employee_id
                  AND (e.reporting_manager_id = v_auth_emp_id OR e.home_block_id = ANY(public.get_auth_user_block_ids()))
            ) THEN
                RAISE EXCEPTION 'Unauthorized: Block Manager cannot record or modify evaluations outside their authorized block'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        -- SEC-14-07: Anti-forgery check: Cannot mark COMPLIANT without source record or approved exemption
        IF NEW.classification = 'COMPLIANT' AND NEW.source_record_id IS NULL AND NEW.exemption_id IS NULL THEN
            RAISE EXCEPTION 'Security Invariant Violation: Compliance evaluation cannot be marked COMPLIANT without authoritative source record or exemption'
                USING ERRCODE = '42501';
        END IF;

        IF TG_OP = 'UPDATE' THEN
            -- Immutable associations: cannot change rule or employee
            IF NEW.employee_id != OLD.employee_id OR NEW.rule_id != OLD.rule_id THEN
                RAISE EXCEPTION 'Security Invariant Violation: Evaluation rule and employee associations are immutable'
                    USING ERRCODE = '42501';
            END IF;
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


-- ----------------------------------------------------------------------------
-- 3. SEC-14-03: RULE VERSION UNIQUENESS & LIFECYCLE
-- ----------------------------------------------------------------------------

-- 3.1 Drop global rule_code unique constraint to allow multi-versioning under the same rule_code
ALTER TABLE public.compliance_rules 
    DROP CONSTRAINT IF EXISTS compliance_rules_rule_code_key;

-- 3.2 Add composite uniqueness on (rule_code, version)
ALTER TABLE public.compliance_rules 
    DROP CONSTRAINT IF EXISTS uq_compliance_rules_code_version;

ALTER TABLE public.compliance_rules 
    ADD CONSTRAINT uq_compliance_rules_code_version UNIQUE (rule_code, version);

-- 3.3 Partial unique index: At most ONE version of any rule_code can be ACTIVE at the same time
DROP INDEX IF EXISTS idx_compliance_rules_active_version;
DROP INDEX IF EXISTS uq_compliance_rules_active_version;
CREATE UNIQUE INDEX uq_compliance_rules_active_version 
    ON public.compliance_rules(rule_code) 
    WHERE status = 'ACTIVE';


-- ----------------------------------------------------------------------------
-- 4. SEC-14-04 & SEC-14-05: ACTIVE RULE IMMUTABILITY & PM PROJECT SCOPE
-- ----------------------------------------------------------------------------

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

        -- SEC-14-05: Programme Manager must target assigned project
        IF v_auth_role = 'PROGRAMME_MANAGER' AND NOT v_is_super THEN
            IF NEW.target_project_id IS NULL THEN
                RAISE EXCEPTION 'Unauthorized: Programme Manager must specify a target_project_id within their assigned project scope'
                    USING ERRCODE = '42501';
            END IF;
            IF NOT (NEW.target_project_id = ANY(public.get_auth_user_project_ids())) THEN
                RAISE EXCEPTION 'Unauthorized: Programme Manager cannot target a project outside their assigned project scope'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        -- Auto-retire any previously active version of this rule_code if new rule inserted directly as ACTIVE
        IF NEW.status = 'ACTIVE' THEN
            UPDATE public.compliance_rules
            SET status = 'RETIRED',
                effective_to = LEAST(COALESCE(effective_to, CURRENT_DATE), CURRENT_DATE)
            WHERE rule_code = NEW.rule_code
              AND id != NEW.id
              AND status = 'ACTIVE';

            IF NEW.approved_by_id IS NULL THEN
                NEW.approved_by_id := v_auth_emp_id;
                NEW.approved_at := CURRENT_TIMESTAMP;
            END IF;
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

        -- SEC-14-05: Programme Manager project scoping on update
        IF v_auth_role = 'PROGRAMME_MANAGER' AND NOT v_is_super THEN
            IF NEW.target_project_id IS NULL OR NOT (NEW.target_project_id = ANY(public.get_auth_user_project_ids())) THEN
                RAISE EXCEPTION 'Unauthorized: Programme Manager cannot target a project outside their assigned project scope'
                    USING ERRCODE = '42501';
            END IF;
            IF OLD.target_project_id IS NULL OR NOT (OLD.target_project_id = ANY(public.get_auth_user_project_ids())) THEN
                RAISE EXCEPTION 'Unauthorized: Programme Manager cannot modify a rule outside their assigned project scope'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        -- SEC-14-04: Full Immutability on APPROVED or ACTIVE rules
        -- All parameters affecting evaluation outcome must not be mutated on active rules
        IF OLD.status IN ('APPROVED', 'ACTIVE') AND NOT v_is_super THEN
            IF NEW.rule_code != OLD.rule_code OR
               NEW.submission_type != OLD.submission_type OR
               NEW.frequency != OLD.frequency OR
               NEW.version != OLD.version OR
               NEW.deadline_time != OLD.deadline_time OR
               NEW.grace_period_hours != OLD.grace_period_hours OR
               NEW.deadline_days_after_period != OLD.deadline_days_after_period OR
               COALESCE(NEW.target_role, '') != COALESCE(OLD.target_role, '') OR
               COALESCE(NEW.target_project_id, '00000000-0000-0000-0000-000000000000'::uuid) != COALESCE(OLD.target_project_id, '00000000-0000-0000-0000-000000000000'::uuid) OR
               COALESCE(NEW.target_district_id, '00000000-0000-0000-0000-000000000000'::uuid) != COALESCE(OLD.target_district_id, '00000000-0000-0000-0000-000000000000'::uuid) OR
               COALESCE(NEW.target_block_id, '00000000-0000-0000-0000-000000000000'::uuid) != COALESCE(OLD.target_block_id, '00000000-0000-0000-0000-000000000000'::uuid) OR
               NEW.effective_from != OLD.effective_from THEN
                RAISE EXCEPTION 'Security Invariant Violation: Approved and active compliance rules cannot have structural or evaluation parameters altered. Create a new version instead.'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        -- Lifecycle Transition: Cannot revert APPROVED or ACTIVE rules to DRAFT
        IF OLD.status IN ('APPROVED', 'ACTIVE') AND NEW.status = 'DRAFT' THEN
            RAISE EXCEPTION 'Security Invariant Violation: Cannot revert approved or active compliance rules to draft'
                USING ERRCODE = '42501';
        END IF;

        -- Lifecycle Transition: Cannot directly reactivate a RETIRED rule
        IF OLD.status = 'RETIRED' AND NEW.status != 'RETIRED' AND NOT v_is_super THEN
            RAISE EXCEPTION 'Security Invariant Violation: Retired compliance rules cannot be directly reactivated. Create a new version instead.'
                USING ERRCODE = '42501';
        END IF;

        -- If activating this rule version, auto-retire previous active version of this rule_code
        IF NEW.status = 'ACTIVE' AND OLD.status != 'ACTIVE' THEN
            UPDATE public.compliance_rules
            SET status = 'RETIRED',
                effective_to = LEAST(COALESCE(effective_to, CURRENT_DATE), CURRENT_DATE)
            WHERE rule_code = NEW.rule_code
              AND id != NEW.id
              AND status = 'ACTIVE';

            NEW.approved_by_id := COALESCE(NEW.approved_by_id, v_auth_emp_id);
            NEW.approved_at := COALESCE(NEW.approved_at, CURRENT_TIMESTAMP);
        END IF;

        -- Record approval attribution if moving from DRAFT to APPROVED
        IF NEW.status = 'APPROVED' AND OLD.status = 'DRAFT' THEN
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

-- 4.2 Update compliance_rules RLS policies with Programme Manager project scoping
DROP POLICY IF EXISTS "Compliance rules insert policy" ON public.compliance_rules;
CREATE POLICY "Compliance rules insert policy" ON public.compliance_rules
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND target_project_id IS NOT NULL
            AND target_project_id = ANY(public.get_auth_user_project_ids())
        )
    );

DROP POLICY IF EXISTS "Compliance rules update policy" ON public.compliance_rules;
CREATE POLICY "Compliance rules update policy" ON public.compliance_rules
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND target_project_id IS NOT NULL
            AND target_project_id = ANY(public.get_auth_user_project_ids())
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND target_project_id IS NOT NULL
            AND target_project_id = ANY(public.get_auth_user_project_ids())
        )
    );


-- ----------------------------------------------------------------------------
-- 5. SEC-14-07: TRUSTED SERVER-SIDE COMPLIANCE EVALUATION FUNCTION
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_evaluate_compliance(
    p_rule_id UUID,
    p_employee_id UUID,
    p_period_start DATE,
    p_period_end DATE
)
RETURNS public.compliance_evaluations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
    v_rule public.compliance_rules%ROWTYPE;
    v_emp public.employees%ROWTYPE;
    v_exemption public.compliance_exemptions%ROWTYPE;
    v_deadline_at TIMESTAMPTZ;
    v_grace_until TIMESTAMPTZ;
    v_classification TEXT := 'MISSING';
    v_explanation TEXT := '';
    v_source_record_id UUID := NULL;
    v_source_record_table TEXT := NULL;
    v_exemption_id UUID := NULL;
    v_eval public.compliance_evaluations%ROWTYPE;
    v_att RECORD;
    v_dar RECORD;
    v_wp RECORD;
    v_tour_count INTEGER;
    v_reported_tour_count INTEGER;
    v_last_tour_report RECORD;
    v_missing_tour_end DATE;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    -- 1. Authorization Guard: Caller must be authorized to evaluate this employee
    IF NOT (
        v_is_super
        OR v_auth_emp_id = p_employee_id
        OR v_auth_role = 'STATE_MANAGER'
        OR (
            v_auth_role = 'PROGRAMME_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employee_project_mappings ep
                WHERE ep.employee_id = p_employee_id
                  AND ep.project_id = ANY(public.get_auth_user_project_ids())
            )
        )
        OR (
            v_auth_role = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = p_employee_id
                  AND (e.reporting_manager_id = v_auth_emp_id OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            v_auth_role = 'BLOCK_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = p_employee_id
                  AND (e.reporting_manager_id = v_auth_emp_id OR e.home_block_id = ANY(public.get_auth_user_block_ids()))
            )
        )
    ) THEN
        RAISE EXCEPTION 'Unauthorized: Caller cannot evaluate compliance for out-of-scope employee'
            USING ERRCODE = '42501';
    END IF;

    -- 2. Fetch Rule
    SELECT * INTO v_rule
    FROM public.compliance_rules
    WHERE id = p_rule_id;

    IF v_rule.id IS NULL THEN
        RAISE EXCEPTION 'Not Found: Compliance rule not found'
            USING ERRCODE = 'P0002';
    END IF;

    -- 3. Fetch Employee
    SELECT * INTO v_emp
    FROM public.employees
    WHERE id = p_employee_id;

    IF v_emp.id IS NULL THEN
        RAISE EXCEPTION 'Not Found: Employee record not found'
            USING ERRCODE = 'P0002';
    END IF;

    -- 4. Calculate Deadline and Grace cutoff
    v_deadline_at := (p_period_end::text || ' ' || v_rule.deadline_time::text)::timestamptz 
                     + (v_rule.deadline_days_after_period || ' days')::interval;
    v_grace_until := v_deadline_at + (v_rule.grace_period_hours || ' hours')::interval;

    -- 5. Check Target Role Applicability
    IF v_rule.target_role IS NOT NULL AND v_emp.primary_role != v_rule.target_role AND v_emp.primary_role != 'SUPER_ADMIN' THEN
        v_classification := 'NOT_APPLICABLE';
        v_explanation := 'Rule target role (' || v_rule.target_role || ') does not apply to employee role (' || v_emp.primary_role || ').';
    ELSE
        -- 6. Check Active Exemption
        SELECT * INTO v_exemption
        FROM public.compliance_exemptions
        WHERE employee_id = p_employee_id
          AND status = 'ACTIVE'
          AND start_date <= p_period_end
          AND end_date >= p_period_start
          AND (submission_type = 'ALL' OR submission_type = v_rule.submission_type)
        LIMIT 1;

        IF v_exemption.id IS NOT NULL THEN
            v_classification := 'EXEMPT';
            v_exemption_id := v_exemption.id;
            v_explanation := 'Approved exemption: ' || v_exemption.reason || ' (' || v_exemption.exemption_type || ')';
        ELSE
            -- 7. Authoritatively Check Source Tables
            CASE v_rule.submission_type
                WHEN 'ATTENDANCE' THEN
                    v_source_record_table := 'attendance_records';
                    SELECT id, attendance_date, status INTO v_att
                    FROM public.attendance_records
                    WHERE employee_id = p_employee_id
                      AND attendance_date >= p_period_start
                      AND attendance_date <= p_period_end
                    ORDER BY attendance_date DESC
                    LIMIT 1;

                    IF v_att.id IS NOT NULL THEN
                        v_source_record_id := v_att.id;
                        v_classification := 'COMPLIANT';
                        v_explanation := 'Attendance recorded on ' || v_att.attendance_date || ' (Status: ' || v_att.status || ').';
                    ELSE
                        v_classification := CASE WHEN CURRENT_TIMESTAMP > v_grace_until THEN 'OVERDUE' ELSE 'PENDING_EVALUATION' END;
                        v_explanation := CASE WHEN CURRENT_TIMESTAMP > v_grace_until 
                            THEN 'Missing mandatory attendance punch after grace period.'
                            ELSE 'Pending attendance punch before deadline.' END;
                    END IF;

                WHEN 'DAILY_ACTIVITY' THEN
                    v_source_record_table := 'daily_activities';
                    SELECT id, activity_date, duration_hours, quantifiable_output INTO v_dar
                    FROM public.daily_activities
                    WHERE employee_id = p_employee_id
                      AND activity_date >= p_period_start
                      AND activity_date <= p_period_end
                    ORDER BY activity_date DESC
                    LIMIT 1;

                    IF v_dar.id IS NOT NULL THEN
                        v_source_record_id := v_dar.id;
                        IF v_dar.quantifiable_output IS NULL OR length(trim(v_dar.quantifiable_output)) = 0 THEN
                            v_classification := 'INCOMPLETE';
                            v_explanation := 'DAR logged but missing quantifiable outputs.';
                        ELSE
                            v_classification := 'COMPLIANT';
                            v_explanation := 'DAR logged with ' || v_dar.duration_hours || ' hours.';
                        END IF;
                    ELSE
                        v_classification := CASE WHEN CURRENT_TIMESTAMP > v_grace_until THEN 'OVERDUE' ELSE 'PENDING_EVALUATION' END;
                        v_explanation := CASE WHEN CURRENT_TIMESTAMP > v_grace_until 
                            THEN 'Missing Daily Activity Report after grace period.'
                            ELSE 'Pending DAR submission before deadline.' END;
                    END IF;

                WHEN 'WORK_PLAN' THEN
                    v_source_record_table := 'work_plans';
                    SELECT id, plan_type, approval_status INTO v_wp
                    FROM public.work_plans
                    WHERE employee_id = p_employee_id
                      AND start_date <= p_period_end
                      AND end_date >= p_period_start
                    ORDER BY start_date DESC
                    LIMIT 1;

                    IF v_wp.id IS NOT NULL THEN
                        v_source_record_id := v_wp.id;
                        IF v_wp.approval_status = 'DRAFT' AND CURRENT_TIMESTAMP > v_grace_until THEN
                            v_classification := 'INCOMPLETE';
                            v_explanation := 'Work plan created as draft but not submitted for review.';
                        ELSE
                            v_classification := 'COMPLIANT';
                            v_explanation := 'Work plan active with status ' || v_wp.approval_status || '.';
                        END IF;
                    ELSE
                        v_classification := CASE WHEN CURRENT_TIMESTAMP > v_grace_until THEN 'OVERDUE' ELSE 'PENDING_EVALUATION' END;
                        v_explanation := CASE WHEN CURRENT_TIMESTAMP > v_grace_until 
                            THEN 'Missing work plan for period after grace period.'
                            ELSE 'Pending work plan submission before deadline.' END;
                    END IF;

                WHEN 'TOUR_REPORT' THEN
                    v_source_record_table := 'tour_reports';
                    -- SEC-14-06: Count total completed tours in period
                    SELECT COUNT(*), MIN(CASE WHEN tr.id IS NULL THEN tp.end_date ELSE NULL END)
                    INTO v_tour_count, v_missing_tour_end
                    FROM public.tour_plans tp
                    LEFT JOIN public.tour_reports tr ON tr.tour_plan_id = tp.id
                    WHERE tp.employee_id = p_employee_id
                      AND tp.approval_status = 'APPROVED'
                      AND tp.end_date >= p_period_start
                      AND tp.end_date <= p_period_end;

                    IF v_tour_count = 0 THEN
                        v_classification := 'NOT_APPLICABLE';
                        v_explanation := 'No approved tour plan completed in this period.';
                    ELSE
                        -- Count filed reports
                        SELECT COUNT(*)
                        INTO v_reported_tour_count
                        FROM public.tour_plans tp
                        JOIN public.tour_reports tr ON tr.tour_plan_id = tp.id
                        WHERE tp.employee_id = p_employee_id
                          AND tp.approval_status = 'APPROVED'
                          AND tp.end_date >= p_period_start
                          AND tp.end_date <= p_period_end;

                        SELECT tr.id INTO v_source_record_id
                        FROM public.tour_plans tp
                        JOIN public.tour_reports tr ON tr.tour_plan_id = tp.id
                        WHERE tp.employee_id = p_employee_id
                          AND tp.approval_status = 'APPROVED'
                          AND tp.end_date >= p_period_start
                          AND tp.end_date <= p_period_end
                        ORDER BY tr.created_at DESC
                        LIMIT 1;

                        IF v_reported_tour_count = v_tour_count THEN
                            v_classification := 'COMPLIANT';
                            v_explanation := 'Tour report(s) filed for all ' || v_tour_count || ' approved tour(s) in period.';
                        ELSE
                            v_classification := CASE WHEN CURRENT_TIMESTAMP > v_grace_until THEN 'OVERDUE' ELSE 'PENDING_EVALUATION' END;
                            v_explanation := CASE WHEN CURRENT_TIMESTAMP > v_grace_until 
                                THEN 'Missing mandatory tour report for tour ending ' || COALESCE(v_missing_tour_end::text, 'in period') || '.'
                                ELSE 'Tour report pending submission for tour ending ' || COALESCE(v_missing_tour_end::text, 'in period') || '.' END;
                        END IF;
                    END IF;

                ELSE
                    v_classification := 'NOT_APPLICABLE';
                    v_explanation := 'Submission type not configured.';
            END CASE;
        END IF;
    END IF;

    -- 8. Authoritative Upsert into compliance_evaluations
    INSERT INTO public.compliance_evaluations (
        rule_id,
        employee_id,
        submission_type,
        reporting_period_start,
        reporting_period_end,
        deadline_at,
        grace_until,
        classification,
        source_record_id,
        source_record_table,
        explanation_reason,
        exemption_id,
        evaluated_at,
        is_current
    ) VALUES (
        p_rule_id,
        p_employee_id,
        v_rule.submission_type,
        p_period_start,
        p_period_end,
        v_deadline_at,
        v_grace_until,
        v_classification,
        v_source_record_id,
        v_source_record_table,
        v_explanation,
        v_exemption_id,
        CURRENT_TIMESTAMP,
        TRUE
    )
    ON CONFLICT (rule_id, employee_id, reporting_period_start, reporting_period_end)
    DO UPDATE SET
        classification = EXCLUDED.classification,
        source_record_id = EXCLUDED.source_record_id,
        source_record_table = EXCLUDED.source_record_table,
        explanation_reason = EXCLUDED.explanation_reason,
        exemption_id = EXCLUDED.exemption_id,
        deadline_at = EXCLUDED.deadline_at,
        grace_until = EXCLUDED.grace_until,
        evaluated_at = CURRENT_TIMESTAMP,
        is_current = TRUE
    RETURNING * INTO v_eval;

    RETURN v_eval;
END;
$$;

-- Grant execution privilege to authenticated
REVOKE EXECUTE ON FUNCTION public.fn_evaluate_compliance(UUID, UUID, DATE, DATE) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_evaluate_compliance(UUID, UUID, DATE, DATE) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_evaluate_compliance(UUID, UUID, DATE, DATE) TO authenticated;
