-- ============================================================================
-- Enterprise HR MIS: Initial Schema & Row Level Security Baseline Migration
-- Project: Swayamshree Project (SSP 2.0) - BAIF Livelihoods (Gujarat)
-- Target: PostgreSQL 16+ on Supabase Managed Engine
-- ============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. GEOGRAPHIC & ADMINISTRATIVE HIERARCHY
-- ============================================================================
CREATE TABLE IF NOT EXISTS geographic_districts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    state_name TEXT NOT NULL DEFAULT 'Gujarat',
    district_name TEXT NOT NULL,
    district_code TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS geographic_blocks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    district_id UUID NOT NULL REFERENCES geographic_districts(id) ON DELETE CASCADE,
    block_name TEXT NOT NULL,
    block_code TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS geographic_villages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    block_id UUID NOT NULL REFERENCES geographic_blocks(id) ON DELETE CASCADE,
    village_name TEXT NOT NULL,
    census_code TEXT UNIQUE,
    latitude NUMERIC(10, 7),
    longitude NUMERIC(10, 7),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 2. PROJECTS & MASTER STRUCTURE
-- ============================================================================
CREATE TABLE IF NOT EXISTS projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_code TEXT NOT NULL UNIQUE,
    project_name TEXT NOT NULL,
    donor_agency TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'COMPLETED', 'ON_HOLD')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 3. EMPLOYEE MASTER & ROLES
-- ============================================================================
CREATE TABLE IF NOT EXISTS employees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    employee_code TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    official_email TEXT NOT NULL UNIQUE,
    phone_number TEXT NOT NULL,
    designation TEXT NOT NULL,
    primary_role TEXT NOT NULL DEFAULT 'EMPLOYEE' CHECK (
        primary_role IN (
            'EMPLOYEE',
            'REPORTING_MANAGER',
            'HR_ADMIN',
            'PROJECT_COORDINATOR',
            'GEOGRAPHY_COORDINATOR',
            'SENIOR_MANAGEMENT',
            'SYSTEM_ADMIN'
        )
    ),
    reporting_manager_id UUID REFERENCES employees(id) ON DELETE SET NULL,
    home_district_id UUID REFERENCES geographic_districts(id) ON DELETE SET NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS employee_project_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    role_in_project TEXT NOT NULL DEFAULT 'FIELD_STAFF',
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (employee_id, project_id)
);

-- ============================================================================
-- 4. ATTENDANCE & GEOLOCATION (OFFLINE RESILIENT)
-- ============================================================================
CREATE TABLE IF NOT EXISTS attendance_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    attendance_date DATE NOT NULL,
    attendance_type TEXT NOT NULL CHECK (attendance_type IN ('MORNING_CHECKIN', 'EVENING_CHECKOUT', 'FIELD_LOCATION')),
    status TEXT NOT NULL DEFAULT 'PRESENT' CHECK (status IN ('PRESENT', 'LATE', 'HALF_DAY', 'ABSENT', 'ON_LEAVE', 'ON_TOUR')),
    check_in_time TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    latitude NUMERIC(10, 7) NOT NULL,
    longitude NUMERIC(10, 7) NOT NULL,
    accuracy_radius_meters NUMERIC(6, 2) NOT NULL DEFAULT 10.00,
    is_mock_location BOOLEAN NOT NULL DEFAULT FALSE,
    device_id TEXT NOT NULL,
    network_status_at_capture TEXT NOT NULL DEFAULT 'ONLINE' CHECK (network_status_at_capture IN ('ONLINE', 'OFFLINE', 'SYNCED')),
    client_mutation_id UUID UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (employee_id, attendance_date, attendance_type)
);

