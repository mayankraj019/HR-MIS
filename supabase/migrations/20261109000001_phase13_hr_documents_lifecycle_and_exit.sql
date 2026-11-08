-- ============================================================================
-- Migration: 20261109000001_phase13_hr_documents_lifecycle_and_exit.sql
-- Description: Phase 13 - HR Documents Management, Employee Onboarding, Exit Management & Lifecycle Access Control
--
-- Implements:
-- 1. Private Supabase Storage Bucket ('hr-documents') & Granular storage.objects RLS Policies
-- 2. Employee HR Documents Master Table (employee_hr_documents) with versioning & archival
-- 3. Employee Onboarding Master & Checklist Tables (onboarding_cases, onboarding_checklist_items)
-- 4. Employee Exit Management & Clearance Items Tables (employee_exit_cases, exit_clearance_items)
-- 5. Employee Lifecycle Transitions Audit Trail (employee_lifecycle_transitions)
-- 6. RPC Functions for Explicit Account Activation and Deactivation
-- 7. Trigger Guards: Archival Immutability, Separation of Duties, Anti-Self-Clearance, Anti-Self-Completion
-- 8. Row Level Security (RLS) across All Tables enforcing 7-role hierarchy and project/geographic scopes
-- 9. System Audit Logging Triggers via public.fn_record_audit_log()
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. PRIVATE STORAGE BUCKET: hr-documents
-- ----------------------------------------------------------------------------

-- Ensure storage schema and tables exist in local environments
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

-- Insert private hr-documents bucket with 10 MB limit and allowed MIME types
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'hr-documents',
    'hr-documents',
    FALSE,
    10485760, -- 10 MB
    ARRAY[
        'application/pdf',
        'image/jpeg',
        'image/png',
        'image/webp',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ]
)
ON CONFLICT (id) DO UPDATE SET
    public = FALSE,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY[
        'application/pdf',
        'image/jpeg',
        'image/png',
        'image/webp',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ];

-- Enable RLS on storage.objects
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- Reconcile Storage Objects Select Policy so it is scoped to receipts and evidence_photos
DROP POLICY IF EXISTS "Storage objects select policy" ON storage.objects;
CREATE POLICY "Storage objects select policy" ON storage.objects
    FOR SELECT TO authenticated
    USING (
        bucket_id IN ('receipts', 'evidence_photos')
        AND (
            public.is_super_admin()
            OR public.is_mis_manager()
            OR public.get_auth_user_role() = 'STATE_MANAGER'
            OR name LIKE '%' || public.get_auth_employee_id() || '%'
            OR (
                public.get_auth_user_role() = 'DISTRICT_MANAGER'
                AND EXISTS (
                    SELECT 1 FROM public.employees e
                    WHERE e.home_district_id = ANY(public.get_auth_user_district_ids())
                      AND storage.objects.name LIKE '%' || e.id || '%'
                )
            )
            OR (
                public.get_auth_user_role() = 'BLOCK_MANAGER'
                AND EXISTS (
                    SELECT 1 FROM public.employees e
                    WHERE (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_block_id = ANY(public.get_auth_user_block_ids()))
                      AND storage.objects.name LIKE '%' || e.id || '%'
                )
            )
            OR (
                public.get_auth_user_role() = 'PROGRAMME_MANAGER'
                AND EXISTS (
                    SELECT 1 FROM public.employee_project_mappings ep
                    WHERE ep.project_id = ANY(public.get_auth_user_project_ids())
                      AND storage.objects.name LIKE '%' || ep.employee_id || '%'
                )
            )
        )
    );

-- Storage Objects Select Policy for hr-documents
DROP POLICY IF EXISTS "HR documents storage select policy" ON storage.objects;
CREATE POLICY "HR documents storage select policy" ON storage.objects
    FOR SELECT TO authenticated
    USING (
        bucket_id = 'hr-documents'
        AND (
            public.is_super_admin()
            OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
            OR (
                public.get_auth_user_role() = 'DISTRICT_MANAGER'
                AND EXISTS (
                    SELECT 1 FROM public.employees e
                    WHERE (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
                      AND storage.objects.name LIKE '%' || e.id || '%'
                )
            )
            OR (
                public.get_auth_user_role() = 'BLOCK_MANAGER'
                AND EXISTS (
                    SELECT 1 FROM public.employees e
                    WHERE (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_block_id = ANY(public.get_auth_user_block_ids()))
                      AND storage.objects.name LIKE '%' || e.id || '%'
                      AND storage.objects.name NOT LIKE '%/CONTRACT/%'
                      AND storage.objects.name NOT LIKE '%/APPRAISAL/%'
                )
            )
            OR (
                -- Employee can access non-confidential documents stored in their own folder
                storage.objects.name LIKE '%' || public.get_auth_employee_id() || '%'
                AND storage.objects.name NOT LIKE '%/CONTRACT/%'
                AND storage.objects.name NOT LIKE '%/APPRAISAL/%'
            )
        )
    );

-- Storage Objects Insert Policy for hr-documents
DROP POLICY IF EXISTS "HR documents storage insert policy" ON storage.objects;
CREATE POLICY "HR documents storage insert policy" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'hr-documents'
        AND (
            public.is_super_admin()
            OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
            OR (
                -- Employee can upload only self-service onboarding or certificate files into their own folder
                storage.objects.name LIKE '%' || public.get_auth_employee_id() || '%'
                AND storage.objects.name NOT LIKE '%/CONTRACT/%'
                AND storage.objects.name NOT LIKE '%/APPRAISAL/%'
                AND storage.objects.name NOT LIKE '%/EXIT_CLEARANCE/%'
            )
        )
    );

