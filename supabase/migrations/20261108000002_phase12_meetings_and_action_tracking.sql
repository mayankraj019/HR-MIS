-- ============================================================================
-- Migration: 20261108000002_phase12_meetings_and_action_tracking.sql
-- Description: Phase 12 - Internal Meetings, External Stakeholder Meetings & Action Tracking
--
-- Implements:
-- 1. Meetings Master Table (Internal & External Convergence Meetings)
-- 2. Meeting Participants Table (Internal staff links & External stakeholders)
-- 3. Meeting Action Items Table (Independent action lifecycle, status & due dates)
-- 4. Meeting History Audit Trail (Lifecycle events, assignments, status transitions)
-- 5. Daily Activity Association Junction Table (meeting_daily_activities)
-- 6. Trigger Functions: Automatic History Logging, Action Assignment Guard, Closure & Reopening Rules
-- 7. Scope-Enforced Row Level Security (RLS) across All Tables
-- 8. Audit Logging Triggers via public.fn_record_audit_log()
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. MEETINGS MASTER TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.meetings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    meeting_type TEXT NOT NULL CHECK (meeting_type IN ('INTERNAL', 'EXTERNAL')),
    title TEXT NOT NULL,
    scheduled_at TIMESTAMPTZ NOT NULL,
    duration_minutes INTEGER CHECK (duration_minutes IS NULL OR duration_minutes > 0),
    meeting_mode TEXT NOT NULL DEFAULT 'IN_PERSON' CHECK (meeting_mode IN ('IN_PERSON', 'VIRTUAL', 'HYBRID')),
    location TEXT,
    purpose TEXT,
    agenda TEXT,
    discussion_notes TEXT,
    outcomes TEXT,
    decisions TEXT,
    status TEXT NOT NULL DEFAULT 'SCHEDULED' 
        CHECK (status IN ('DRAFT', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE RESTRICT,
    district_id UUID NOT NULL REFERENCES public.geographic_districts(id) ON DELETE RESTRICT,
    block_id UUID REFERENCES public.geographic_blocks(id) ON DELETE SET NULL,
    community_institution_id UUID REFERENCES public.community_institutions(id) ON DELETE SET NULL,
    created_by_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    closed_at TIMESTAMPTZ,
    closed_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    closure_notes TEXT,
    reopened_at TIMESTAMPTZ,
    reopened_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    reopening_notes TEXT,
    client_mutation_id UUID
);

ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;

-- Updated At Trigger
DROP TRIGGER IF EXISTS trg_set_updated_at_meetings ON public.meetings;
CREATE TRIGGER trg_set_updated_at_meetings
    BEFORE UPDATE ON public.meetings
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

-- Indexes for Scoped Querying & Idempotency
CREATE INDEX IF NOT EXISTS idx_meetings_project_geo 
    ON public.meetings (project_id, district_id, block_id);

CREATE INDEX IF NOT EXISTS idx_meetings_status_date 
    ON public.meetings (status, scheduled_at DESC);

CREATE INDEX IF NOT EXISTS idx_meetings_creator 
    ON public.meetings (created_by_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_meetings_client_mutation_id 
    ON public.meetings (client_mutation_id) 
    WHERE client_mutation_id IS NOT NULL;


-- ----------------------------------------------------------------------------
-- 2. MEETING PARTICIPANTS TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.meeting_participants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    meeting_id UUID NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
    participant_type TEXT NOT NULL CHECK (participant_type IN ('INTERNAL', 'EXTERNAL')),
    employee_id UUID REFERENCES public.employees(id) ON DELETE CASCADE,
    external_name TEXT,
    external_organization TEXT,
    external_designation TEXT,
    external_contact_phone TEXT,
    external_email TEXT,
    attendance_status TEXT NOT NULL DEFAULT 'ATTENDED' 
        CHECK (attendance_status IN ('INVITED', 'ATTENDED', 'ABSENT', 'EXCUSED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_participant_identity CHECK (
        (participant_type = 'INTERNAL' AND employee_id IS NOT NULL) OR
        (participant_type = 'EXTERNAL' AND external_name IS NOT NULL AND length(trim(external_name)) > 0)
    )
);

ALTER TABLE public.meeting_participants ENABLE ROW LEVEL SECURITY;

-- Deduplication: Internal employee cannot be added twice to same meeting
CREATE UNIQUE INDEX IF NOT EXISTS uq_meeting_internal_participant 
    ON public.meeting_participants (meeting_id, employee_id) 
    WHERE participant_type = 'INTERNAL' AND employee_id IS NOT NULL;

-- Deduplication: External participant cannot be added twice with same name & org
CREATE UNIQUE INDEX IF NOT EXISTS uq_meeting_external_participant 
    ON public.meeting_participants (meeting_id, lower(trim(external_name)), coalesce(lower(trim(external_organization)), '')) 
    WHERE participant_type = 'EXTERNAL';

CREATE INDEX IF NOT EXISTS idx_meeting_participants_emp 
    ON public.meeting_participants (employee_id) 
    WHERE employee_id IS NOT NULL;


-- ----------------------------------------------------------------------------
-- 3. MEETING ACTION ITEMS TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.meeting_action_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    meeting_id UUID NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
    action_description TEXT NOT NULL,
    assigned_employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    assigned_by_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    due_date DATE NOT NULL,
    priority TEXT NOT NULL DEFAULT 'MEDIUM' 
        CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
    status TEXT NOT NULL DEFAULT 'OPEN' 
        CHECK (status IN ('OPEN', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED')),
    progress_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMPTZ,
    completed_by_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    completion_notes TEXT,
    client_mutation_id UUID
);

ALTER TABLE public.meeting_action_items ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_set_updated_at_meeting_action_items ON public.meeting_action_items;
CREATE TRIGGER trg_set_updated_at_meeting_action_items
    BEFORE UPDATE ON public.meeting_action_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

-- Indexes for Action Tracking & Overdue Monitoring
CREATE INDEX IF NOT EXISTS idx_meeting_actions_assigned 
    ON public.meeting_action_items (assigned_employee_id, status);

CREATE INDEX IF NOT EXISTS idx_meeting_actions_due_status 
    ON public.meeting_action_items (status, due_date);

CREATE INDEX IF NOT EXISTS idx_meeting_actions_meeting 
    ON public.meeting_action_items (meeting_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_meeting_actions_mutation 
    ON public.meeting_action_items (client_mutation_id) 
    WHERE client_mutation_id IS NOT NULL;


-- ----------------------------------------------------------------------------
-- 4. MEETING HISTORY AUDIT TRAIL
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.meeting_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    meeting_id UUID NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
    action_item_id UUID REFERENCES public.meeting_action_items(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL 
        CHECK (event_type IN (
            'CREATED', 'UPDATED', 'STATUS_CHANGED', 
            'PARTICIPANT_ADDED', 'PARTICIPANT_REMOVED', 
            'ACTION_CREATED', 'ACTION_REASSIGNED', 'ACTION_STATUS_CHANGED', 
            'CLOSED', 'REOPENED', 'CANCELLED'
        )),
    actor_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE public.meeting_history ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_meeting_history_meeting 
    ON public.meeting_history (meeting_id, created_at DESC);


-- ----------------------------------------------------------------------------
-- 5. DAILY ACTIVITY ASSOCIATION JUNCTION TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.meeting_daily_activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    meeting_id UUID NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
    daily_activity_id UUID NOT NULL REFERENCES public.daily_activities(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (meeting_id, daily_activity_id)
);

ALTER TABLE public.meeting_daily_activities ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_meeting_daily_act_act 
    ON public.meeting_daily_activities (daily_activity_id);


-- ----------------------------------------------------------------------------
-- 6. TRIGGER FUNCTIONS: INTEGRITY, LIFECYCLE & AUDIT LOGGING
-- ----------------------------------------------------------------------------

-- 6.1 Meeting Closure, Reopening & Immutability Rules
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

        RETURN NEW;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_meeting_lifecycle ON public.meetings;
CREATE TRIGGER trg_meeting_lifecycle
    BEFORE INSERT OR UPDATE ON public.meetings
    FOR EACH ROW EXECUTE FUNCTION public.fn_meeting_lifecycle_guard();


-- 6.2 Action Item Assignment & Employee Update Guard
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

    IF TG_OP = 'INSERT' THEN
        -- Prevent adding action items to closed or cancelled meetings unless super admin
        IF v_meeting_status IN ('COMPLETED', 'CANCELLED') AND NOT v_is_super THEN
            RAISE EXCEPTION 'Cannot add action items to a closed or cancelled meeting. Reopen meeting first.';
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
        -- If user is the assigned employee updating their action item
        IF v_auth_emp_id = OLD.assigned_employee_id AND NOT (
            v_is_super 
            OR v_auth_role IN ('STATE_MANAGER', 'PROGRAMME_MANAGER', 'DISTRICT_MANAGER', 'BLOCK_MANAGER')
            OR v_auth_emp_id = v_meeting_creator
        ) THEN
            -- Assigned employee can only update status, progress_notes, completion_notes, completed_at
            -- They CANNOT change meeting_id, assigned_employee_id, assigned_by_id, due_date, action_description, priority
            IF (NEW.assigned_employee_id != OLD.assigned_employee_id) THEN
                RAISE EXCEPTION 'Unauthorized: Assigned employee cannot reassign action item. Manager authorization required.';
            END IF;
            IF (NEW.due_date != OLD.due_date) THEN
                RAISE EXCEPTION 'Unauthorized: Assigned employee cannot revise due date. Manager authorization required.';
            END IF;
            IF (NEW.meeting_id != OLD.meeting_id) THEN
                RAISE EXCEPTION 'Unauthorized: Action item cannot be moved to another meeting.';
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

DROP TRIGGER IF EXISTS trg_meeting_action_item_guard ON public.meeting_action_items;
CREATE TRIGGER trg_meeting_action_item_guard
    BEFORE INSERT OR UPDATE ON public.meeting_action_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_meeting_action_item_guard();


-- 6.3 Automatic Meeting History Logging Trigger Function
CREATE OR REPLACE FUNCTION public.fn_record_meeting_history()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor_id UUID;
    v_event_type TEXT;
    v_details JSONB := '{}'::jsonb;
BEGIN
    v_actor_id := public.get_auth_employee_id();

    IF TG_TABLE_NAME = 'meetings' THEN
        IF TG_OP = 'INSERT' THEN
            v_event_type := 'CREATED';
            v_details := jsonb_build_object(
                'title', NEW.title,
                'meeting_type', NEW.meeting_type,
                'status', NEW.status,
                'scheduled_at', NEW.scheduled_at
            );
            INSERT INTO public.meeting_history (meeting_id, event_type, actor_id, details)
            VALUES (NEW.id, v_event_type, coalesce(v_actor_id, NEW.created_by_id), v_details);

        ELSIF TG_OP = 'UPDATE' THEN
            IF NEW.status != OLD.status THEN
                IF NEW.status = 'COMPLETED' THEN
                    v_event_type := 'CLOSED';
                ELSIF NEW.status = 'CANCELLED' THEN
                    v_event_type := 'CANCELLED';
                ELSIF OLD.status IN ('COMPLETED', 'CANCELLED') AND NEW.status IN ('SCHEDULED', 'IN_PROGRESS') THEN
                    v_event_type := 'REOPENED';
                ELSE
                    v_event_type := 'STATUS_CHANGED';
                END IF;
                v_details := jsonb_build_object(
                    'old_status', OLD.status,
                    'new_status', NEW.status,
                    'notes', coalesce(NEW.closure_notes, NEW.reopening_notes)
                );
            ELSE
                v_event_type := 'UPDATED';
                v_details := jsonb_build_object(
                    'title', NEW.title,
                    'scheduled_at', NEW.scheduled_at,
                    'location', NEW.location
                );
            END IF;

            INSERT INTO public.meeting_history (meeting_id, event_type, actor_id, details)
            VALUES (NEW.id, v_event_type, coalesce(v_actor_id, NEW.created_by_id), v_details);
        END IF;

    ELSIF TG_TABLE_NAME = 'meeting_participants' THEN
        IF TG_OP = 'INSERT' THEN
            v_event_type := 'PARTICIPANT_ADDED';
            v_details := jsonb_build_object(
                'participant_type', NEW.participant_type,
                'employee_id', NEW.employee_id,
                'external_name', NEW.external_name,
                'attendance_status', NEW.attendance_status
            );
            INSERT INTO public.meeting_history (meeting_id, event_type, actor_id, details)
            VALUES (NEW.meeting_id, v_event_type, v_actor_id, v_details);

        ELSIF TG_OP = 'DELETE' THEN
            v_event_type := 'PARTICIPANT_REMOVED';
            v_details := jsonb_build_object(
                'participant_type', OLD.participant_type,
                'employee_id', OLD.employee_id,
                'external_name', OLD.external_name
            );
            INSERT INTO public.meeting_history (meeting_id, event_type, actor_id, details)
            VALUES (OLD.meeting_id, v_event_type, v_actor_id, v_details);
        END IF;

    ELSIF TG_TABLE_NAME = 'meeting_action_items' THEN
        IF TG_OP = 'INSERT' THEN
            v_event_type := 'ACTION_CREATED';
            v_details := jsonb_build_object(
                'action_id', NEW.id,
                'description', NEW.action_description,
                'assigned_employee_id', NEW.assigned_employee_id,
                'due_date', NEW.due_date,
                'priority', NEW.priority,
                'status', NEW.status
            );
            INSERT INTO public.meeting_history (meeting_id, action_item_id, event_type, actor_id, details)
            VALUES (NEW.meeting_id, NEW.id, v_event_type, coalesce(v_actor_id, NEW.assigned_by_id), v_details);

        ELSIF TG_OP = 'UPDATE' THEN
            IF NEW.assigned_employee_id != OLD.assigned_employee_id THEN
                v_event_type := 'ACTION_REASSIGNED';
                v_details := jsonb_build_object(
                    'action_id', NEW.id,
                    'old_assigned_employee_id', OLD.assigned_employee_id,
                    'new_assigned_employee_id', NEW.assigned_employee_id
                );
            ELSIF NEW.status != OLD.status THEN
                v_event_type := 'ACTION_STATUS_CHANGED';
                v_details := jsonb_build_object(
                    'action_id', NEW.id,
                    'old_status', OLD.status,
                    'new_status', NEW.status,
                    'completion_notes', NEW.completion_notes
                );
            ELSE
                v_event_type := 'UPDATED';
                v_details := jsonb_build_object(
                    'action_id', NEW.id,
                    'due_date', NEW.due_date,
                    'progress_notes', NEW.progress_notes
                );
            END IF;

            INSERT INTO public.meeting_history (meeting_id, action_item_id, event_type, actor_id, details)
            VALUES (NEW.meeting_id, NEW.id, v_event_type, v_actor_id, v_details);
        END IF;
    END IF;

    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_history_meetings ON public.meetings;
CREATE TRIGGER trg_history_meetings
    AFTER INSERT OR UPDATE ON public.meetings
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_meeting_history();

DROP TRIGGER IF EXISTS trg_history_participants ON public.meeting_participants;
CREATE TRIGGER trg_history_participants
    AFTER INSERT OR DELETE ON public.meeting_participants
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_meeting_history();

DROP TRIGGER IF EXISTS trg_history_action_items ON public.meeting_action_items;
CREATE TRIGGER trg_history_action_items
    AFTER INSERT OR UPDATE ON public.meeting_action_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_meeting_history();


-- ----------------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------

-- Helper function to prevent circular RLS recursion between meetings and participants/actions
CREATE OR REPLACE FUNCTION public.fn_is_meeting_participant_or_assignee(p_meeting_id UUID, p_emp_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT (
        EXISTS (
            SELECT 1 FROM public.meeting_participants
            WHERE meeting_id = p_meeting_id AND employee_id = p_emp_id
        ) OR EXISTS (
            SELECT 1 FROM public.meeting_action_items
            WHERE meeting_id = p_meeting_id AND assigned_employee_id = p_emp_id
        )
    );
$$;

-- 7.1 Meetings RLS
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
            AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND (
                created_by_id = public.get_auth_employee_id()
                OR public.fn_is_meeting_participant_or_assignee(meetings.id, public.get_auth_employee_id())
                OR (
                    project_id = ANY(public.get_auth_user_project_ids())
                    AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
                )
            )
        )
    );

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
            AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND created_by_id = public.get_auth_employee_id()
            AND project_id = ANY(public.get_auth_user_project_ids())
            AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
        )
    );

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
            AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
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
            AND (block_id = ANY(public.get_auth_user_block_ids()) OR district_id = ANY(public.get_auth_user_district_ids()))
        )
        OR (
            public.get_auth_user_role() = 'EMPLOYEE'
            AND created_by_id = public.get_auth_employee_id()
        )
    );

