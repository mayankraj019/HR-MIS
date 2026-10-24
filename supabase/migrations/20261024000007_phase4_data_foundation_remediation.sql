-- ============================================================================
-- Enterprise HR MIS: Phase 4 Data Foundation Remediation & Security Hardening
-- Project: Swayamshree Project (SSP 2.0) - BAIF Livelihoods (Gujarat)
-- Target: PostgreSQL 16+ on Supabase Managed Engine
-- File: supabase/migrations/20261024000007_phase4_data_foundation_remediation.sql
-- ============================================================================
-- Addresses Findings:
-- SEC-01: Missing RLS policies on training_nominations and training_participations
-- DAT-01: Reconcile schema drift, column consistency, and tour reports expense naming
-- SEC-02: Fix unrestricted task assignment on assigned_tasks (enforce manager role & hierarchy)
-- DAT-02: Fix attendance regularisation resubmission deadlock via partial unique index
-- SEC-03: Fix scope leakage on attendance regularisations for Programme & State Managers
-- SEC-04: Enforce statement-level TRUNCATE protection trigger on system_activity_logs
-- SEC-05: Enforce server-side document tier and type restrictions for employee uploads
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. AUDIT LOG IMMUTABILITY HARDENING (SEC-04)
-- ----------------------------------------------------------------------------

-- Explicitly revoke TRUNCATE privilege from all non-superuser application roles
REVOKE TRUNCATE ON public.system_activity_logs FROM PUBLIC, authenticated, anon;

-- Statement-level trigger to block TRUNCATE at PostgreSQL engine level
DROP TRIGGER IF EXISTS trg_protect_truncate_system_activity_logs ON public.system_activity_logs;
CREATE TRIGGER trg_protect_truncate_system_activity_logs
    BEFORE TRUNCATE ON public.system_activity_logs
    FOR EACH STATEMENT EXECUTE FUNCTION public.fn_protect_audit_logs();


-- ----------------------------------------------------------------------------
-- 2. ATTENDANCE REGULARISATION INTEGRITY & SCOPING REMEDIATION (DAT-02, SEC-03)
-- ----------------------------------------------------------------------------

-- 2.1 Replace table-level unique constraint with a partial unique index
-- This allows an employee to resubmit after a REJECTED or CANCELLED request,
-- while strictly preventing duplicate DRAFT, SUBMITTED, or APPROVED requests for the same date.
ALTER TABLE public.attendance_regularisations DROP CONSTRAINT IF EXISTS uq_regularisation_employee_date;

CREATE UNIQUE INDEX IF NOT EXISTS uq_regularisation_active_punch
    ON public.attendance_regularisations (employee_id, attendance_date)
    WHERE approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED');

-- 2.2 Scoped SELECT Policy (SEC-03: Remove unscoped global access for Programme & State Managers)
DROP POLICY IF EXISTS "Regularisations read own or scoped management" ON public.attendance_regularisations;
CREATE POLICY "Regularisations read own or scoped management" ON public.attendance_regularisations
    FOR SELECT TO authenticated
    USING (
        -- Self ownership
        employee_id = public.get_auth_employee_id()
        OR public.is_super_admin()
        OR public.is_mis_manager()
        -- Programme Manager: restricted to employees in assigned projects
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND employee_id IN (
                SELECT ep.employee_id FROM public.employee_project_mappings ep
                WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
                  AND ep.is_active = TRUE
            )
        )
        -- State, District, and Block Managers: restricted to reporting chain or assigned geography
        OR (
            public.get_auth_user_role() IN ('STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            AND (
                employee_id IN (
                    SELECT id FROM public.employees WHERE reporting_manager_id = public.get_auth_employee_id()
                )
                OR employee_id IN (
                    SELECT id FROM public.employees WHERE home_district_id = ANY(public.get_auth_user_district_ids())
                )
            )
        )
    );

