-- ============================================================================
-- Enterprise HR MIS: Phase 2 Data Foundation Integrity & Audit Hardening
-- Project: Swayamshree Project (SSP 2.0) - BAIF Livelihoods (Gujarat)
-- Target: PostgreSQL 16+ on Supabase Managed Engine
-- File: supabase/migrations/20261024000006_data_foundation_integrity_and_audit_hardening.sql
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. AUTOMATIC UPDATED_AT TIMESTAMP TRIGGER FUNCTION
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. CORE TABLE CONVENTIONS & ADDITIVE SCHEMA EXPANSION
-- ----------------------------------------------------------------------------

-- 2.1 Employees Table Enhancements
ALTER TABLE employees ADD COLUMN IF NOT EXISTS department TEXT;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS joining_date DATE;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS base_location TEXT;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS emergency_contact_name TEXT;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS emergency_contact_phone TEXT;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS blood_group TEXT;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMPTZ;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS deactivated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

DROP TRIGGER IF EXISTS trg_set_updated_at_employees ON employees;
CREATE TRIGGER trg_set_updated_at_employees
    BEFORE UPDATE ON employees
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- 2.2 Geography & Master Table Timestamps
ALTER TABLE geographic_districts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE geographic_blocks ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE geographic_villages ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

DROP TRIGGER IF EXISTS trg_set_updated_at_projects ON projects;
CREATE TRIGGER trg_set_updated_at_projects
    BEFORE UPDATE ON projects
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- 2.3 Mappings Table Enhancements
ALTER TABLE employee_project_mappings ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE employee_project_mappings ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE employee_project_mappings ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE employee_project_mappings ADD COLUMN IF NOT EXISTS assigned_by_id UUID REFERENCES employees(id) ON DELETE SET NULL;

ALTER TABLE employee_geography_mappings ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE employee_geography_mappings ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE employee_geography_mappings ADD COLUMN IF NOT EXISTS assigned_by_id UUID REFERENCES employees(id) ON DELETE SET NULL;

-- 2.4 Attendance Records Enhancements & Physical Constraints
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS check_out_time TIMESTAMPTZ;
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS total_hours NUMERIC(4,2);
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS is_regularised BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS regularised_by_id UUID REFERENCES employees(id) ON DELETE SET NULL;
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS regularised_at TIMESTAMPTZ;
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS regularisation_reason TEXT;
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE attendance_records DROP CONSTRAINT IF EXISTS chk_attendance_checkout_after_checkin;
ALTER TABLE attendance_records ADD CONSTRAINT chk_attendance_checkout_after_checkin
    CHECK (check_out_time IS NULL OR check_out_time >= check_in_time);

ALTER TABLE attendance_records DROP CONSTRAINT IF EXISTS chk_attendance_total_hours;
ALTER TABLE attendance_records ADD CONSTRAINT chk_attendance_total_hours
    CHECK (total_hours IS NULL OR (total_hours >= 0 AND total_hours <= 24.0));

ALTER TABLE attendance_records DROP CONSTRAINT IF EXISTS chk_attendance_coordinates;
ALTER TABLE attendance_records ADD CONSTRAINT chk_attendance_coordinates
    CHECK (latitude BETWEEN -90.0 AND 90.0 AND longitude BETWEEN -180.0 AND 180.0 AND accuracy_radius_meters >= 0);