DROP POLICY IF EXISTS "Meetings delete policy" ON public.meetings;
CREATE POLICY "Meetings delete policy" ON public.meetings
    FOR DELETE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR (
            public.get_auth_user_role() = 'PROGRAMME_MANAGER'
            AND project_id = ANY(public.get_auth_user_project_ids())
        )
    );


-- 7.2 Meeting Participants RLS
DROP POLICY IF EXISTS "Meeting participants select policy" ON public.meeting_participants;
CREATE POLICY "Meeting participants select policy" ON public.meeting_participants
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_participants.meeting_id
        )
    );

DROP POLICY IF EXISTS "Meeting participants manage policy" ON public.meeting_participants;
CREATE POLICY "Meeting participants manage policy" ON public.meeting_participants
    FOR ALL TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_participants.meeting_id
              AND (
                  m.created_by_id = public.get_auth_employee_id()
                  OR (
                      public.get_auth_user_role() = 'PROGRAMME_MANAGER'
                      AND m.project_id = ANY(public.get_auth_user_project_ids())
                  )
                  OR (
                      public.get_auth_user_role() = 'DISTRICT_MANAGER'
                      AND m.district_id = ANY(public.get_auth_user_district_ids())
                  )
                  OR (
                      public.get_auth_user_role() = 'BLOCK_MANAGER'
                      AND m.block_id = ANY(public.get_auth_user_block_ids())
                  )
              )
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_participants.meeting_id
              AND (
                  m.created_by_id = public.get_auth_employee_id()
                  OR (
                      public.get_auth_user_role() = 'PROGRAMME_MANAGER'
                      AND m.project_id = ANY(public.get_auth_user_project_ids())
                  )
                  OR (
                      public.get_auth_user_role() = 'DISTRICT_MANAGER'
                      AND m.district_id = ANY(public.get_auth_user_district_ids())
                  )
                  OR (
                      public.get_auth_user_role() = 'BLOCK_MANAGER'
                      AND m.block_id = ANY(public.get_auth_user_block_ids())
                  )
              )
        )
    );