-- 2.3 Employee UPDATE Policy: Allow correction of DRAFT or REJECTED requests, or self-cancellation
DROP POLICY IF EXISTS "Regularisations update own draft or cancel" ON public.attendance_regularisations;
CREATE POLICY "Regularisations update own draft or cancel" ON public.attendance_regularisations
    FOR UPDATE TO authenticated
    USING (
        employee_id = public.get_auth_employee_id()
        AND approval_status IN ('DRAFT', 'REJECTED')
    )
    WITH CHECK (
        employee_id = public.get_auth_employee_id()
        AND approval_status IN ('DRAFT', 'SUBMITTED', 'CANCELLED')
    );

-- 2.4 Manager UPDATE Policy: Hierarchy and scope enforced (Self-approval strictly forbidden)
DROP POLICY IF EXISTS "Regularisations update approver or admin" ON public.attendance_regularisations;
CREATE POLICY "Regularisations update approver or admin" ON public.attendance_regularisations
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR (
            -- Cannot approve own regularisation request
            employee_id != public.get_auth_employee_id()
            AND public.get_auth_user_role() IN ('DISTRICT_MANAGER', 'BLOCK_MANAGER', 'PROGRAMME_MANAGER', 'STATE_MANAGER')
            AND (
                employee_id IN (
                    SELECT id FROM public.employees WHERE reporting_manager_id = public.get_auth_employee_id()
                )
                OR employee_id IN (
                    SELECT id FROM public.employees WHERE home_district_id = ANY(public.get_auth_user_district_ids())
                )
            )
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR (
            employee_id != public.get_auth_employee_id()
            AND public.get_auth_user_role() IN ('DISTRICT_MANAGER', 'BLOCK_MANAGER', 'PROGRAMME_MANAGER', 'STATE_MANAGER')
        )
    );


-- ----------------------------------------------------------------------------
-- 3. TRAINING MODULE RLS POLICIES & SCHEMA RECONCILIATION (SEC-01, DAT-01)
-- ----------------------------------------------------------------------------

-- 3.1 Schema Enhancement: ensure training_category is present on trainings table
ALTER TABLE public.trainings ADD COLUMN IF NOT EXISTS training_category TEXT;

-- 3.2 Training Nominations Policies (SEC-01)
-- Nominations SELECT Policy
DROP POLICY IF EXISTS "Nominations read own or management" ON public.training_nominations;
CREATE POLICY "Nominations read own or management" ON public.training_nominations
    FOR SELECT TO authenticated
    USING (
        employee_id = public.get_auth_employee_id()
        OR nominated_by_id = public.get_auth_employee_id()
        OR public.is_super_admin()
        OR public.is_mis_manager()
        OR (
            public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            AND (
                employee_id IN (
                    SELECT id FROM public.employees WHERE reporting_manager_id = public.get_auth_employee_id()
                )
                OR employee_id IN (
                    SELECT id FROM public.employees WHERE home_district_id = ANY(public.get_auth_user_district_ids())
                )
            )
        )
    );

-- Nominations INSERT Policy: Managers can nominate subordinates
DROP POLICY IF EXISTS "Nominations insert managers" ON public.training_nominations;
CREATE POLICY "Nominations insert managers" ON public.training_nominations
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR (
            public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            AND nominated_by_id = public.get_auth_employee_id()
            AND (
                employee_id IN (
                    SELECT id FROM public.employees WHERE reporting_manager_id = public.get_auth_employee_id()
                )
                OR employee_id IN (
                    SELECT id FROM public.employees WHERE home_district_id = ANY(public.get_auth_user_district_ids())
                )
            )
        )
    );

-- Nominations UPDATE Policy: Managers can approve/reject nominations (Self-approval strictly forbidden)
DROP POLICY IF EXISTS "Nominations update managers" ON public.training_nominations;
CREATE POLICY "Nominations update managers" ON public.training_nominations
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR (
            employee_id != public.get_auth_employee_id()
            AND public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
            AND (
                employee_id IN (
                    SELECT id FROM public.employees WHERE reporting_manager_id = public.get_auth_employee_id()
                )
                OR employee_id IN (
                    SELECT id FROM public.employees WHERE home_district_id = ANY(public.get_auth_user_district_ids())
                )
            )
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR (
            employee_id != public.get_auth_employee_id()
            AND public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
        )
    );