DROP TRIGGER IF EXISTS trg_set_updated_at_attendance ON attendance_records;
CREATE TRIGGER trg_set_updated_at_attendance
    BEFORE UPDATE ON attendance_records
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- 2.5 Field Visits Enhancements
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'SUBMITTED';
ALTER TABLE field_visits DROP CONSTRAINT IF EXISTS chk_field_visits_approval_status;
ALTER TABLE field_visits ADD CONSTRAINT chk_field_visits_approval_status
    CHECK (approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED'));

ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS reviewed_by_id UUID REFERENCES employees(id) ON DELETE SET NULL;
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS review_remarks TEXT;
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS archived_by_id UUID REFERENCES employees(id) ON DELETE SET NULL;
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE field_visits ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

DROP TRIGGER IF EXISTS trg_set_updated_at_field_visits ON field_visits;
CREATE TRIGGER trg_set_updated_at_field_visits
    BEFORE UPDATE ON field_visits
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- 2.6 Daily Activities Enhancements
ALTER TABLE daily_activities ADD COLUMN IF NOT EXISTS is_late_submission BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE daily_activities ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'SUBMITTED';
ALTER TABLE daily_activities DROP CONSTRAINT IF EXISTS chk_daily_activities_approval_status;
ALTER TABLE daily_activities ADD CONSTRAINT chk_daily_activities_approval_status
    CHECK (approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED'));

ALTER TABLE daily_activities ADD COLUMN IF NOT EXISTS reviewed_by_id UUID REFERENCES employees(id) ON DELETE SET NULL;
ALTER TABLE daily_activities ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE daily_activities ADD COLUMN IF NOT EXISTS review_remarks TEXT;
ALTER TABLE daily_activities ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE daily_activities ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE daily_activities ADD COLUMN IF NOT EXISTS archived_by_id UUID REFERENCES employees(id) ON DELETE SET NULL;
ALTER TABLE daily_activities ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE daily_activities ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE daily_activities DROP CONSTRAINT IF EXISTS chk_daily_activities_duration;
ALTER TABLE daily_activities ADD CONSTRAINT chk_daily_activities_duration
    CHECK (duration_hours > 0 AND duration_hours <= 24.0);

DROP TRIGGER IF EXISTS trg_set_updated_at_daily_activities ON daily_activities;
CREATE TRIGGER trg_set_updated_at_daily_activities
    BEFORE UPDATE ON daily_activities
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- 2.7 Tour Plans Enhancements
ALTER TABLE tour_plans ADD COLUMN IF NOT EXISTS project_id UUID REFERENCES projects(id) ON DELETE RESTRICT;
ALTER TABLE tour_plans ADD COLUMN IF NOT EXISTS estimated_budget NUMERIC(10,2) NOT NULL DEFAULT 0.00;
ALTER TABLE tour_plans DROP CONSTRAINT IF EXISTS chk_tour_plans_budget;
ALTER TABLE tour_plans ADD CONSTRAINT chk_tour_plans_budget CHECK (estimated_budget >= 0);

ALTER TABLE tour_plans DROP CONSTRAINT IF EXISTS chk_tour_plans_dates;
ALTER TABLE tour_plans ADD CONSTRAINT chk_tour_plans_dates CHECK (start_date <= end_date);

ALTER TABLE tour_plans ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE tour_plans ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE tour_plans ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

DROP TRIGGER IF EXISTS trg_set_updated_at_tour_plans ON tour_plans;
CREATE TRIGGER trg_set_updated_at_tour_plans
    BEFORE UPDATE ON tour_plans
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- 2.8 Tour Reports Enhancements
ALTER TABLE tour_reports ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'SUBMITTED';
ALTER TABLE tour_reports DROP CONSTRAINT IF EXISTS chk_tour_reports_approval_status;
ALTER TABLE tour_reports ADD CONSTRAINT chk_tour_reports_approval_status
    CHECK (approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED'));

ALTER TABLE tour_reports ADD COLUMN IF NOT EXISTS approved_by_id UUID REFERENCES employees(id) ON DELETE SET NULL;
ALTER TABLE tour_reports ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE tour_reports ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
ALTER TABLE tour_reports ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE tour_reports ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE tour_reports DROP CONSTRAINT IF EXISTS chk_tour_reports_expenses;
ALTER TABLE tour_reports ADD CONSTRAINT chk_tour_reports_expenses CHECK (total_expenses_claimed >= 0);

DROP TRIGGER IF EXISTS trg_set_updated_at_tour_reports ON tour_reports;
CREATE TRIGGER trg_set_updated_at_tour_reports
    BEFORE UPDATE ON tour_reports
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- 2.9 Leave Master & Requests Enhancements
ALTER TABLE leave_types ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE leave_types ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE leave_types ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE leave_requests ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE leave_requests ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE leave_requests ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE leave_requests DROP CONSTRAINT IF EXISTS chk_leave_requests_dates;
ALTER TABLE leave_requests ADD CONSTRAINT chk_leave_requests_dates CHECK (start_date <= end_date AND total_days > 0);

DROP TRIGGER IF EXISTS trg_set_updated_at_leave_requests ON leave_requests;
CREATE TRIGGER trg_set_updated_at_leave_requests
    BEFORE UPDATE ON leave_requests
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- 2.10 Leave Ledger Balance & Integrity
ALTER TABLE leave_ledger ADD COLUMN IF NOT EXISTS balance_after NUMERIC(5,2);
ALTER TABLE leave_ledger ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE leave_ledger DROP CONSTRAINT IF EXISTS chk_leave_ledger_days_nonzero;
ALTER TABLE leave_ledger ADD CONSTRAINT chk_leave_ledger_days_nonzero CHECK (days != 0);

ALTER TABLE leave_ledger DROP CONSTRAINT IF EXISTS chk_leave_ledger_balance_nonnegative;
ALTER TABLE leave_ledger ADD CONSTRAINT chk_leave_ledger_balance_nonnegative
    CHECK (balance_after IS NULL OR balance_after >= 0);

-- ----------------------------------------------------------------------------
-- 3. MISSING MODULE TABLES (FOUNDATIONAL EXPANSION)
-- ----------------------------------------------------------------------------

-- 3.1 Attendance Regularisations (Module 3 - FR-006, BR-07, BR-08)
CREATE TABLE IF NOT EXISTS attendance_regularisations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attendance_record_id UUID REFERENCES attendance_records(id) ON DELETE SET NULL,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    attendance_date DATE NOT NULL,
    requested_check_in TIMESTAMPTZ,
    requested_check_out TIMESTAMPTZ,
    reason TEXT NOT NULL,
    approval_status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK (approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED')),
    approved_by_id UUID REFERENCES employees(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    rejection_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_regularisation_employee_date UNIQUE (employee_id, attendance_date),
    CONSTRAINT chk_regularisation_times CHECK (
        requested_check_in IS NULL OR requested_check_out IS NULL OR requested_check_in < requested_check_out
    )
);

ALTER TABLE attendance_regularisations ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_regularisations ON attendance_regularisations;
CREATE TRIGGER trg_set_updated_at_regularisations
    BEFORE UPDATE ON attendance_regularisations
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- 3.2 Capacity Building & Training (Module 8 - FR-013, AC-07)
CREATE TABLE IF NOT EXISTS trainings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    description TEXT,
    project_id UUID REFERENCES projects(id) ON DELETE RESTRICT,
    organizer TEXT NOT NULL,
    trainer_name TEXT,
    venue TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
    max_participants INTEGER,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_training_dates CHECK (start_date <= end_date)
);

ALTER TABLE trainings ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_trainings ON trainings;
CREATE TRIGGER trg_set_updated_at_trainings
    BEFORE UPDATE ON trainings
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

CREATE TABLE IF NOT EXISTS training_nominations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    training_id UUID NOT NULL REFERENCES trainings(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    nominated_by_id UUID REFERENCES employees(id) ON DELETE SET NULL,
    justification TEXT,
    status TEXT NOT NULL DEFAULT 'NOMINATED' CHECK (status IN ('NOMINATED', 'APPROVED', 'REJECTED', 'ATTENDED', 'WITHDRAWN')),
    reviewed_by_id UUID REFERENCES employees(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_training_nomination UNIQUE (training_id, employee_id)
);

ALTER TABLE training_nominations ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_training_nominations ON training_nominations;
CREATE TRIGGER trg_set_updated_at_training_nominations
    BEFORE UPDATE ON training_nominations
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

CREATE TABLE IF NOT EXISTS training_participations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    training_id UUID NOT NULL REFERENCES trainings(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    attendance_status TEXT NOT NULL DEFAULT 'PRESENT' CHECK (attendance_status IN ('PRESENT', 'ABSENT', 'PARTIAL')),
    completion_grade TEXT,
    feedback TEXT,
    certificate_storage_path TEXT,
    verified_by_id UUID REFERENCES employees(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_training_participation UNIQUE (training_id, employee_id)
);

ALTER TABLE training_participations ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_training_participations ON training_participations;
CREATE TRIGGER trg_set_updated_at_training_participations
    BEFORE UPDATE ON training_participations
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- 3.3 Work Planning & Task Management (Module 10 - FR-015)
CREATE TABLE IF NOT EXISTS assigned_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    assigned_by_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    project_id UUID REFERENCES projects(id) ON DELETE RESTRICT,
    title TEXT NOT NULL,
    description TEXT,
    priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE', 'CANCELLED')),
    due_date DATE NOT NULL,
    completed_at TIMESTAMPTZ,
    completion_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE assigned_tasks ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_assigned_tasks ON assigned_tasks;
CREATE TRIGGER trg_set_updated_at_assigned_tasks
    BEFORE UPDATE ON assigned_tasks
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- 3.4 Community Institutions (Module 11 - FR-016, FR-017)
CREATE TABLE IF NOT EXISTS community_institutions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
    district_id UUID NOT NULL REFERENCES geographic_districts(id) ON DELETE RESTRICT,
    block_id UUID REFERENCES geographic_blocks(id) ON DELETE RESTRICT,
    village_id UUID REFERENCES geographic_villages(id) ON DELETE SET NULL,
    institution_type TEXT NOT NULL CHECK (institution_type IN ('SHG', 'FPO', 'VO', 'FARMER_CLUB', 'CLUSTER')),
    institution_name TEXT NOT NULL,
    registration_code TEXT NOT NULL UNIQUE,
    formation_date DATE,
    total_members INTEGER DEFAULT 0 CHECK (total_members >= 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE community_institutions ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_community_institutions ON community_institutions;
CREATE TRIGGER trg_set_updated_at_community_institutions
    BEFORE UPDATE ON community_institutions
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- 3.5 HR Document Repository (Module 13 - FR-020, NFR-13, AC-09)
CREATE TABLE IF NOT EXISTS employee_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    document_type TEXT NOT NULL CHECK (document_type IN (
        'APPOINTMENT_LETTER', 'IDENTITY_PROOF', 'ACADEMIC_CREDENTIAL',
        'CONTRACT', 'APPRAISAL_LETTER', 'EXIT_CLEARANCE', 'DISCIPLINARY', 'OTHER'
    )),
    document_title TEXT NOT NULL,
    file_storage_path TEXT NOT NULL,
    file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 15728640), -- Max 15MB
    mime_type TEXT NOT NULL,
    classification_tier TEXT NOT NULL DEFAULT 'TIER_2_INTERNAL' CHECK (classification_tier IN (
        'TIER_1_PUBLIC', 'TIER_2_INTERNAL', 'TIER_3_CONFIDENTIAL', 'TIER_4_HIGHLY_RESTRICTED'
    )),
    uploaded_by_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    archived_at TIMESTAMPTZ,
    archived_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE employee_documents ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_employee_documents ON employee_documents;
CREATE TRIGGER trg_set_updated_at_employee_documents
    BEFORE UPDATE ON employee_documents
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- 3.6 Master Administrative Configuration (Module 20 - FR-034)
CREATE TABLE IF NOT EXISTS system_configurations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    config_key TEXT NOT NULL UNIQUE,
    config_value JSONB NOT NULL,
    description TEXT,
    is_sensitive BOOLEAN NOT NULL DEFAULT FALSE,
    updated_by_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE system_configurations ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_system_configurations ON system_configurations;
CREATE TRIGGER trg_set_updated_at_system_configurations
    BEFORE UPDATE ON system_configurations
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. IMMUTABLE AUDIT TRAIL HARDENING & COMPREHENSIVE PII REDACTION
-- ----------------------------------------------------------------------------

-- 4.1 Strict Engine-Level Immutability Trigger
CREATE OR REPLACE FUNCTION fn_protect_audit_logs()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RAISE EXCEPTION 'Security Invariant Violation: System activity logs are permanently immutable and cannot be updated or deleted.';
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_system_activity_logs ON system_activity_logs;
CREATE TRIGGER trg_protect_system_activity_logs
    BEFORE UPDATE OR DELETE ON system_activity_logs
    FOR EACH ROW EXECUTE FUNCTION fn_protect_audit_logs();

-- 4.2 Comprehensive PII & Secret Redaction in Audit Trigger
CREATE OR REPLACE FUNCTION fn_record_audit_log()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_record_id UUID;
    v_old_data JSONB := NULL;
    v_new_data JSONB := NULL;
BEGIN
    BEGIN
        v_user_id := auth.uid();
    EXCEPTION WHEN OTHERS THEN
        v_user_id := NULL;
    END;

    IF TG_OP = 'INSERT' THEN
        v_record_id := NEW.id;
        v_new_data := to_jsonb(NEW);
    ELSIF TG_OP = 'UPDATE' THEN
        v_record_id := NEW.id;
        v_old_data := to_jsonb(OLD);
        v_new_data := to_jsonb(NEW);
    ELSIF TG_OP = 'DELETE' THEN
        v_record_id := OLD.id;
        v_old_data := to_jsonb(OLD);
    END IF;

    -- Comprehensive Secret and Sensitive PII Redaction
    IF v_new_data IS NOT NULL THEN
        v_new_data := v_new_data
            - 'password'
            - 'access_token'
            - 'token'
            - 'service_role_key'
            - 'refresh_token'
            - 'secret'
            - 'secret_key'
            - 'aadhaar_number'
            - 'pan_number'
            - 'bank_account_number'
            - 'ifsc_code'
            - 'salary';
    END IF;
    IF v_old_data IS NOT NULL THEN
        v_old_data := v_old_data
            - 'password'
            - 'access_token'
            - 'token'
            - 'service_role_key'
            - 'refresh_token'
            - 'secret'
            - 'secret_key'
            - 'aadhaar_number'
            - 'pan_number'
            - 'bank_account_number'
            - 'ifsc_code'
            - 'salary';
    END IF;

    INSERT INTO system_activity_logs (
        table_name,
        record_id,
        action,
        old_data,
        new_data,
        performed_by_user_id,
        performed_at
    ) VALUES (
        TG_TABLE_NAME::TEXT,
        v_record_id,
        TG_OP,
        v_old_data,
        v_new_data,
        v_user_id,
        CURRENT_TIMESTAMP
    );

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    ELSE
        RETURN NEW;
    END IF;
END;
$$;

-- 4.3 Attach Audit Triggers to All Operational & Governance Tables
DROP TRIGGER IF EXISTS trg_audit_account_requests ON account_requests;
CREATE TRIGGER trg_audit_account_requests
    AFTER INSERT OR UPDATE OR DELETE ON account_requests
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_leave_ledger ON leave_ledger;
CREATE TRIGGER trg_audit_leave_ledger
    AFTER INSERT OR UPDATE OR DELETE ON leave_ledger
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_regularisations ON attendance_regularisations;
CREATE TRIGGER trg_audit_regularisations
    AFTER INSERT OR UPDATE OR DELETE ON attendance_regularisations
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_trainings ON trainings;
CREATE TRIGGER trg_audit_trainings
    AFTER INSERT OR UPDATE OR DELETE ON trainings
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_training_nominations ON training_nominations;
CREATE TRIGGER trg_audit_training_nominations
    AFTER INSERT OR UPDATE OR DELETE ON training_nominations
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_assigned_tasks ON assigned_tasks;
CREATE TRIGGER trg_audit_assigned_tasks
    AFTER INSERT OR UPDATE OR DELETE ON assigned_tasks
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_community_institutions ON community_institutions;
CREATE TRIGGER trg_audit_community_institutions
    AFTER INSERT OR UPDATE OR DELETE ON community_institutions
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_employee_documents ON employee_documents;
CREATE TRIGGER trg_audit_employee_documents
    AFTER INSERT OR UPDATE OR DELETE ON employee_documents
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_system_configurations ON system_configurations;
CREATE TRIGGER trg_audit_system_configurations
    AFTER INSERT OR UPDATE OR DELETE ON system_configurations
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

-- ----------------------------------------------------------------------------
-- 5. HIGH-PERFORMANCE INDEX COVERAGE FOR COMMON QUERY PATTERNS
-- ----------------------------------------------------------------------------

-- 5.1 Employee & IAM Query Indexes
CREATE INDEX IF NOT EXISTS idx_employees_user_id ON employees(user_id);
CREATE INDEX IF NOT EXISTS idx_employees_employee_code ON employees(employee_code);
CREATE INDEX IF NOT EXISTS idx_employees_official_email ON employees(official_email);
CREATE INDEX IF NOT EXISTS idx_employees_reporting_manager ON employees(reporting_manager_id);
CREATE INDEX IF NOT EXISTS idx_employees_role_active ON employees(primary_role, is_active);
CREATE INDEX IF NOT EXISTS idx_employees_home_district ON employees(home_district_id);

-- 5.2 Mappings Query Indexes
CREATE INDEX IF NOT EXISTS idx_emp_project_mappings ON employee_project_mappings(employee_id, project_id);
CREATE INDEX IF NOT EXISTS idx_emp_geography_mappings ON employee_geography_mappings(employee_id, district_id, block_id);

-- 5.3 Attendance & Regularisation Indexes
CREATE INDEX IF NOT EXISTS idx_attendance_records_lookup ON attendance_records(employee_id, attendance_date DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_records_date_status ON attendance_records(attendance_date, status);
CREATE INDEX IF NOT EXISTS idx_regularisations_lookup ON attendance_regularisations(employee_id, attendance_date DESC);
CREATE INDEX IF NOT EXISTS idx_regularisations_approval ON attendance_regularisations(approval_status, approved_by_id);

-- 5.4 Field Operations Indexes
CREATE INDEX IF NOT EXISTS idx_field_visits_lookup ON field_visits(employee_id, visit_date DESC);
CREATE INDEX IF NOT EXISTS idx_field_visits_scope ON field_visits(project_id, district_id, visit_date DESC);
CREATE INDEX IF NOT EXISTS idx_field_visits_status ON field_visits(approval_status);

CREATE INDEX IF NOT EXISTS idx_daily_activities_lookup ON daily_activities(employee_id, activity_date DESC);
CREATE INDEX IF NOT EXISTS idx_daily_activities_project ON daily_activities(project_id, activity_date DESC);
CREATE INDEX IF NOT EXISTS idx_daily_activities_status ON daily_activities(approval_status);

-- 5.5 Tour Management Indexes
CREATE INDEX IF NOT EXISTS idx_tour_plans_lookup ON tour_plans(employee_id, start_date DESC);
CREATE INDEX IF NOT EXISTS idx_tour_plans_approval ON tour_plans(approval_status, approved_by_id);
CREATE INDEX IF NOT EXISTS idx_tour_reports_lookup ON tour_reports(employee_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tour_reports_plan ON tour_reports(tour_plan_id);

-- 5.6 Leave Management Indexes
CREATE INDEX IF NOT EXISTS idx_leave_requests_lookup ON leave_requests(employee_id, start_date DESC);
CREATE INDEX IF NOT EXISTS idx_leave_requests_approval ON leave_requests(approval_status, approved_by_id);
CREATE INDEX IF NOT EXISTS idx_leave_ledger_lookup ON leave_ledger(employee_id, leave_type_id, created_at DESC);

-- 5.7 Documents & Tasks Indexes
CREATE INDEX IF NOT EXISTS idx_employee_docs_lookup ON employee_documents(employee_id, document_type);
CREATE INDEX IF NOT EXISTS idx_employee_docs_tier ON employee_documents(classification_tier);
CREATE INDEX IF NOT EXISTS idx_assigned_tasks_lookup ON assigned_tasks(employee_id, status, due_date);
CREATE INDEX IF NOT EXISTS idx_community_institutions_scope ON community_institutions(project_id, district_id, block_id);

-- 5.8 Audit Trail High-Volume Query Indexes
CREATE INDEX IF NOT EXISTS idx_audit_logs_record ON system_activity_logs(table_name, record_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON system_activity_logs(performed_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON system_activity_logs(performed_by_user_id);

-- ----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY (RLS) POLICIES FOR NEW & EXPANDED MODULES
-- ----------------------------------------------------------------------------

-- 6.1 Attendance Regularisations RLS
DROP POLICY IF EXISTS "Regularisations read own or scoped management" ON attendance_regularisations;
CREATE POLICY "Regularisations read own or scoped management" ON attendance_regularisations
    FOR SELECT TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
        OR is_mis_manager()
        OR (
            get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
        )
        OR (
            get_auth_user_role() IN ('DISTRICT_MANAGER', 'BLOCK_MANAGER')
            AND employee_id IN (
                SELECT id FROM employees WHERE reporting_manager_id = get_auth_employee_id()
            )
        )
    );

DROP POLICY IF EXISTS "Regularisations insert own" ON attendance_regularisations;
CREATE POLICY "Regularisations insert own" ON attendance_regularisations
    FOR INSERT TO authenticated
    WITH CHECK (
        employee_id = get_auth_employee_id()
    );

DROP POLICY IF EXISTS "Regularisations update approver or admin" ON attendance_regularisations;
CREATE POLICY "Regularisations update approver or admin" ON attendance_regularisations
    FOR UPDATE TO authenticated
    USING (
        is_super_admin()
        OR (
            get_auth_user_role() IN ('DISTRICT_MANAGER', 'BLOCK_MANAGER', 'PROGRAMME_MANAGER')
            AND employee_id IN (
                SELECT id FROM employees WHERE reporting_manager_id = get_auth_employee_id()
            )
        )
    );

-- 6.2 Trainings & Nominations RLS
DROP POLICY IF EXISTS "Trainings public authenticated read" ON trainings;
CREATE POLICY "Trainings public authenticated read" ON trainings
    FOR SELECT TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Trainings manage super admin and programme manager" ON trainings;
CREATE POLICY "Trainings manage super admin and programme manager" ON trainings
    FOR ALL TO authenticated
    USING (is_super_admin() OR get_auth_user_role() = 'PROGRAMME_MANAGER')
    WITH CHECK (is_super_admin() OR get_auth_user_role() = 'PROGRAMME_MANAGER');

DROP POLICY IF EXISTS "Nominations read own or management" ON training_nominations;
CREATE POLICY "Nominations read own or management" ON training_nominations
    FOR SELECT TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
        OR is_mis_manager()
        OR get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
    );

DROP POLICY IF EXISTS "Nominations insert managers" ON training_nominations;
CREATE POLICY "Nominations insert managers" ON training_nominations
    FOR INSERT TO authenticated
    WITH CHECK (
        is_super_admin()
        OR get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
    );

DROP POLICY IF EXISTS "Participations read own or management" ON training_participations;
CREATE POLICY "Participations read own or management" ON training_participations
    FOR SELECT TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
        OR is_mis_manager()
        OR get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
    );

-- 6.3 Assigned Tasks RLS
DROP POLICY IF EXISTS "Tasks read own or assigner or admin" ON assigned_tasks;
CREATE POLICY "Tasks read own or assigner or admin" ON assigned_tasks
    FOR SELECT TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR assigned_by_id = get_auth_employee_id()
        OR is_super_admin()
        OR is_mis_manager()
    );

DROP POLICY IF EXISTS "Tasks insert managers" ON assigned_tasks;
CREATE POLICY "Tasks insert managers" ON assigned_tasks
    FOR INSERT TO authenticated
    WITH CHECK (
        assigned_by_id = get_auth_employee_id()
        OR is_super_admin()
    );

DROP POLICY IF EXISTS "Tasks update assignee status or manager" ON assigned_tasks;
CREATE POLICY "Tasks update assignee status or manager" ON assigned_tasks
    FOR UPDATE TO authenticated
    USING (
        employee_id = get_auth_employee_id()
        OR assigned_by_id = get_auth_employee_id()
        OR is_super_admin()
    );

-- 6.4 Community Institutions RLS
DROP POLICY IF EXISTS "Community institutions read authenticated" ON community_institutions;
CREATE POLICY "Community institutions read authenticated" ON community_institutions
    FOR SELECT TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Community institutions manage scoped" ON community_institutions;
CREATE POLICY "Community institutions manage scoped" ON community_institutions
    FOR ALL TO authenticated
    USING (
        is_super_admin()
        OR get_auth_user_role() IN ('PROGRAMME_MANAGER', 'STATE_MANAGER')
        OR (
            get_auth_user_role() = 'DISTRICT_MANAGER'
            AND district_id = ANY(get_auth_user_district_ids())
        )
        OR (
            get_auth_user_role() = 'BLOCK_MANAGER'
            AND block_id = ANY(get_auth_user_block_ids())
        )
    );

-- 6.5 Employee Documents RLS (Privacy Tiers: Tier 1-4)
DROP POLICY IF EXISTS "Documents read own or super admin" ON employee_documents;
CREATE POLICY "Documents read own or super admin" ON employee_documents
    FOR SELECT TO authenticated
    USING (
        (employee_id = get_auth_employee_id() AND is_archived = FALSE)
        OR is_super_admin()
    );

DROP POLICY IF EXISTS "Documents insert own or super admin" ON employee_documents;
CREATE POLICY "Documents insert own or super admin" ON employee_documents
    FOR INSERT TO authenticated
    WITH CHECK (
        employee_id = get_auth_employee_id()
        OR is_super_admin()
    );

DROP POLICY IF EXISTS "Documents update super admin only" ON employee_documents;
CREATE POLICY "Documents update super admin only" ON employee_documents
    FOR UPDATE TO authenticated
    USING (is_super_admin());

-- 6.6 System Configurations RLS
DROP POLICY IF EXISTS "Configurations read public authenticated non-sensitive" ON system_configurations;
CREATE POLICY "Configurations read public authenticated non-sensitive" ON system_configurations
    FOR SELECT TO authenticated
    USING (
        is_sensitive = FALSE OR is_super_admin()
    );

DROP POLICY IF EXISTS "Configurations manage super admin only" ON system_configurations;
CREATE POLICY "Configurations manage super admin only" ON system_configurations
    FOR ALL TO authenticated
    USING (is_super_admin())
    WITH CHECK (is_super_admin());

-- ----------------------------------------------------------------------------
-- 7. ROLLBACK & RECOVERY PROCEDURES (DOCUMENTED INVARIANTS)
-- ----------------------------------------------------------------------------
-- In the event of emergency rollback to baseline migration 20261024000005:
-- 1. DROP TRIGGER IF EXISTS trg_protect_system_activity_logs ON system_activity_logs;
-- 2. DROP TABLE IF EXISTS system_configurations CASCADE;
-- 3. DROP TABLE IF EXISTS employee_documents CASCADE;
-- 4. DROP TABLE IF EXISTS community_institutions CASCADE;
-- 5. DROP TABLE IF EXISTS assigned_tasks CASCADE;
-- 6. DROP TABLE IF EXISTS training_participations CASCADE;
-- 7. DROP TABLE IF EXISTS training_nominations CASCADE;
-- 8. DROP TABLE IF EXISTS trainings CASCADE;
-- 9. DROP TABLE IF EXISTS attendance_regularisations CASCADE;
-- All column alterations are additive and do not break forward or backward compatibility.