-- Storage Objects Update/Delete Policy for hr-documents (Privileged super admin only)
DROP POLICY IF EXISTS "HR documents storage manage policy" ON storage.objects;
CREATE POLICY "HR documents storage manage policy" ON storage.objects
    FOR ALL TO authenticated
    USING (
        bucket_id = 'hr-documents'
        AND public.is_super_admin()
    )
    WITH CHECK (
        bucket_id = 'hr-documents'
        AND public.is_super_admin()
    );

-- ----------------------------------------------------------------------------
-- 2. EMPLOYEE HR DOCUMENTS TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.employee_hr_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    document_category TEXT NOT NULL CHECK (
        document_category IN (
            'CONTRACT',
            'CERTIFICATE',
            'TRAINING_RECORD',
            'APPRAISAL',
            'ONBOARDING',
            'EXIT_CLEARANCE',
            'OTHER'
        )
    ),
    title TEXT NOT NULL CHECK (length(trim(title)) >= 3),
    description TEXT,
    storage_path TEXT NOT NULL UNIQUE,
    original_filename TEXT NOT NULL,
    file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760),
    mime_type TEXT NOT NULL CHECK (
        mime_type IN (
            'application/pdf',
            'image/jpeg',
            'image/png',
            'image/webp',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        )
    ),
    version_number INTEGER NOT NULL DEFAULT 1 CHECK (version_number >= 1),
    parent_document_id UUID REFERENCES public.employee_hr_documents(id) ON DELETE SET NULL,
    is_current_version BOOLEAN NOT NULL DEFAULT TRUE,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED', 'REPLACED')),
    expiry_date DATE,
    uploaded_by_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    archived_at TIMESTAMPTZ,
    archived_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    client_mutation_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE public.employee_hr_documents ENABLE ROW LEVEL SECURITY;

-- Updated At Trigger
DROP TRIGGER IF EXISTS trg_set_updated_at_employee_hr_documents ON public.employee_hr_documents;
CREATE TRIGGER trg_set_updated_at_employee_hr_documents
    BEFORE UPDATE ON public.employee_hr_documents
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

-- Indexes for employee_hr_documents
CREATE INDEX IF NOT EXISTS idx_employee_hr_docs_emp ON public.employee_hr_documents(employee_id, is_current_version, status);
CREATE INDEX IF NOT EXISTS idx_employee_hr_docs_cat ON public.employee_hr_documents(document_category, status);
CREATE INDEX IF NOT EXISTS idx_employee_hr_docs_parent ON public.employee_hr_documents(parent_document_id);
CREATE INDEX IF NOT EXISTS idx_employee_hr_docs_mutation ON public.employee_hr_documents(client_mutation_id) WHERE client_mutation_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 3. HR DOCUMENT GUARD TRIGGER
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_hr_document_guard()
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
        -- Prevent unauthorized upload of sensitive categories
        IF NEW.document_category IN ('CONTRACT', 'APPRAISAL') THEN
            IF NOT (v_is_super OR v_auth_role IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')) THEN
                RAISE EXCEPTION 'Unauthorized: Only authorized managers can upload contracts or appraisal documents'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        -- For ordinary employees, verify they can only upload documents for themselves
        IF v_auth_role = 'EMPLOYEE' AND NEW.employee_id != v_auth_emp_id THEN
            RAISE EXCEPTION 'Unauthorized: Employees cannot upload documents for other employees'
                USING ERRCODE = '42501';
        END IF;

        -- Ensure uploader attribution matches authenticated session
        IF v_auth_emp_id IS NOT NULL THEN
            NEW.uploaded_by_id := v_auth_emp_id;
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        -- Archival protection: once archived, document metadata and content cannot be modified
        IF OLD.status = 'ARCHIVED' AND NOT v_is_super THEN
            RAISE EXCEPTION 'Security Invariant Violation: Archived HR documents cannot be modified'
                USING ERRCODE = '42501';
        END IF;

        -- Immutability of core identifiers
        IF NEW.employee_id != OLD.employee_id THEN
            RAISE EXCEPTION 'Security Invariant Violation: Document employee association is immutable'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.document_category != OLD.document_category THEN
            RAISE EXCEPTION 'Security Invariant Violation: Document category is immutable once created'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.uploaded_by_id != OLD.uploaded_by_id THEN
            RAISE EXCEPTION 'Security Invariant Violation: Document uploader attribution is immutable'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.storage_path != OLD.storage_path THEN
            RAISE EXCEPTION 'Security Invariant Violation: Document storage path is immutable'
                USING ERRCODE = '42501';
        END IF;

        -- Handle archiving transition
        IF NEW.status = 'ARCHIVED' AND OLD.status != 'ARCHIVED' THEN
            IF NOT (v_is_super OR v_auth_role IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')) THEN
                RAISE EXCEPTION 'Unauthorized: Only authorized managers or super admin can archive documents'
                    USING ERRCODE = '42501';
            END IF;
            NEW.archived_at := COALESCE(NEW.archived_at, CURRENT_TIMESTAMP);
            NEW.archived_by_id := COALESCE(NEW.archived_by_id, v_auth_emp_id, OLD.uploaded_by_id);
            NEW.is_current_version := FALSE;
        END IF;

        -- Handle replacement transition
        IF NEW.status = 'REPLACED' THEN
            NEW.is_current_version := FALSE;
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF NOT v_is_super THEN
            RAISE EXCEPTION 'Security Invariant Violation: Physical deletion of HR documents is restricted to super admin'
                USING ERRCODE = '42501';
        END IF;
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_hr_document_guard ON public.employee_hr_documents;
CREATE TRIGGER trg_hr_document_guard
    BEFORE INSERT OR UPDATE OR DELETE ON public.employee_hr_documents
    FOR EACH ROW EXECUTE FUNCTION public.fn_hr_document_guard();

-- RLS Policies for employee_hr_documents
DROP POLICY IF EXISTS "HR documents select policy" ON public.employee_hr_documents;
CREATE POLICY "HR documents select policy" ON public.employee_hr_documents
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = employee_hr_documents.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND document_category NOT IN ('CONTRACT', 'APPRAISAL')
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = employee_hr_documents.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_block_id = ANY(public.get_auth_user_block_ids()))
            )
        )
        OR (
            employee_id = public.get_auth_employee_id()
            AND document_category NOT IN ('CONTRACT', 'APPRAISAL')
        )
    );

