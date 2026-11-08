-- ============================================================================
-- Migration: 20261108000003_phase12_1_security_hardening.sql
-- Description: Phase 12.1 - Security Hardening & Data Integrity Remediation
--
-- Remediates:
-- 1. SEC-12-01: Harden fn_is_meeting_participant_or_assignee & restrict execution
-- 2. SEC-12-02: Implement fn_meeting_participant_guard to enforce post-closure immutability
-- 3. SEC-12-03: Revoke direct client INSERT on meeting_history & preserve trigger logging
-- 4. SEC-12-04: Action item separation of duties (freeze description/priority for assignees)
-- 5. SEC-12-05: Enforce active employee validation on action assignments & reassignments
-- 6. SEC-12-06: Strict Block Manager scoping on meetings (prevent cross-block mutations)
-- 7. SEC-12-07: Freeze project_id, district_id, and block_id in fn_meeting_lifecycle_guard
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. SEC-12-01: HARDEN fn_is_meeting_participant_or_assignee
-- ----------------------------------------------------------------------------

-- Revoke default public execution privilege
REVOKE EXECUTE ON FUNCTION public.fn_is_meeting_participant_or_assignee(UUID, UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_is_meeting_participant_or_assignee(UUID, UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_is_meeting_participant_or_assignee(UUID, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_is_meeting_participant_or_assignee(p_meeting_id UUID, p_emp_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_emp_id UUID;
BEGIN
    -- Defensive guard against null inputs
    IF p_meeting_id IS NULL OR p_emp_id IS NULL THEN
        RETURN FALSE;
    END IF;

    v_caller_emp_id := public.get_auth_employee_id();

    -- Anti-probing: Callers may only query their own participation or assignment,
    -- unless caller is a Super Admin.
    IF NOT (public.is_super_admin() OR (v_caller_emp_id IS NOT NULL AND v_caller_emp_id = p_emp_id)) THEN
        RETURN FALSE;
    END IF;

    RETURN (
        EXISTS (
            SELECT 1 FROM public.meeting_participants
            WHERE meeting_id = p_meeting_id AND employee_id = p_emp_id
        ) OR EXISTS (
            SELECT 1 FROM public.meeting_action_items
            WHERE meeting_id = p_meeting_id AND assigned_employee_id = p_emp_id
        )
    );
END;
$$;


-- ----------------------------------------------------------------------------
-- 2. SEC-12-02: POST-CLOSURE PARTICIPANT IMMUTABILITY GUARD
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_meeting_participant_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_meeting_id UUID;
    v_meeting_status TEXT;
    v_is_super BOOLEAN;
BEGIN
    v_is_super := public.is_super_admin();
    v_meeting_id := coalesce(NEW.meeting_id, OLD.meeting_id);

    SELECT status INTO v_meeting_status
    FROM public.meetings 
    WHERE id = v_meeting_id;

    IF v_meeting_status IS NULL THEN
        RAISE EXCEPTION 'Associated meeting not found.';
    END IF;

    -- Block any participant additions, deletions, or updates if meeting is closed or cancelled
    IF v_meeting_status IN ('COMPLETED', 'CANCELLED') AND NOT v_is_super THEN
        RAISE EXCEPTION 'Cannot modify participants of a closed or cancelled meeting. Reopen meeting first.';
    END IF;

    -- For updates, ensure meeting_id cannot be changed to move participants across meetings
    IF TG_OP = 'UPDATE' THEN
        IF NEW.meeting_id != OLD.meeting_id THEN
            RAISE EXCEPTION 'Unauthorized: Participant cannot be transferred to a different meeting.';
        END IF;
    END IF;

    RETURN coalesce(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_meeting_participant_guard ON public.meeting_participants;
CREATE TRIGGER trg_meeting_participant_guard
    BEFORE INSERT OR UPDATE OR DELETE ON public.meeting_participants
    FOR EACH ROW EXECUTE FUNCTION public.fn_meeting_participant_guard();


-- ----------------------------------------------------------------------------
-- 3. SEC-12-03: AUDIT-HISTORY INTEGRITY (REVOKE CLIENT INSERT)
-- ----------------------------------------------------------------------------

-- Drop permissive client insert policy to prevent audit log fabrication
DROP POLICY IF EXISTS "Meeting history insert policy" ON public.meeting_history;

-- Explicitly revoke direct client INSERT on meeting_history
REVOKE INSERT ON public.meeting_history FROM PUBLIC, authenticated, anon;


-- ----------------------------------------------------------------------------
-- 4. SEC-12-04 & SEC-12-05: ACTION ITEM SEPARATION OF DUTIES & ACTIVE VALIDATION
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_meeting_action_item_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_auth_emp_id UUID;
    v_auth_role TEXT;
    v_is_super BOOLEAN;
    v_meeting_creator UUID;
    v_meeting_status TEXT;
BEGIN
    v_auth_emp_id := public.get_auth_employee_id();
    v_auth_role := public.get_auth_user_role();
    v_is_super := public.is_super_admin();

    -- Fetch parent meeting status and creator
    SELECT created_by_id, status INTO v_meeting_creator, v_meeting_status
    FROM public.meetings WHERE id = coalesce(NEW.meeting_id, OLD.meeting_id);

    IF v_meeting_status IS NULL THEN
        RAISE EXCEPTION 'Associated meeting not found for action item.';
    END IF;

    IF TG_OP = 'INSERT' THEN
        -- Prevent adding action items to closed or cancelled meetings unless super admin
        IF v_meeting_status IN ('COMPLETED', 'CANCELLED') AND NOT v_is_super THEN
            RAISE EXCEPTION 'Cannot add action items to a closed or cancelled meeting. Reopen meeting first.';
        END IF;

        -- SEC-12-05: Enforce that assigned employee exists and is active
        IF NOT EXISTS (
            SELECT 1 FROM public.employees 
            WHERE id = NEW.assigned_employee_id AND is_active = TRUE
        ) THEN
            RAISE EXCEPTION 'Invalid assignment: Assigned employee does not exist or is inactive.';
        END IF;

        -- Default assigned_by_id to authenticated employee
        IF NEW.assigned_by_id IS NULL THEN
            NEW.assigned_by_id := coalesce(v_auth_emp_id, v_meeting_creator);
        END IF;

        -- Auto-stamp completion if created directly in COMPLETED status
        IF NEW.status = 'COMPLETED' AND NEW.completed_at IS NULL THEN
            NEW.completed_at := CURRENT_TIMESTAMP;
            NEW.completed_by_id := coalesce(v_auth_emp_id, NEW.assigned_employee_id);
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        -- SEC-12-04: Non-manager assigned employee separation of duties
        -- Assigned employees can only update operational progress (status, progress_notes, completion_notes, completed_at)
        IF v_auth_emp_id = OLD.assigned_employee_id AND NOT (
            v_is_super 
            OR v_auth_role IN ('STATE_MANAGER', 'PROGRAMME_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
        ) THEN
            IF (NEW.assigned_employee_id != OLD.assigned_employee_id) THEN
                RAISE EXCEPTION 'Unauthorized: Assigned employee cannot reassign action item. Manager authorization required.';
            END IF;
            IF (NEW.due_date != OLD.due_date) THEN
                RAISE EXCEPTION 'Unauthorized: Assigned employee cannot revise due date. Manager authorization required.';
            END IF;
            IF (NEW.meeting_id != OLD.meeting_id) THEN
                RAISE EXCEPTION 'Unauthorized: Action item cannot be moved to another meeting.';
            END IF;
            IF (NEW.action_description != OLD.action_description) THEN
                RAISE EXCEPTION 'Unauthorized: Assigned employee cannot alter action description. Manager authorization required.';
            END IF;
            IF (NEW.priority != OLD.priority) THEN
                RAISE EXCEPTION 'Unauthorized: Assigned employee cannot modify action priority. Manager authorization required.';
            END IF;
        END IF;

        -- SEC-12-05: If reassigned, validate target employee exists and is active
        IF NEW.assigned_employee_id != OLD.assigned_employee_id THEN
            IF NOT EXISTS (
                SELECT 1 FROM public.employees 
                WHERE id = NEW.assigned_employee_id AND is_active = TRUE
            ) THEN
                RAISE EXCEPTION 'Invalid reassignment: Target employee does not exist or is inactive.';
            END IF;

            -- Reassigning requires manager authorization or Super Admin
            IF NOT (
                v_is_super 
                OR v_auth_role IN ('STATE_MANAGER', 'PROGRAMME_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            ) THEN
                RAISE EXCEPTION 'Unauthorized: Reassigning action items requires manager authorization.';
            END IF;
        END IF;

        -- SEC-12-02 & SEC-12-04: If parent meeting is closed, controlled fields are frozen
        -- (Assignees and managers can still complete deliverables by updating status and completion_notes)
        IF v_meeting_status IN ('COMPLETED', 'CANCELLED') AND NOT v_is_super THEN
            IF (NEW.action_description != OLD.action_description) 
               OR (NEW.priority != OLD.priority) 
               OR (NEW.due_date != OLD.due_date) 
               OR (NEW.assigned_employee_id != OLD.assigned_employee_id) 
               OR (NEW.meeting_id != OLD.meeting_id) THEN
                RAISE EXCEPTION 'Cannot modify controlled action item fields of a closed or cancelled meeting. Reopen meeting first.';
            END IF;
        END IF;

        -- Handle completion timestamp & user
        IF NEW.status = 'COMPLETED' AND OLD.status != 'COMPLETED' THEN
            NEW.completed_at := coalesce(NEW.completed_at, CURRENT_TIMESTAMP);
            NEW.completed_by_id := coalesce(NEW.completed_by_id, v_auth_emp_id, NEW.assigned_employee_id);
        ELSIF NEW.status != 'COMPLETED' AND OLD.status = 'COMPLETED' THEN
            NEW.completed_at := NULL;
            NEW.completed_by_id := NULL;
        END IF;

        -- Immutable audit fields
        NEW.created_at := OLD.created_at;

        RETURN NEW;
    END IF;

    RETURN NEW;
END;
$$;


-- ----------------------------------------------------------------------------
-- 5. SEC-12-06: STRICT BLOCK MANAGER SCOPE ENFORCEMENT ON MEETINGS
-- ----------------------------------------------------------------------------

-- Refine SELECT policy: Block Managers are restricted to their authorized blocks
-- (or district-wide meetings where block_id IS NULL)
DROP POLICY IF EXISTS "Meetings select policy" ON public.meetings;
CREATE POLICY "Meetings select policy" ON public.meetings
    FOR SELECT TO authenticated
    USING (
        public.is_super_admin()
        OR public.is_mis_manager()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (district_id = ANY(public.get_auth_user_district_ids()) OR project_id = ANY(public.get_auth_user_project_ids()))
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND (
                block_id = ANY(public.get_auth_user_block_ids())
                OR (block_id IS NULL AND district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND (
                created_by_id = public.get_auth_employee_id()
                OR public.fn_is_meeting_participant_or_assignee(meetings.id, public.get_auth_employee_id())
                OR (
                    project_id = ANY(public.get_auth_user_project_ids())
                    AND (
                        (block_id IS NOT NULL AND block_id = ANY(public.get_auth_user_block_ids()))
                        OR (block_id IS NULL AND district_id = ANY(public.get_auth_user_district_ids()))
                    )
                )
            )
        )
    );

-- Refine INSERT policy: Block Managers can only insert meetings in their assigned blocks
DROP POLICY IF EXISTS "Meetings insert policy" ON public.meetings;
CREATE POLICY "Meetings insert policy" ON public.meetings
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (district_id = ANY(public.get_auth_user_district_ids()) OR project_id = ANY(public.get_auth_user_project_ids()))
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND block_id IS NOT NULL
            AND block_id = ANY(public.get_auth_user_block_ids())
            AND district_id = ANY(public.get_auth_user_district_ids())
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND created_by_id = public.get_auth_employee_id()
            AND project_id = ANY(public.get_auth_user_project_ids())
            AND (
                (block_id IS NOT NULL AND block_id = ANY(public.get_auth_user_block_ids()))
                OR (block_id IS NULL AND district_id = ANY(public.get_auth_user_district_ids()))
            )
        )
    );

-- Refine UPDATE policy: Block Managers can only update meetings in their assigned blocks
DROP POLICY IF EXISTS "Meetings update policy" ON public.meetings;
CREATE POLICY "Meetings update policy" ON public.meetings
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (district_id = ANY(public.get_auth_user_district_ids()) OR project_id = ANY(public.get_auth_user_project_ids()))
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND block_id IS NOT NULL
            AND block_id = ANY(public.get_auth_user_block_ids())
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND created_by_id = public.get_auth_employee_id()
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
        OR (
            public.get_auth_user_role() = 'DISTRICT_MANAGER'
            AND (district_id = ANY(public.get_auth_user_district_ids()) OR project_id = ANY(public.get_auth_user_project_ids()))
        )
        OR (
            public.get_auth_user_role() = 'BLOCK_MANAGER'
            AND block_id IS NOT NULL
            AND block_id = ANY(public.get_auth_user_block_ids())
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND created_by_id = public.get_auth_employee_id()
        )
    );


-- ----------------------------------------------------------------------------
-- 6. SEC-12-07: MEETING SCOPE IMMUTABILITY (PROJECT, DISTRICT & BLOCK FREEZE)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_meeting_lifecycle_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_auth_emp_id UUID;
    v_auth_role TEXT;
    v_is_super BOOLEAN;
BEGIN
    v_auth_emp_id := public.get_auth_employee_id();
    v_auth_role := public.get_auth_user_role();
    v_is_super := public.is_super_admin();

    -- On INSERT: Set created_by_id if not present
    IF TG_OP = 'INSERT' THEN
        IF NEW.created_by_id IS NULL THEN
            IF v_auth_emp_id IS NOT NULL THEN
                NEW.created_by_id := v_auth_emp_id;
            ELSE
                RAISE EXCEPTION 'Creator employee identification required for meeting creation.';
            END IF;
        END IF;
        RETURN NEW;
    END IF;

    -- On UPDATE:
    IF TG_OP = 'UPDATE' THEN
        -- Prevent modification of closed or cancelled meetings unless authorized manager is reopening
        IF OLD.status IN ('COMPLETED', 'CANCELLED') THEN
            -- Allow reopening transition: OLD in ('COMPLETED','CANCELLED') -> NEW IN ('SCHEDULED', 'IN_PROGRESS')
            IF NEW.status IN ('SCHEDULED', 'IN_PROGRESS') THEN
                -- Only Super Admin, State Manager, Programme Manager, or District Manager can reopen
                IF NOT (
                    v_is_super 
                    OR v_auth_role IN ('STATE_MANAGER', 'PROGRAMME_MANAGER', 'DISTRICT_MANAGER')
                ) THEN
                    RAISE EXCEPTION 'Unauthorized: Ordinary employees cannot reopen closed or cancelled meetings.';
                END IF;

                IF NEW.reopening_notes IS NULL OR length(trim(NEW.reopening_notes)) < 3 THEN
                    RAISE EXCEPTION 'Reopening notes explaining rationale are mandatory.';
                END IF;

                -- Stamp reopening details
                NEW.reopened_at := CURRENT_TIMESTAMP;
                NEW.reopened_by_id := coalesce(v_auth_emp_id, OLD.created_by_id);
            ELSIF NOT v_is_super THEN
                -- Direct edit of closed meeting without reopening is prohibited
                RAISE EXCEPTION 'Meeting is closed or cancelled. Reopening by authorized manager required before modifications.';
            END IF;
        END IF;

        -- Meeting Closure Transition: -> 'COMPLETED'
        IF NEW.status = 'COMPLETED' AND OLD.status != 'COMPLETED' THEN
            -- Validate closure authorization
            IF NOT (
                v_is_super
                OR v_auth_role IN ('STATE_MANAGER', 'PROGRAMME_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            ) THEN
                RAISE EXCEPTION 'Unauthorized: Insufficient privileges to close meeting. Manager authorization required.';
            END IF;

            IF NEW.closure_notes IS NULL OR length(trim(NEW.closure_notes)) < 3 THEN
                RAISE EXCEPTION 'Closure notes are mandatory when marking meeting completed.';
            END IF;

            NEW.closed_at := coalesce(NEW.closed_at, CURRENT_TIMESTAMP);
            NEW.closed_by_id := coalesce(NEW.closed_by_id, v_auth_emp_id, OLD.created_by_id);
        END IF;

        -- Prevent tampering with immutable audit fields
        NEW.created_by_id := OLD.created_by_id;
        NEW.created_at := OLD.created_at;

        -- SEC-12-07: Freeze project, district, and block geographic scope after creation
        IF NOT v_is_super THEN
            IF (NEW.project_id != OLD.project_id) THEN
                RAISE EXCEPTION 'Unauthorized: Meeting project scope is immutable after creation.';
            END IF;
            IF (NEW.district_id != OLD.district_id) THEN
                RAISE EXCEPTION 'Unauthorized: Meeting district scope is immutable after creation.';
            END IF;
            IF (NEW.block_id IS DISTINCT FROM OLD.block_id) THEN
                RAISE EXCEPTION 'Unauthorized: Meeting block scope is immutable after creation.';
            END IF;
        END IF;

        RETURN NEW;
    END IF;

    RETURN NEW;
END;
$$;