-- Nominations UPDATE Policy: Employees can withdraw their own pending nomination
DROP POLICY IF EXISTS "Nominations withdraw own" ON public.training_nominations;
CREATE POLICY "Nominations withdraw own" ON public.training_nominations
    FOR UPDATE TO authenticated
    USING (
        employee_id = public.get_auth_employee_id()
        AND status = 'NOMINATED'
    )
    WITH CHECK (
        employee_id = public.get_auth_employee_id()
        AND status = 'WITHDRAWN'
    );

-- 3.3 Training Participations Policies (SEC-01)
-- Participations SELECT Policy
DROP POLICY IF EXISTS "Participations read own or management" ON public.training_participations;
CREATE POLICY "Participations read own or management" ON public.training_participations
    FOR SELECT TO authenticated
    USING (
        employee_id = public.get_auth_employee_id()
        OR public.is_super_admin()
        OR public.is_mis_manager()
        OR (
            public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            AND (
                employee_id IN (
                    SELECT id FROM public.employees WHERE reporting_manager_id = public.get_auth_employee_id()
                )
                OR employee_id IN (
                    SELECT id FROM public.employees WHERE home_district_id = ANY(public.get_auth_user_district_ids())
                )
            )
        )
    );

-- Participations INSERT Policy: Managers or Super Admin record attendance and participants
DROP POLICY IF EXISTS "Participations insert managers" ON public.training_participations;
CREATE POLICY "Participations insert managers" ON public.training_participations
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    );

-- Participations UPDATE Policy: Managers can verify completion and assign grades
DROP POLICY IF EXISTS "Participations update managers" ON public.training_participations;
CREATE POLICY "Participations update managers" ON public.training_participations
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    );

-- Participations UPDATE Policy: Attending employees can submit feedback and certificate upload
DROP POLICY IF EXISTS "Participations update own feedback" ON public.training_participations;
CREATE POLICY "Participations update own feedback" ON public.training_participations
    FOR UPDATE TO authenticated
    USING (
        employee_id = public.get_auth_employee_id()
    )
    WITH CHECK (
        employee_id = public.get_auth_employee_id()
    );


-- ----------------------------------------------------------------------------
-- 4. TASK MANAGEMENT AUTHORIZATION HARDENING (SEC-02)
-- ----------------------------------------------------------------------------

-- Restrict task creation to management roles assigning work down their hierarchy
DROP POLICY IF EXISTS "Tasks insert managers" ON public.assigned_tasks;
CREATE POLICY "Tasks insert managers" ON public.assigned_tasks
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR (
            -- Assigner must be authenticated as self and hold a managerial role
            assigned_by_id = public.get_auth_employee_id()
            AND public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            -- Assignee must be in direct reporting hierarchy or within manager's district/project scope
            AND (
                employee_id IN (
                    SELECT id FROM public.employees WHERE reporting_manager_id = public.get_auth_employee_id()
                )
                OR employee_id IN (
                    SELECT id FROM public.employees WHERE home_district_id = ANY(public.get_auth_user_district_ids())
                )
                OR employee_id IN (
                    SELECT ep.employee_id FROM public.employee_project_mappings ep
                    WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
                      AND ep.is_active = TRUE
                )
            )
        )
    );

-- Scoped Task SELECT Policy: Assignee, Assigner, Super Admin, or In-Scope Managers
DROP POLICY IF EXISTS "Tasks read own or assigner or admin" ON public.assigned_tasks;
CREATE POLICY "Tasks read own or assigner or admin" ON public.assigned_tasks
    FOR SELECT TO authenticated
    USING (
        employee_id = public.get_auth_employee_id()
        OR assigned_by_id = public.get_auth_employee_id()
        OR public.is_super_admin()
        OR public.is_mis_manager()
        OR (
            public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            AND (
                employee_id IN (
                    SELECT id FROM public.employees WHERE reporting_manager_id = public.get_auth_employee_id()
                )
                OR employee_id IN (
                    SELECT id FROM public.employees WHERE home_district_id = ANY(public.get_auth_user_district_ids())
                )
            )
        )
    );