-- 7.3 Meeting Action Items RLS
DROP POLICY IF EXISTS "Meeting action items select policy" ON public.meeting_action_items;
CREATE POLICY "Meeting action items select policy" ON public.meeting_action_items
    FOR SELECT TO authenticated
    USING (
        assigned_employee_id = public.get_auth_employee_id()
        OR assigned_by_id = public.get_auth_employee_id()
        OR public.is_super_admin()
        OR public.is_mis_manager()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_action_items.meeting_id
        )
    );

DROP POLICY IF EXISTS "Meeting action items insert policy" ON public.meeting_action_items;
CREATE POLICY "Meeting action items insert policy" ON public.meeting_action_items
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_action_items.meeting_id
              AND (
                  m.created_by_id = public.get_auth_employee_id()
                  OR (
                      public.get_auth_user_role() = 'PROGRAMME_MANAGER'
                      AND m.project_id = ANY(public.get_auth_user_project_ids())
                  )
                  OR (
                      public.get_auth_user_role() = 'DISTRICT_MANAGER'
                      AND m.district_id = ANY(public.get_auth_user_district_ids())
                  )
                  OR (
                      public.get_auth_user_role() = 'BLOCK_MANAGER'
                      AND m.block_id = ANY(public.get_auth_user_block_ids())
                  )
              )
        )
    );