DROP POLICY IF EXISTS "HR documents insert policy" ON public.employee_hr_documents;
CREATE POLICY "HR documents insert policy" ON public.employee_hr_documents
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR (
            public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = employee_hr_documents.employee_id
                  AND (
                      public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
                      OR e.home_district_id = ANY(public.get_auth_user_district_ids())
                      OR e.reporting_manager_id = public.get_auth_employee_id()
                  )
            )
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND employee_id = public.get_auth_employee_id()
            AND document_category IN ('CERTIFICATE', 'OTHER', 'ONBOARDING')
        )
    );

DROP POLICY IF EXISTS "HR documents update policy" ON public.employee_hr_documents;
CREATE POLICY "HR documents update policy" ON public.employee_hr_documents
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR (
            public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = employee_hr_documents.employee_id
                  AND (
                      public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
                      OR e.home_district_id = ANY(public.get_auth_user_district_ids())
                      OR e.reporting_manager_id = public.get_auth_employee_id()
                  )
            )
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR (
            public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = employee_hr_documents.employee_id
                  AND (
                      public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
                      OR e.home_district_id = ANY(public.get_auth_user_district_ids())
                      OR e.reporting_manager_id = public.get_auth_employee_id()
                  )
            )
        )
    );

DROP POLICY IF EXISTS "HR documents delete policy" ON public.employee_hr_documents;
CREATE POLICY "HR documents delete policy" ON public.employee_hr_documents
    FOR DELETE TO authenticated
    USING (TRUE);

-- ----------------------------------------------------------------------------
-- 4. EMPLOYEE ONBOARDING TABLES
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.onboarding_cases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL UNIQUE REFERENCES public.employees(id) ON DELETE RESTRICT,
    status TEXT NOT NULL DEFAULT 'NOT_STARTED' CHECK (
        status IN ('NOT_STARTED', 'IN_PROGRESS', 'PENDING_REVIEW', 'COMPLETED', 'CANCELLED')
    ),
    joining_date DATE NOT NULL,
    designation TEXT NOT NULL,
    department TEXT,
    assigned_project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
    assigned_district_id UUID REFERENCES public.geographic_districts(id) ON DELETE SET NULL,
    assigned_block_id UUID REFERENCES public.geographic_blocks(id) ON DELETE SET NULL,
    reporting_manager_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    approved_role TEXT NOT NULL DEFAULT 'EMPLOYEE' CHECK (
        approved_role IN (
            'SUPER_ADMIN',
            'PROGRAMME_MANAGER',
            'STATE_MANAGER',
            'DISTRICT_MANAGER',
            'BLOCK_MANAGER',
            'MIS_MANAGER',
            'EMPLOYEE'
        )
    ),
    induction_completed BOOLEAN NOT NULL DEFAULT FALSE,
    induction_completed_at TIMESTAMPTZ,
    coordinator_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    notes TEXT,
    completed_at TIMESTAMPTZ,
    completed_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    client_mutation_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE public.onboarding_cases ENABLE ROW LEVEL SECURITY;

-- Updated At Trigger
DROP TRIGGER IF EXISTS trg_set_updated_at_onboarding_cases ON public.onboarding_cases;
CREATE TRIGGER trg_set_updated_at_onboarding_cases
    BEFORE UPDATE ON public.onboarding_cases
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

-- Indexes for onboarding_cases
CREATE INDEX IF NOT EXISTS idx_onboarding_cases_emp ON public.onboarding_cases(employee_id);
CREATE INDEX IF NOT EXISTS idx_onboarding_cases_status ON public.onboarding_cases(status);
CREATE INDEX IF NOT EXISTS idx_onboarding_cases_proj_geo ON public.onboarding_cases(assigned_project_id, assigned_district_id, assigned_block_id);
CREATE INDEX IF NOT EXISTS idx_onboarding_cases_mutation ON public.onboarding_cases(client_mutation_id) WHERE client_mutation_id IS NOT NULL;

-- Onboarding Checklist Items Table
CREATE TABLE IF NOT EXISTS public.onboarding_checklist_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    onboarding_case_id UUID NOT NULL REFERENCES public.onboarding_cases(id) ON DELETE CASCADE,
    item_code TEXT NOT NULL,
    title TEXT NOT NULL,
    is_mandatory BOOLEAN NOT NULL DEFAULT TRUE,
    is_completed BOOLEAN NOT NULL DEFAULT FALSE,
    completed_at TIMESTAMPTZ,
    completed_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (onboarding_case_id, item_code)
);

ALTER TABLE public.onboarding_checklist_items ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_onboarding_checklist_items ON public.onboarding_checklist_items;
CREATE TRIGGER trg_set_updated_at_onboarding_checklist_items
    BEFORE UPDATE ON public.onboarding_checklist_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

CREATE INDEX IF NOT EXISTS idx_onboarding_items_case ON public.onboarding_checklist_items(onboarding_case_id, is_completed);