-- ============================================================================
-- 5. FIELD VISITS & DAILY ACTIVITY REPORTING (DAR)
-- ============================================================================
CREATE TABLE IF NOT EXISTS field_visits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
    visit_date DATE NOT NULL,
    district_id UUID NOT NULL REFERENCES geographic_districts(id) ON DELETE RESTRICT,
    block_id UUID NOT NULL REFERENCES geographic_blocks(id) ON DELETE RESTRICT,
    village_id UUID REFERENCES geographic_villages(id) ON DELETE SET NULL,
    purpose TEXT NOT NULL,
    activity_undertaken TEXT NOT NULL,
    persons_met TEXT NOT NULL,
    outcome TEXT NOT NULL,
    latitude NUMERIC(10, 7) NOT NULL,
    longitude NUMERIC(10, 7) NOT NULL,
    photo_storage_path TEXT,
    client_mutation_id UUID UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS daily_activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
    activity_date DATE NOT NULL,
    activity_type TEXT NOT NULL,
    duration_hours NUMERIC(4, 2) NOT NULL CHECK (duration_hours > 0 AND duration_hours <= 24),
    location_description TEXT NOT NULL,
    quantifiable_output TEXT NOT NULL,
    latitude NUMERIC(10, 7),
    longitude NUMERIC(10, 7),
    photo_storage_path TEXT,
    client_mutation_id UUID UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 6. TOUR PLANS & TOUR REPORTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS tour_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    purpose TEXT NOT NULL,
    destination TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    planned_activities TEXT NOT NULL,
    approval_status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK (approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED')),
    approved_by_id UUID REFERENCES employees(id),
    rejection_reason TEXT,
    client_mutation_id UUID UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tour_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tour_plan_id UUID NOT NULL REFERENCES tour_plans(id) ON DELETE RESTRICT,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    actual_places_visited TEXT NOT NULL,
    actual_activities_summary TEXT NOT NULL,
    outcomes TEXT NOT NULL,
    total_expenses_claimed NUMERIC(10, 2) DEFAULT 0.00,
    expense_receipt_storage_path TEXT,
    latitude NUMERIC(10, 7),
    longitude NUMERIC(10, 7),
    client_mutation_id UUID UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 7. LEAVE MANAGEMENT & LEDGER
-- ============================================================================
CREATE TABLE IF NOT EXISTS leave_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    annual_quota INTEGER NOT NULL DEFAULT 0,
    carry_forward_allowed BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS leave_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    leave_type_id UUID NOT NULL REFERENCES leave_types(id) ON DELETE RESTRICT,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    total_days NUMERIC(4, 1) NOT NULL CHECK (total_days > 0),
    reason TEXT NOT NULL,
    approval_status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK (approval_status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED')),
    approved_by_id UUID REFERENCES employees(id),
    rejection_reason TEXT,
    client_mutation_id UUID UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS leave_ledger (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
    leave_type_id UUID NOT NULL REFERENCES leave_types(id) ON DELETE RESTRICT,
    transaction_type TEXT NOT NULL CHECK (transaction_type IN ('ALLOCATION', 'DEBIT', 'CREDIT', 'EXPIRY')),
    days NUMERIC(4, 1) NOT NULL,
    reference_id UUID,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- 8. IMMUTABLE SYSTEM AUDIT TRAIL
-- ============================================================================
CREATE TABLE IF NOT EXISTS system_activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    table_name TEXT NOT NULL,
    record_id UUID NOT NULL,
    action TEXT NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
    old_data JSONB,
    new_data JSONB,
    performed_by_user_id UUID REFERENCES auth.users(id),
    ip_address TEXT,
    user_agent TEXT,
    performed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Immutability enforcement: No updates or deletes on audit logs
REVOKE UPDATE, DELETE ON system_activity_logs FROM PUBLIC, authenticated, anon;

-- ============================================================================
-- 9. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
ALTER TABLE geographic_districts ENABLE ROW LEVEL SECURITY;
ALTER TABLE geographic_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE geographic_villages ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE employee_project_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE field_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE tour_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE tour_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE leave_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE leave_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE leave_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_activity_logs ENABLE ROW LEVEL SECURITY;

-- Read policies for authenticated staff
CREATE POLICY "Public geography read" ON geographic_districts FOR SELECT TO authenticated USING (true);
CREATE POLICY "Public blocks read" ON geographic_blocks FOR SELECT TO authenticated USING (true);
CREATE POLICY "Public villages read" ON geographic_villages FOR SELECT TO authenticated USING (true);
CREATE POLICY "Active projects read" ON projects FOR SELECT TO authenticated USING (true);
CREATE POLICY "Leave types read" ON leave_types FOR SELECT TO authenticated USING (true);

-- Employee data access: self or reporting chain
CREATE POLICY "Employees can view active staff" ON employees FOR SELECT TO authenticated USING (true);
CREATE POLICY "Employees can view own attendance" ON attendance_records FOR SELECT TO authenticated
    USING (employee_id = (SELECT id FROM employees WHERE user_id = auth.uid()));
CREATE POLICY "Employees can insert own attendance" ON attendance_records FOR INSERT TO authenticated
    WITH CHECK (employee_id = (SELECT id FROM employees WHERE user_id = auth.uid()));

CREATE POLICY "Employees can view own field visits" ON field_visits FOR SELECT TO authenticated
    USING (employee_id = (SELECT id FROM employees WHERE user_id = auth.uid()));
CREATE POLICY "Employees can insert own field visits" ON field_visits FOR INSERT TO authenticated
    WITH CHECK (employee_id = (SELECT id FROM employees WHERE user_id = auth.uid()));

CREATE POLICY "Employees can view own daily activities" ON daily_activities FOR SELECT TO authenticated
    USING (employee_id = (SELECT id FROM employees WHERE user_id = auth.uid()));
CREATE POLICY "Employees can insert own daily activities" ON daily_activities FOR INSERT TO authenticated
    WITH CHECK (employee_id = (SELECT id FROM employees WHERE user_id = auth.uid()));
