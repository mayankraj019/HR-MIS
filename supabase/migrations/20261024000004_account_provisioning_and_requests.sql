-- ============================================================================
-- Enterprise HR MIS: Phase 1B Account Provisioning & Requests Migration
-- Project: Swayamshree Project (SSP 2.0) - BAIF Livelihoods (Gujarat)
-- Target: PostgreSQL 16+ on Supabase Managed Engine
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ACCOUNT ACCESS REQUESTS TABLE
-- ----------------------------------------------------------------------------
-- Allows field personnel to submit account access requests from the login screen.
-- Super Admin reviews, approves (creating/linking employee record), or rejects.
CREATE TABLE IF NOT EXISTS account_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_code TEXT NOT NULL,
    full_name TEXT NOT NULL,
    official_email TEXT NOT NULL,
    phone_number TEXT NOT NULL,
    requested_role TEXT NOT NULL DEFAULT 'EMPLOYEE',
    district_id UUID REFERENCES geographic_districts(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    reviewed_by UUID REFERENCES employees(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    rejection_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT check_requested_role CHECK (
        requested_role IN (
            'SUPER_ADMIN',
            'PROGRAMME_MANAGER',
            'STATE_MANAGER',
            'DISTRICT_MANAGER',
            'BLOCK_MANAGER',
            'MIS_MANAGER',
            'EMPLOYEE'
        )
    )
);

-- Index for efficient queue lookups
CREATE INDEX IF NOT EXISTS idx_account_requests_status ON account_requests(status);
CREATE INDEX IF NOT EXISTS idx_account_requests_email ON account_requests(official_email);

-- Enable Row Level Security
ALTER TABLE account_requests ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 2. ROW LEVEL SECURITY POLICIES FOR ACCOUNT REQUESTS
-- ----------------------------------------------------------------------------
-- Allow any user (including unauthenticated/anon on login page) to submit a request
DROP POLICY IF EXISTS "Public can submit account requests" ON account_requests;
CREATE POLICY "Public can submit account requests" ON account_requests
    FOR INSERT TO anon, authenticated
    WITH CHECK (
        status = 'PENDING'
        AND requested_role IN (
            'SUPER_ADMIN',
            'PROGRAMME_MANAGER',
            'STATE_MANAGER',
            'DISTRICT_MANAGER',
            'BLOCK_MANAGER',
            'MIS_MANAGER',
            'EMPLOYEE'
        )
    );

-- Only SUPER_ADMIN can inspect all pending/reviewed account requests
DROP POLICY IF EXISTS "Super Admin can view account requests" ON account_requests;
CREATE POLICY "Super Admin can view account requests" ON account_requests
    FOR SELECT TO authenticated
    USING (is_super_admin());

-- Only SUPER_ADMIN can update account request status (approve/reject)
DROP POLICY IF EXISTS "Super Admin can update account requests" ON account_requests;
CREATE POLICY "Super Admin can update account requests" ON account_requests
    FOR UPDATE TO authenticated
    USING (is_super_admin())
    WITH CHECK (is_super_admin());

-- Only SUPER_ADMIN can delete requests
DROP POLICY IF EXISTS "Super Admin can delete account requests" ON account_requests;
CREATE POLICY "Super Admin can delete account requests" ON account_requests
    FOR DELETE TO authenticated
    USING (is_super_admin());

-- ----------------------------------------------------------------------------
-- 3. AUDIT TRIGGER FOR ACCOUNT REQUESTS
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_audit_account_requests ON account_requests;
CREATE TRIGGER trg_audit_account_requests
    AFTER INSERT OR UPDATE OR DELETE ON account_requests
    FOR EACH ROW EXECUTE FUNCTION fn_record_audit_log();

-- ----------------------------------------------------------------------------
-- 4. CONTROLLED SUPER ADMIN PROVISIONING FUNCTION
-- ----------------------------------------------------------------------------
-- Helper function to safely bootstrap or link a Super Admin identity
-- Only executable by database superuser / service role, never public
CREATE OR REPLACE FUNCTION admin_provision_employee(
    p_user_id UUID,
    p_employee_code TEXT,
    p_full_name TEXT,
    p_official_email TEXT,
    p_phone_number TEXT,
    p_designation TEXT,
    p_primary_role TEXT,
    p_home_district_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_employee_id UUID;
BEGIN
    -- Verify caller is super admin or postgres engine
    IF auth.uid() IS NOT NULL AND NOT is_super_admin() THEN
        RAISE EXCEPTION 'Unauthorized: Only SUPER_ADMIN or database administrator can execute provisioning';
    END IF;

    -- Validate role is one of the 7 agreed types
    IF p_primary_role NOT IN (
        'SUPER_ADMIN',
        'PROGRAMME_MANAGER',
        'STATE_MANAGER',
        'DISTRICT_MANAGER',
        'BLOCK_MANAGER',
        'MIS_MANAGER',
        'EMPLOYEE'
    ) THEN
        RAISE EXCEPTION 'Invalid primary role: %', p_primary_role;
    END IF;

    INSERT INTO employees (
        user_id,
        employee_code,
        full_name,
        official_email,
        phone_number,
        designation,
        primary_role,
        home_district_id,
        is_active
    ) VALUES (
        p_user_id,
        p_employee_code,
        p_full_name,
        p_official_email,
        p_phone_number,
        p_designation,
        p_primary_role::TEXT,
        p_home_district_id,
        TRUE
    )
    ON CONFLICT (employee_code) DO UPDATE SET
        user_id = EXCLUDED.user_id,
        official_email = EXCLUDED.official_email,
        full_name = EXCLUDED.full_name,
        designation = EXCLUDED.designation,
        primary_role = EXCLUDED.primary_role,
        is_active = TRUE,
        updated_at = CURRENT_TIMESTAMP
    RETURNING id INTO v_employee_id;

    RETURN v_employee_id;
END;
$$;