-- ----------------------------------------------------------------------------
-- 5. ONBOARDING GUARDS & TRIGGERS
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_onboarding_lifecycle_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
    v_pending_mandatory_count INTEGER;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    IF TG_OP = 'INSERT' THEN
        -- Only authorized managers or super admin can initiate onboarding
        IF NOT (v_is_super OR v_auth_role IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')) THEN
            RAISE EXCEPTION 'Unauthorized: Insufficient privileges to initiate onboarding case'
                USING ERRCODE = '42501';
        END IF;
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        -- Prevent modification of completed cases without super admin
        IF OLD.status = 'COMPLETED' AND NOT v_is_super THEN
            RAISE EXCEPTION 'Security Invariant Violation: Completed onboarding case is immutable'
                USING ERRCODE = '42501';
        END IF;

        -- Anti-self-completion: Employee being onboarded cannot mark their own case completed
        IF NEW.status = 'COMPLETED' AND OLD.status != 'COMPLETED' THEN
            IF NEW.employee_id = v_auth_emp_id THEN
                RAISE EXCEPTION 'Security Invariant Violation: Employee cannot mark their own onboarding as completed'
                    USING ERRCODE = '42501';
            END IF;

            -- Verify manager or super admin authorization
            IF NOT (v_is_super OR v_auth_role IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')) THEN
                RAISE EXCEPTION 'Unauthorized: Only authorized managers can complete onboarding'
                    USING ERRCODE = '42501';
            END IF;

            -- Check mandatory checklist items completion
            SELECT count(*) INTO v_pending_mandatory_count
            FROM public.onboarding_checklist_items
            WHERE onboarding_case_id = NEW.id
              AND is_mandatory = TRUE
              AND is_completed = FALSE;

            IF v_pending_mandatory_count > 0 THEN
                RAISE EXCEPTION 'Business Rule Violation: Cannot complete onboarding with incomplete mandatory checklist items (% pending)', v_pending_mandatory_count
                    USING ERRCODE = '23514';
            END IF;

            NEW.completed_at := COALESCE(NEW.completed_at, CURRENT_TIMESTAMP);
            NEW.completed_by_id := COALESCE(NEW.completed_by_id, v_auth_emp_id);
        END IF;

        -- Employee cannot alter approved_role or reporting_manager_id
        IF (NEW.approved_role != OLD.approved_role OR NEW.reporting_manager_id IS DISTINCT FROM OLD.reporting_manager_id) THEN
            IF NOT (v_is_super OR v_auth_role IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')) THEN
                RAISE EXCEPTION 'Unauthorized: Role and reporting manager assignment requires executive HR authorization'
                    USING ERRCODE = '42501';
            END IF;
        END IF;

        -- Employee cannot update onboarding cases if not super/manager
        IF v_auth_role = 'EMPLOYEE' THEN
            RAISE EXCEPTION 'Unauthorized: Employees cannot modify onboarding cases'
                USING ERRCODE = '42501';
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF NOT v_is_super THEN
            RAISE EXCEPTION 'Unauthorized: Deletion of onboarding cases is restricted to super admin'
                USING ERRCODE = '42501';
        END IF;
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_onboarding_lifecycle_guard ON public.onboarding_cases;
CREATE TRIGGER trg_onboarding_lifecycle_guard
    BEFORE INSERT OR UPDATE OR DELETE ON public.onboarding_cases
    FOR EACH ROW EXECUTE FUNCTION public.fn_onboarding_lifecycle_guard();

-- Onboarding Checklist Item Guard
CREATE OR REPLACE FUNCTION public.fn_onboarding_checklist_item_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
    v_case_emp_id UUID;
    v_case_status TEXT;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    SELECT employee_id, status INTO v_case_emp_id, v_case_status
    FROM public.onboarding_cases
    WHERE id = COALESCE(NEW.onboarding_case_id, OLD.onboarding_case_id);

    -- Check parent case status
    IF v_case_status = 'COMPLETED' AND NOT v_is_super THEN
        RAISE EXCEPTION 'Security Invariant Violation: Checklist items cannot be modified when onboarding case is completed'
            USING ERRCODE = '42501';
    END IF;

    -- Anti-self-signoff: Employee cannot sign off their own checklist items
    IF (TG_OP IN ('INSERT', 'UPDATE')) AND NEW.is_completed = TRUE THEN
        IF v_case_emp_id = v_auth_emp_id OR (NEW.completed_by_id = v_case_emp_id) THEN
            RAISE EXCEPTION 'Security Invariant Violation: Employee cannot sign off their own onboarding checklist items'
                USING ERRCODE = '42501';
        END IF;

        NEW.completed_at := COALESCE(NEW.completed_at, CURRENT_TIMESTAMP);
        NEW.completed_by_id := COALESCE(NEW.completed_by_id, v_auth_emp_id);
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_onboarding_checklist_item_guard ON public.onboarding_checklist_items;
CREATE TRIGGER trg_onboarding_checklist_item_guard
    BEFORE INSERT OR UPDATE ON public.onboarding_checklist_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_onboarding_checklist_item_guard();

-- RLS Policies for Onboarding Cases
DROP POLICY IF EXISTS "Onboarding cases select policy" ON public.onboarding_cases;
CREATE POLICY "Onboarding cases select policy" ON public.onboarding_cases
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (assigned_district_id = ANY(public.get_auth_user_district_ids()) OR reporting_manager_id = public.get_auth_employee_id())
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND (assigned_block_id = ANY(public.get_auth_user_block_ids()) OR reporting_manager_id = public.get_auth_employee_id())
        )
        OR employee_id = public.get_auth_employee_id()
    );

DROP POLICY IF EXISTS "Onboarding cases insert policy" ON public.onboarding_cases;
CREATE POLICY "Onboarding cases insert policy" ON public.onboarding_cases
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    );