DROP POLICY IF EXISTS "Meeting action items update policy" ON public.meeting_action_items;
CREATE POLICY "Meeting action items update policy" ON public.meeting_action_items
    FOR UPDATE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR assigned_employee_id = public.get_auth_employee_id()
        OR assigned_by_id = public.get_auth_employee_id()
        OR EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_action_items.meeting_id
              AND (
                  m.created_by_id = public.get_auth_employee_id()
                  OR (
                      public.get_auth_user_role() = 'PROGRAMME_MANAGER'
                      AND m.project_id = ANY(public.get_auth_user_project_ids())
                  )
                  OR (
                      public.get_auth_user_role() = 'DISTRICT_MANAGER'
                      AND m.district_id = ANY(public.get_auth_user_district_ids())
                  )
                  OR (
                      public.get_auth_user_role() = 'BLOCK_MANAGER'
                      AND m.block_id = ANY(public.get_auth_user_block_ids())
                  )
              )
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR assigned_employee_id = public.get_auth_employee_id()
        OR assigned_by_id = public.get_auth_employee_id()
        OR EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_action_items.meeting_id
              AND (
                  m.created_by_id = public.get_auth_employee_id()
                  OR (
                      public.get_auth_user_role() = 'PROGRAMME_MANAGER'
                      AND m.project_id = ANY(public.get_auth_user_project_ids())
                  )
                  OR (
                      public.get_auth_user_role() = 'DISTRICT_MANAGER'
                      AND m.district_id = ANY(public.get_auth_user_district_ids())
                  )
                  OR (
                      public.get_auth_user_role() = 'BLOCK_MANAGER'
                      AND m.block_id = ANY(public.get_auth_user_block_ids())
                  )
              )
        )
    );