-- Task UPDATE Policy: Assignee can update task progress/notes, Assigner/Admin can manage fully
DROP POLICY IF EXISTS "Tasks update assignee status or manager" ON public.assigned_tasks;
CREATE POLICY "Tasks update assignee status or manager" ON public.assigned_tasks
    FOR UPDATE TO authenticated
    USING (
        employee_id = public.get_auth_employee_id()
        OR assigned_by_id = public.get_auth_employee_id()
        OR public.is_super_admin()
    )
    WITH CHECK (
        employee_id = public.get_auth_employee_id()
        OR assigned_by_id = public.get_auth_employee_id()
        OR public.is_super_admin()
    );


-- ----------------------------------------------------------------------------
-- 5. EMPLOYEE DOCUMENT PRIVACY & UPLOAD GATING (SEC-05)
-- ----------------------------------------------------------------------------

-- 5.1 Enforce server-side restriction on employee document self-uploads:
-- Employees can ONLY upload KYC/credentials (IDENTITY_PROOF, ACADEMIC_CREDENTIAL, OTHER)
-- under TIER_2_INTERNAL or TIER_3_CONFIDENTIAL. Sensitive administrative documents
-- (APPOINTMENT_LETTER, CONTRACT, APPRAISAL_LETTER, EXIT_CLEARANCE, DISCIPLINARY)
-- can only be uploaded by Super Admin.
DROP POLICY IF EXISTS "Documents insert own or super admin" ON public.employee_documents;
CREATE POLICY "Documents insert own or super admin" ON public.employee_documents
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR (
            employee_id = public.get_auth_employee_id()
            AND uploaded_by_user_id = auth.uid()
            AND document_type IN ('IDENTITY_PROOF', 'ACADEMIC_CREDENTIAL', 'OTHER')
            AND classification_tier IN ('TIER_2_INTERNAL', 'TIER_3_CONFIDENTIAL')
        )
    );

-- 5.2 Read Policy: Document owner, Super Admin, or in-scope managers for Tier 1 & 2 operational documents
DROP POLICY IF EXISTS "Documents read own or super admin" ON public.employee_documents;
CREATE POLICY "Documents read own or managers in scope" ON public.employee_documents
    FOR SELECT TO authenticated
    USING (
        (employee_id = public.get_auth_employee_id() AND is_archived = FALSE)
        OR public.is_super_admin()
        OR (
            classification_tier IN ('TIER_1_PUBLIC', 'TIER_2_INTERNAL')
            AND is_archived = FALSE
            AND (
                employee_id IN (
                    SELECT id FROM public.employees WHERE reporting_manager_id = public.get_auth_employee_id()
                )
                OR employee_id IN (
                    SELECT id FROM public.employees WHERE home_district_id = ANY(public.get_auth_user_district_ids())
                )
            )
        )
    );


-- ----------------------------------------------------------------------------
-- 6. RECONCILIATION OF CANONICAL EXPENSE FIELD & CONSTRAINTS (DAT-01)
-- ----------------------------------------------------------------------------

-- Ensure total_expenses_claimed is the canonical column on tour_reports.
-- If total_claimed_expenses was created, copy any non-null data and drop the duplicate column.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
          AND table_name = 'tour_reports' 
          AND column_name = 'total_claimed_expenses'
    ) THEN
        UPDATE public.tour_reports
        SET total_expenses_claimed = COALESCE(total_claimed_expenses, total_expenses_claimed)
        WHERE total_claimed_expenses IS NOT NULL;

        ALTER TABLE public.tour_reports DROP COLUMN total_claimed_expenses CASCADE;
    END IF;
END $$;

-- Enforce non-negative expense constraint on canonical column
ALTER TABLE public.tour_reports DROP CONSTRAINT IF EXISTS chk_tour_reports_expenses;
ALTER TABLE public.tour_reports ADD CONSTRAINT chk_tour_reports_expenses
    CHECK (total_expenses_claimed >= 0);