DROP POLICY IF EXISTS "Onboarding cases update policy" ON public.onboarding_cases;
CREATE POLICY "Onboarding cases update policy" ON public.onboarding_cases
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    );

DROP POLICY IF EXISTS "Onboarding cases delete policy" ON public.onboarding_cases;
CREATE POLICY "Onboarding cases delete policy" ON public.onboarding_cases
    FOR DELETE TO authenticated
    USING (public.is_super_admin());

-- RLS Policies for Onboarding Checklist Items
DROP POLICY IF EXISTS "Onboarding checklist items select policy" ON public.onboarding_checklist_items;
CREATE POLICY "Onboarding checklist items select policy" ON public.onboarding_checklist_items
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.onboarding_cases c
            WHERE c.id = onboarding_checklist_items.onboarding_case_id
              AND (
                  public.is_super_admin()
                  OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
                  OR (
                      public.get_auth_user_role() = 'DISTRICT_MANAGER'
                      AND (c.assigned_district_id = ANY(public.get_auth_user_district_ids()) OR c.reporting_manager_id = public.get_auth_employee_id())
                  )
                  OR (
                      public.get_auth_user_role() = 'BLOCK_MANAGER'
                      AND (c.assigned_block_id = ANY(public.get_auth_user_block_ids()) OR c.reporting_manager_id = public.get_auth_employee_id())
                  )
                  OR c.employee_id = public.get_auth_employee_id()
              )
        )
    );

DROP POLICY IF EXISTS "Onboarding checklist items insert policy" ON public.onboarding_checklist_items;
CREATE POLICY "Onboarding checklist items insert policy" ON public.onboarding_checklist_items
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    );

DROP POLICY IF EXISTS "Onboarding checklist items update policy" ON public.onboarding_checklist_items;
CREATE POLICY "Onboarding checklist items update policy" ON public.onboarding_checklist_items
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
        OR EXISTS (
            SELECT 1 FROM public.onboarding_cases c
            WHERE c.id = onboarding_checklist_items.onboarding_case_id
              AND c.employee_id = public.get_auth_employee_id()
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
        OR EXISTS (
            SELECT 1 FROM public.onboarding_cases c
            WHERE c.id = onboarding_checklist_items.onboarding_case_id
              AND c.employee_id = public.get_auth_employee_id()
        )
    );

DROP POLICY IF EXISTS "Onboarding checklist items delete policy" ON public.onboarding_checklist_items;
CREATE POLICY "Onboarding checklist items delete policy" ON public.onboarding_checklist_items
    FOR DELETE TO authenticated
    USING (public.is_super_admin());

-- ----------------------------------------------------------------------------
-- 6. EMPLOYEE EXIT MANAGEMENT TABLES
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.employee_exit_cases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL UNIQUE REFERENCES public.employees(id) ON DELETE RESTRICT,
    status TEXT NOT NULL DEFAULT 'INITIATED' CHECK (
        status IN ('INITIATED', 'IN_PROGRESS', 'PENDING_CLEARANCE', 'PENDING_REVIEW', 'COMPLETED', 'CANCELLED')
    ),
    resignation_date DATE NOT NULL,
    last_working_day DATE NOT NULL,
    notice_period_days INTEGER DEFAULT 30 CHECK (notice_period_days >= 0),
    exit_reason TEXT,
    handover_completed BOOLEAN NOT NULL DEFAULT FALSE,
    asset_return_completed BOOLEAN NOT NULL DEFAULT FALSE,
    exit_interview_completed BOOLEAN NOT NULL DEFAULT FALSE,
    department_clearance BOOLEAN NOT NULL DEFAULT FALSE,
    finance_clearance BOOLEAN NOT NULL DEFAULT FALSE,
    admin_clearance BOOLEAN NOT NULL DEFAULT FALSE,
    clearance_notes TEXT,
    initiated_by_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    completed_at TIMESTAMPTZ,
    completed_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    client_mutation_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_exit_last_working_day CHECK (last_working_day >= resignation_date)
);

ALTER TABLE public.employee_exit_cases ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_employee_exit_cases ON public.employee_exit_cases;
CREATE TRIGGER trg_set_updated_at_employee_exit_cases
    BEFORE UPDATE ON public.employee_exit_cases
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

CREATE INDEX IF NOT EXISTS idx_exit_cases_emp ON public.employee_exit_cases(employee_id);
CREATE INDEX IF NOT EXISTS idx_exit_cases_status ON public.employee_exit_cases(status);
CREATE INDEX IF NOT EXISTS idx_exit_cases_mutation ON public.employee_exit_cases(client_mutation_id) WHERE client_mutation_id IS NOT NULL;

-- Exit Clearance Items Table
CREATE TABLE IF NOT EXISTS public.exit_clearance_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    exit_case_id UUID NOT NULL REFERENCES public.employee_exit_cases(id) ON DELETE CASCADE,
    department TEXT NOT NULL CHECK (department IN ('DEPARTMENT', 'FINANCE', 'ADMINISTRATION')),
    item_description TEXT NOT NULL CHECK (length(trim(item_description)) >= 3),
    is_cleared BOOLEAN NOT NULL DEFAULT FALSE,
    cleared_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    cleared_at TIMESTAMPTZ,
    remarks TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE public.exit_clearance_items ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_exit_clearance_items ON public.exit_clearance_items;
CREATE TRIGGER trg_set_updated_at_exit_clearance_items
    BEFORE UPDATE ON public.exit_clearance_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