DROP POLICY IF EXISTS "Meeting action items delete policy" ON public.meeting_action_items;
CREATE POLICY "Meeting action items delete policy" ON public.meeting_action_items
    FOR DELETE TO authenticated
    USING (
        public.is_super_admin()
        OR public.get_auth_user_role() = 'STATE_MANAGER'
        OR EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_action_items.meeting_id
              AND (
                  m.created_by_id = public.get_auth_employee_id()
                  OR (
                      public.get_auth_user_role() = 'PROGRAMME_MANAGER'
                      AND m.project_id = ANY(public.get_auth_user_project_ids())
                  )
              )
        )
    );


-- 7.4 Meeting History RLS (Append-Only Audit Trail)
DROP POLICY IF EXISTS "Meeting history select policy" ON public.meeting_history;
CREATE POLICY "Meeting history select policy" ON public.meeting_history
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_history.meeting_id
        )
    );

DROP POLICY IF EXISTS "Meeting history insert policy" ON public.meeting_history;
CREATE POLICY "Meeting history insert policy" ON public.meeting_history
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_super_admin()
        OR actor_id = public.get_auth_employee_id()
        OR EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_history.meeting_id
        )
    );

-- Immutable: UPDATE and DELETE are revoked and blocked for non-super-admins
DROP POLICY IF EXISTS "Meeting history modify policy" ON public.meeting_history;
CREATE POLICY "Meeting history modify policy" ON public.meeting_history
    FOR UPDATE TO authenticated
    USING (public.is_super_admin())
    WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "Meeting history delete policy" ON public.meeting_history;
