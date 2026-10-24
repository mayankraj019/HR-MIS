-- ============================================================================
-- Migration: 20261024000005_nullable_user_id_for_pre_provisioning.sql
-- Purpose: Allow employees.user_id to be NULL for pre-provisioned records &
--          pending account requests awaiting Supabase Auth account creation/linking.
-- ============================================================================

-- 1. Drop NOT NULL constraint on employees.user_id
ALTER TABLE employees ALTER COLUMN user_id DROP NOT NULL;

-- 2. Add user_id column to account_requests to link self-service credentials upon request
ALTER TABLE account_requests ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE account_requests ALTER COLUMN employee_code DROP NOT NULL;
ALTER TABLE account_requests ALTER COLUMN full_name DROP NOT NULL;
ALTER TABLE account_requests ALTER COLUMN phone_number DROP NOT NULL;

-- Enable Super Admin to delete/erase account requests
DROP POLICY IF EXISTS "Super Admin can delete account requests" ON account_requests;
CREATE POLICY "Super Admin can delete account requests" ON account_requests
    FOR DELETE TO authenticated
    USING (is_super_admin());

-- 3. Update admin_provision_employee helper to support default NULL user_id
CREATE OR REPLACE FUNCTION admin_provision_employee(
    p_user_id UUID DEFAULT NULL,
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
    IF auth.uid() IS NOT NULL AND NOT is_super_admin() THEN
        RAISE EXCEPTION 'Unauthorized: Only SUPER_ADMIN can execute employee provisioning';
    END IF;

    IF p_primary_role NOT IN (
        'SUPER_ADMIN', 'PROGRAMME_MANAGER', 'STATE_MANAGER',
        'DISTRICT_MANAGER', 'BLOCK_MANAGER', 'MIS_MANAGER', 'EMPLOYEE'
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
        p_primary_role,
        p_home_district_id,
        TRUE
    )
    ON CONFLICT (employee_code) DO UPDATE SET
        user_id = COALESCE(EXCLUDED.user_id, employees.user_id),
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

-- 4. Complete user erase helper: Removes user from employees, account_requests, and auth.users
CREATE OR REPLACE FUNCTION admin_delete_user_completely(p_email TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    v_user_id UUID;
BEGIN
    IF auth.uid() IS NOT NULL AND NOT is_super_admin() THEN
        RAISE EXCEPTION 'Unauthorized: Only SUPER_ADMIN can execute complete user deletion';
    END IF;

    -- Safety check: Prevent Super Admin from deleting their own active session
    IF auth.uid() IS NOT NULL THEN
        SELECT id INTO v_user_id FROM auth.users WHERE LOWER(email) = LOWER(p_email);
        IF v_user_id = auth.uid() THEN
            RAISE EXCEPTION 'Safety Violation: Super Admin cannot erase their own active session account.';
        END IF;
    END IF;

    -- 1. Locate auth user id if exists
    SELECT id INTO v_user_id FROM auth.users WHERE LOWER(email) = LOWER(p_email);

    -- 2. Delete from employees (cascades mappings, attendance, etc.)
    DELETE FROM employees WHERE LOWER(official_email) = LOWER(p_email);

    -- 3. Delete from account_requests
    DELETE FROM account_requests WHERE LOWER(official_email) = LOWER(p_email);

    -- 4. Delete from auth.users (erases credentials, password, and session completely!)
    IF v_user_id IS NOT NULL THEN
        DELETE FROM auth.users WHERE id = v_user_id;
    END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION admin_delete_user_completely(TEXT) TO authenticated, service_role;