CREATE INDEX IF NOT EXISTS idx_exit_items_case ON public.exit_clearance_items(exit_case_id, department, is_cleared);

-- ----------------------------------------------------------------------------
-- 7. EXIT GUARDS & TRIGGERS
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_exit_clearance_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
    v_uncleared_items_count INTEGER;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    IF TG_OP = 'INSERT' THEN
        -- Exiting employee can initiate exit for themselves; managers can initiate for subordinates
        IF v_auth_role = 'EMPLOYEE' THEN
            IF NEW.employee_id != v_auth_emp_id THEN
                RAISE EXCEPTION 'Unauthorized: Employees can only initiate their own resignation'
                    USING ERRCODE = '42501';
            END IF;
            NEW.status := 'INITIATED';
        END IF;
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        -- Immutability on completed cases
        IF OLD.status = 'COMPLETED' AND NOT v_is_super THEN
            RAISE EXCEPTION 'Security Invariant Violation: Completed exit case is immutable'
                USING ERRCODE = '42501';
        END IF;

        -- Anti-self-completion: Exiting employee cannot mark their own exit case as completed
        IF NEW.status = 'COMPLETED' AND OLD.status != 'COMPLETED' THEN
            IF NEW.employee_id = v_auth_emp_id THEN
                RAISE EXCEPTION 'Security Invariant Violation: Exiting employee cannot mark their own exit case as completed'
                    USING ERRCODE = '42501';
            END IF;

            -- Authorized roles only
            IF NOT (v_is_super OR v_auth_role IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')) THEN
                RAISE EXCEPTION 'Unauthorized: Only authorized managers can complete exit cases'
                    USING ERRCODE = '42501';
            END IF;

            -- Check departmental, finance, and admin clearance flags
            IF NOT (NEW.department_clearance AND NEW.finance_clearance AND NEW.admin_clearance AND NEW.handover_completed AND NEW.asset_return_completed) THEN
                RAISE EXCEPTION 'Business Rule Violation: All clearances (Department, Finance, Administration) and asset returns must be completed before exit completion'
                    USING ERRCODE = '23514';
            END IF;

            -- Check itemized clearance items
            SELECT count(*) INTO v_uncleared_items_count
            FROM public.exit_clearance_items
            WHERE exit_case_id = NEW.id
              AND is_cleared = FALSE;

            IF v_uncleared_items_count > 0 THEN
                RAISE EXCEPTION 'Business Rule Violation: Cannot complete exit case with uncleared clearance items (% pending)', v_uncleared_items_count
                    USING ERRCODE = '23514';
            END IF;

            NEW.completed_at := COALESCE(NEW.completed_at, CURRENT_TIMESTAMP);
            NEW.completed_by_id := COALESCE(NEW.completed_by_id, v_auth_emp_id);
        END IF;

        -- Exiting employee cannot modify clearance flags or completion status
        IF v_auth_role = 'EMPLOYEE' AND (
            NEW.department_clearance != OLD.department_clearance OR
            NEW.finance_clearance != OLD.finance_clearance OR
            NEW.admin_clearance != OLD.admin_clearance OR
            NEW.handover_completed != OLD.handover_completed OR
            NEW.asset_return_completed != OLD.asset_return_completed OR
            NEW.status IN ('COMPLETED', 'PENDING_CLEARANCE')
        ) THEN
            RAISE EXCEPTION 'Unauthorized: Exiting employees cannot update clearance or completion fields'
                USING ERRCODE = '42501';
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF NOT v_is_super THEN
            RAISE EXCEPTION 'Unauthorized: Deletion of exit cases is restricted to super admin'
                USING ERRCODE = '42501';
        END IF;
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_exit_clearance_guard ON public.employee_exit_cases;
CREATE TRIGGER trg_exit_clearance_guard
    BEFORE INSERT OR UPDATE OR DELETE ON public.employee_exit_cases
    FOR EACH ROW EXECUTE FUNCTION public.fn_exit_clearance_guard();

-- Exit Clearance Item Guard
CREATE OR REPLACE FUNCTION public.fn_exit_clearance_item_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
    v_exit_emp_id UUID;
    v_exit_status TEXT;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    SELECT employee_id, status INTO v_exit_emp_id, v_exit_status
    FROM public.employee_exit_cases
    WHERE id = COALESCE(NEW.exit_case_id, OLD.exit_case_id);

    IF v_exit_status = 'COMPLETED' AND NOT v_is_super THEN
        RAISE EXCEPTION 'Security Invariant Violation: Clearance items cannot be modified when exit case is completed'
            USING ERRCODE = '42501';
    END IF;

    -- Anti-self-clearance: Exiting employee cannot sign off their own clearance item
    IF (TG_OP IN ('INSERT', 'UPDATE')) AND NEW.is_cleared = TRUE THEN
        IF v_exit_emp_id = v_auth_emp_id OR NEW.cleared_by_id = v_exit_emp_id THEN
            RAISE EXCEPTION 'Security Invariant Violation: Exiting employee cannot clear their own exit clearance item'
                USING ERRCODE = '42501';
        END IF;

        NEW.cleared_at := COALESCE(NEW.cleared_at, CURRENT_TIMESTAMP);
        NEW.cleared_by_id := COALESCE(NEW.cleared_by_id, v_auth_emp_id);
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_exit_clearance_item_guard ON public.exit_clearance_items;
CREATE TRIGGER trg_exit_clearance_item_guard
    BEFORE INSERT OR UPDATE ON public.exit_clearance_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_exit_clearance_item_guard();

-- RLS Policies for Exit Cases
DROP POLICY IF EXISTS "Exit cases select policy" ON public.employee_exit_cases;
CREATE POLICY "Exit cases select policy" ON public.employee_exit_cases
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = employee_exit_cases.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND EXISTS (
                SELECT 1 FROM public.employees e
                WHERE e.id = employee_exit_cases.employee_id
                  AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_block_id = ANY(public.get_auth_user_block_ids()))
            )
        )
        OR employee_id = public.get_auth_employee_id()
    );