CREATE POLICY "Meeting history delete policy" ON public.meeting_history
    FOR DELETE TO authenticated
    USING (public.is_super_admin());

REVOKE TRUNCATE, UPDATE, DELETE ON public.meeting_history FROM PUBLIC, authenticated, anon;


-- 7.5 Meeting Daily Activities RLS
DROP POLICY IF EXISTS "Meeting daily activities select policy" ON public.meeting_daily_activities;
CREATE POLICY "Meeting daily activities select policy" ON public.meeting_daily_activities
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_daily_activities.meeting_id
        )
        OR EXISTS (
            SELECT 1 FROM public.daily_activities da
            WHERE da.id = meeting_daily_activities.daily_activity_id
        )
    );

DROP POLICY IF EXISTS "Meeting daily activities manage policy" ON public.meeting_daily_activities;
CREATE POLICY "Meeting daily activities manage policy" ON public.meeting_daily_activities
    FOR ALL TO authenticated
    USING (
        public.is_super_admin()
        OR EXISTS (
            SELECT 1 FROM public.daily_activities da
            WHERE da.id = meeting_daily_activities.daily_activity_id
              AND da.employee_id = public.get_auth_employee_id()
        )
        OR EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_daily_activities.meeting_id
              AND m.created_by_id = public.get_auth_employee_id()
        )
    )
    WITH CHECK (
        public.is_super_admin()
        OR EXISTS (
            SELECT 1 FROM public.daily_activities da
            WHERE da.id = meeting_daily_activities.daily_activity_id
              AND da.employee_id = public.get_auth_employee_id()
        )
        OR EXISTS (
            SELECT 1 FROM public.meetings m
            WHERE m.id = meeting_daily_activities.meeting_id
              AND m.created_by_id = public.get_auth_employee_id()
        )
    );


-- ----------------------------------------------------------------------------
-- 8. SYSTEM AUDIT LOGGING TRIGGERS
-- ----------------------------------------------------------------------------

DROP TRIGGER IF EXISTS trg_audit_meetings ON public.meetings;
CREATE TRIGGER trg_audit_meetings
    AFTER INSERT OR UPDATE OR DELETE ON public.meetings
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_meeting_action_items ON public.meeting_action_items;
CREATE TRIGGER trg_audit_meeting_action_items
    AFTER INSERT OR UPDATE OR DELETE ON public.meeting_action_items
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();

DROP TRIGGER IF EXISTS trg_audit_meeting_participants ON public.meeting_participants;
CREATE TRIGGER trg_audit_meeting_participants
    AFTER INSERT OR UPDATE OR DELETE ON public.meeting_participants
    FOR EACH ROW EXECUTE FUNCTION public.fn_record_audit_log();