DROP POLICY IF EXISTS "Exit cases insert policy" ON public.employee_exit_cases;
CREATE POLICY "Exit cases insert policy" ON public.employee_exit_cases
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND employee_id = public.get_auth_employee_id()
        )
    );

DROP POLICY IF EXISTS "Exit cases update policy" ON public.employee_exit_cases;
CREATE POLICY "Exit cases update policy" ON public.employee_exit_cases
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND employee_id = public.get_auth_employee_id()
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND employee_id = public.get_auth_employee_id()
        )
    );

DROP POLICY IF EXISTS "Exit cases delete policy" ON public.employee_exit_cases;
CREATE POLICY "Exit cases delete policy" ON public.employee_exit_cases
    FOR DELETE TO authenticated
    USING (public.is_super_admin());

-- RLS Policies for Exit Clearance Items
DROP POLICY IF EXISTS "Exit clearance items select policy" ON public.exit_clearance_items;
CREATE POLICY "Exit clearance items select policy" ON public.exit_clearance_items
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.employee_exit_cases ec
            WHERE ec.id = exit_clearance_items.exit_case_id
              AND (
                  public.is_super_admin()
                  OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
                  OR (
                      public.get_auth_user_role() = 'DISTRICT_MANAGER'
                      AND EXISTS (
                          SELECT 1 FROM public.employees e
                          WHERE e.id = ec.employee_id
                            AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_district_id = ANY(public.get_auth_user_district_ids()))
                      )
                  )
                  OR (
                      public.get_auth_user_role() = 'BLOCK_MANAGER'
                      AND EXISTS (
                          SELECT 1 FROM public.employees e
                          WHERE e.id = ec.employee_id
                            AND (e.reporting_manager_id = public.get_auth_employee_id() OR e.home_block_id = ANY(public.get_auth_user_block_ids()))
                      )
                  )
                  OR ec.employee_id = public.get_auth_employee_id()
              )
        )
    );

DROP POLICY IF EXISTS "Exit clearance items insert policy" ON public.exit_clearance_items;
CREATE POLICY "Exit clearance items insert policy" ON public.exit_clearance_items
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
        OR EXISTS (
            SELECT 1 FROM public.employee_exit_cases ec
            WHERE ec.id = exit_clearance_items.exit_case_id
              AND ec.employee_id = public.get_auth_employee_id()
              AND exit_clearance_items.is_cleared = FALSE
        )
    );

DROP POLICY IF EXISTS "Exit clearance items update policy" ON public.exit_clearance_items;
CREATE POLICY "Exit clearance items update policy" ON public.exit_clearance_items
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
        OR EXISTS (
            SELECT 1 FROM public.employee_exit_cases ec
            WHERE ec.id = exit_clearance_items.exit_case_id
              AND ec.employee_id = public.get_auth_employee_id()
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
        OR EXISTS (
            SELECT 1 FROM public.employee_exit_cases ec
            WHERE ec.id = exit_clearance_items.exit_case_id
              AND ec.employee_id = public.get_auth_employee_id()
        )
    );

DROP POLICY IF EXISTS "Exit clearance items delete policy" ON public.exit_clearance_items;
CREATE POLICY "Exit clearance items delete policy" ON public.exit_clearance_items
    FOR DELETE TO authenticated
    USING (public.is_super_admin());

-- ----------------------------------------------------------------------------
-- 8. EMPLOYEE LIFECYCLE TRANSITIONS & ACCESS CONTROL
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.employee_lifecycle_transitions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    transition_type TEXT NOT NULL CHECK (
        transition_type IN (
            'ONBOARDING_INITIATED',
            'ROLE_ASSIGNED',
            'ACCOUNT_ACTIVATED',
            'EXIT_INITIATED',
            'ACCOUNT_DEACTIVATED',
            'ACCOUNT_SUSPENDED',
            'STATUS_CHANGED'
        )
    ),
    previous_status TEXT,
    new_status TEXT NOT NULL,
    reason TEXT,
    performed_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE public.employee_lifecycle_transitions ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_lifecycle_emp ON public.employee_lifecycle_transitions(employee_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_lifecycle_type ON public.employee_lifecycle_transitions(transition_type);

-- Append-only Immutability Guard on Lifecycle Transitions
CREATE OR REPLACE FUNCTION public.fn_lifecycle_transition_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RAISE EXCEPTION 'Security Invariant Violation: Employee lifecycle transitions are append-only audit records and cannot be modified or deleted'
        USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_lifecycle_transition_immutability ON public.employee_lifecycle_transitions;
CREATE TRIGGER trg_lifecycle_transition_immutability
    BEFORE UPDATE OR DELETE ON public.employee_lifecycle_transitions
    FOR EACH ROW EXECUTE FUNCTION public.fn_lifecycle_transition_immutability();

-- RLS for Lifecycle Transitions
DROP POLICY IF EXISTS "Lifecycle transitions select policy" ON public.employee_lifecycle_transitions;
CREATE POLICY "Lifecycle transitions select policy" ON public.employee_lifecycle_transitions
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
        OR employee_id = public.get_auth_employee_id()
    );

DROP POLICY IF EXISTS "Lifecycle transitions insert policy" ON public.employee_lifecycle_transitions;
CREATE POLICY "Lifecycle transitions insert policy" ON public.employee_lifecycle_transitions
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER')
    );

-- ----------------------------------------------------------------------------
-- 9. RPC FUNCTIONS: ACCOUNT ACTIVATION & DEACTIVATION
-- ----------------------------------------------------------------------------

-- Deactivate employee account function
CREATE OR REPLACE FUNCTION public.fn_deactivate_employee_account(
    p_employee_id UUID,
    p_reason TEXT DEFAULT 'Exit clearance complete or account deactivation'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_role TEXT;
    v_auth_emp_id UUID;
    v_prev_active BOOLEAN;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_role := public.get_auth_user_role();
    v_auth_emp_id := public.get_auth_employee_id();

    -- Authorization check: Super Admin authorization required for account deactivation
    IF NOT v_is_super THEN
        RAISE EXCEPTION 'Unauthorized: Only SUPER_ADMIN can deactivate employee accounts'
            USING ERRCODE = '42501';
    END IF;

    -- Fetch existing status
    SELECT is_active INTO v_prev_active
    FROM public.employees
    WHERE id = p_employee_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Employee record not found' USING ERRCODE = 'P0002';
    END IF;

    -- Deactivate employee
    UPDATE public.employees
    SET is_active = FALSE,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = p_employee_id;

    -- Record lifecycle transition
    INSERT INTO public.employee_lifecycle_transitions (
        employee_id,
        transition_type,
        previous_status,
        new_status,
        reason,
        performed_by_id
    ) VALUES (
        p_employee_id,
        'ACCOUNT_DEACTIVATED',
        CASE WHEN v_prev_active THEN 'ACTIVE' ELSE 'INACTIVE' END,
        'INACTIVE',
        p_reason,
        v_auth_emp_id
    );

    RETURN jsonb_build_object(
        'success', TRUE,
        'employee_id', p_employee_id,
        'is_active', FALSE,
        'reason', p_reason
    );
END;
$$;

-- Activate employee account function
CREATE OR REPLACE FUNCTION public.fn_activate_employee_account(
    p_employee_id UUID,
    p_reason TEXT DEFAULT 'Onboarding verified and account authorized'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_super BOOLEAN;
    v_auth_emp_id UUID;
    v_prev_active BOOLEAN;
BEGIN
    v_is_super := public.is_super_admin();
    v_auth_emp_id := public.get_auth_employee_id();

    IF NOT v_is_super THEN
        RAISE EXCEPTION 'Unauthorized: Only SUPER_ADMIN can activate employee accounts'
            USING ERRCODE = '42501';
    END IF;

    SELECT is_active INTO v_prev_active
    FROM public.employees
    WHERE id = p_employee_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Employee record not found' USING ERRCODE = 'P0002';
    END IF;

    UPDATE public.employees
    SET is_active = TRUE,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = p_employee_id;

    INSERT INTO public.employee_lifecycle_transitions (
        employee_id,
        transition_type,
        previous_status,
        new_status,
        reason,
        performed_by_id
    ) VALUES (
        p_employee_id,
        'ACCOUNT_ACTIVATED',
        CASE WHEN v_prev_active THEN 'ACTIVE' ELSE 'INACTIVE' END,
        'ACTIVE',
        p_reason,
        v_auth_emp_id
    );

    RETURN jsonb_build_object(
        'success', TRUE,
        'employee_id', p_employee_id,
        'is_active', TRUE,
        'reason', p_reason
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 10. AUDIT LOGGING TRIGGERS (fn_record_audit_log)
-- ----------------------------------------------------------------------------

DROP TRIGGER IF EXISTS trg_audit_employee_hr_documents ON public.employee_hr_documents;
CREATE TRIGGER trg_audit_employee_hr_documents
    AFTER INSERT OR UPDATE OR DELETE ON public.employee_hr_documents
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_onboarding_cases ON public.onboarding_cases;
CREATE TRIGGER trg_audit_onboarding_cases
    AFTER INSERT OR UPDATE OR DELETE ON public.onboarding_cases
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_onboarding_checklist_items ON public.onboarding_checklist_items;
CREATE TRIGGER trg_audit_onboarding_checklist_items
    AFTER INSERT OR UPDATE OR DELETE ON public.onboarding_checklist_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_employee_exit_cases ON public.employee_exit_cases;
CREATE TRIGGER trg_audit_employee_exit_cases
    AFTER INSERT OR UPDATE OR DELETE ON public.employee_exit_cases
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_exit_clearance_items ON public.exit_clearance_items;
CREATE TRIGGER trg_audit_exit_clearance_items
    AFTER INSERT OR UPDATE OR DELETE ON public.exit_clearance_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_employee_lifecycle_transitions ON public.employee_lifecycle_transitions;
CREATE TRIGGER trg_audit_employee_lifecycle_transitions
    AFTER INSERT OR UPDATE OR DELETE ON public.employee_lifecycle_transitions
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

-- ----------------------------------------------------------------------------
-- 11. ROLE GRANTS
-- ----------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.employee_hr_documents TO authenticated;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.onboarding_cases TO authenticated;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.onboarding_checklist_items TO authenticated;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.employee_exit_cases TO authenticated;
        GRANT SELECT, INSERT, UPDATE, DELETE ON public.exit_clearance_items TO authenticated;
        GRANT SELECT, INSERT ON public.employee_lifecycle_transitions TO authenticated;
        GRANT EXECUTE ON FUNCTION public.fn_deactivate_employee_account(UUID, TEXT) TO authenticated;
        GRANT EXECUTE ON FUNCTION public.fn_activate_employee_account(UUID, TEXT) TO authenticated;
    END IF;
END $$;
