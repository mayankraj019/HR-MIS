/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Phase 12: Internal Meetings, External Stakeholder Meetings & Action Tracking Service
 *
 * Implements:
 * 1. Internal Meetings & External Stakeholder / Convergence Meetings management
 * 2. Scope-based querying (Project, District, Block)
 * 3. Participant management (Internal staff + External stakeholders without internal user accounts)
 * 4. Action items lifecycle (independent from meeting lifecycle, assignment, overdue tracking)
 * 5. Explicit meeting closure & reopening workflows with full audit stamping
 * 6. Meeting history audit trail querying
 * 7. Daily Activity (DAR) multi-link association
 * 8. Summary KPIs & reporting metrics
 */

import { supabase } from "@/lib/supabase/client";
import {
  MeetingRecord,
  MeetingParticipantRecord,
  MeetingActionItemRecord,
  MeetingHistoryRecord,
  MeetingDailyActivityRecord,
  CreateMeetingPayload,
  UpdateMeetingPayload,
  CloseMeetingPayload,
  ReopenMeetingPayload,
  CreateMeetingParticipantPayload,
  CreateActionItemPayload,
  UpdateActionItemPayload,
  MeetingFilters,
  ActionItemFilters,
  MeetingSummaryMetrics,
} from "@/types/meeting";
import { ValidationError, DatabaseError, NotFoundError } from "@/lib/errors";

export class MeetingService {
  // ==========================================================================
  // 1. MEETINGS MANAGEMENT
  // ==========================================================================

  /**
   * Fetches meetings according to authorized role and filters.
   */
  static async getMeetings(filters?: MeetingFilters): Promise<MeetingRecord[]> {
    try {
      let query = (supabase as any)
        .from("meetings")
        .select(`
          id,
          meeting_type,
          title,
          scheduled_at,
          duration_minutes,
          meeting_mode,
          location,
          purpose,
          agenda,
          discussion_notes,
          outcomes,
          decisions,
          status,
          project_id,
          district_id,
          block_id,
          community_institution_id,
          created_by_id,
          created_at,
          updated_at,
          closed_at,
          closed_by_id,
          closure_notes,
          reopened_at,
          reopened_by_id,
          reopening_notes,
          client_mutation_id,
          projects:project_id (
            project_code,
            project_name
          ),
          geographic_districts:district_id (
            district_name
          ),
          geographic_blocks:block_id (
            block_name
          ),
          community_institutions:community_institution_id (
            institution_name
          ),
          creator:created_by_id (
            full_name
          ),
          closer:closed_by_id (
            full_name
          ),
          reopener:reopened_by_id (
            full_name
          ),
          meeting_participants (
            id
          ),
          meeting_action_items (
            id,
            status
          )
        `)
        .order("scheduled_at", { ascending: false });

      if (filters?.meeting_type) {
        query = query.eq("meeting_type", filters.meeting_type);
      }
      if (filters?.status) {
        query = query.eq("status", filters.status);
      }
      if (filters?.project_id) {
        query = query.eq("project_id", filters.project_id);
      }
      if (filters?.district_id) {
        query = query.eq("district_id", filters.district_id);
      }
      if (filters?.block_id) {
        query = query.eq("block_id", filters.block_id);
      }
      if (filters?.start_date) {
        query = query.gte("scheduled_at", filters.start_date);
      }
      if (filters?.end_date) {
        query = query.lte("scheduled_at", filters.end_date);
      }
      if (filters?.search && filters.search.trim().length > 0) {
        const searchTerm = `%${filters.search.trim()}%`;
        query = query.or(`title.ilike.${searchTerm},purpose.ilike.${searchTerm},location.ilike.${searchTerm}`);
      }

      const { data, error } = await query;
      if (error) {
        throw new DatabaseError(`Failed to fetch meetings: ${error.message}`);
      }

      return (data || []).map((row: any) => {
        const participants = row.meeting_participants || [];
        const actionItems = row.meeting_action_items || [];
        const openActions = actionItems.filter(
          (a: any) => a.status === "OPEN" || a.status === "IN_PROGRESS" || a.status === "BLOCKED"
        );

        return {
          id: row.id,
          meeting_type: row.meeting_type,
          title: row.title,
          scheduled_at: row.scheduled_at,
          duration_minutes: row.duration_minutes,
          meeting_mode: row.meeting_mode,
          location: row.location,
          purpose: row.purpose,
          agenda: row.agenda,
          discussion_notes: row.discussion_notes,
          outcomes: row.outcomes,
          decisions: row.decisions,
          status: row.status,
          project_id: row.project_id,
          district_id: row.district_id,
          block_id: row.block_id,
          community_institution_id: row.community_institution_id,
          created_by_id: row.created_by_id,
          created_at: row.created_at,
          updated_at: row.updated_at,
          closed_at: row.closed_at,
          closed_by_id: row.closed_by_id,
          closure_notes: row.closure_notes,
          reopened_at: row.reopened_at,
          reopened_by_id: row.reopened_by_id,
          reopening_notes: row.reopening_notes,
          client_mutation_id: row.client_mutation_id,

          project_code: row.projects?.project_code,
          project_name: row.projects?.project_name,
          district_name: row.geographic_districts?.district_name,
          block_name: row.geographic_blocks?.block_name,
          community_institution_name: row.community_institutions?.institution_name,
          creator_name: row.creator?.full_name,
          closer_name: row.closer?.full_name,
          reopener_name: row.reopener?.full_name,

          participants_count: participants.length,
          action_items_count: actionItems.length,
          open_action_items_count: openActions.length,
        };
      });
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error fetching meetings list", { original: err });
    }
  }

  /**
   * Fetches full meeting details by ID including participants, action items, and history.
   */
  static async getMeetingById(meetingId: string): Promise<{
    meeting: MeetingRecord;
    participants: MeetingParticipantRecord[];
    actionItems: MeetingActionItemRecord[];
    history: MeetingHistoryRecord[];
    linkedActivities: MeetingDailyActivityRecord[];
  }> {
    try {
      const { data: meetingRow, error: meetingError } = await (supabase as any)
        .from("meetings")
        .select(`
          id,
          meeting_type,
          title,
          scheduled_at,
          duration_minutes,
          meeting_mode,
          location,
          purpose,
          agenda,
          discussion_notes,
          outcomes,
          decisions,
          status,
          project_id,
          district_id,
          block_id,
          community_institution_id,
          created_by_id,
          created_at,
          updated_at,
          closed_at,
          closed_by_id,
          closure_notes,
          reopened_at,
          reopened_by_id,
          reopening_notes,
          client_mutation_id,
          projects:project_id (
            project_code,
            project_name
          ),
          geographic_districts:district_id (
            district_name
          ),
          geographic_blocks:block_id (
            block_name
          ),
          community_institutions:community_institution_id (
            institution_name
          ),
          creator:created_by_id (
            full_name
          ),
          closer:closed_by_id (
            full_name
          ),
          reopener:reopened_by_id (
            full_name
          )
        `)
        .eq("id", meetingId)
        .maybeSingle();

      if (meetingError) {
        throw new DatabaseError(`Failed to fetch meeting: ${meetingError.message}`);
      }
      if (!meetingRow) {
        throw new NotFoundError(`Meeting with id ${meetingId} not found`);
      }

      // Fetch participants
      const participants = await this.getMeetingParticipants(meetingId);

      // Fetch action items
      const actionItems = await this.getActionItems({ meeting_id: meetingId });

      // Fetch history
      const history = await this.getMeetingHistory(meetingId);

      // Fetch linked daily activities
      const linkedActivities = await this.getLinkedDailyActivities(meetingId);

      const openActions = actionItems.filter(
        (a) => a.status === "OPEN" || a.status === "IN_PROGRESS" || a.status === "BLOCKED"
      );

      const meeting: MeetingRecord = {
        id: meetingRow.id,
        meeting_type: meetingRow.meeting_type,
        title: meetingRow.title,
        scheduled_at: meetingRow.scheduled_at,
        duration_minutes: meetingRow.duration_minutes,
        meeting_mode: meetingRow.meeting_mode,
        location: meetingRow.location,
        purpose: meetingRow.purpose,
        agenda: meetingRow.agenda,
        discussion_notes: meetingRow.discussion_notes,
        outcomes: meetingRow.outcomes,
        decisions: meetingRow.decisions,
        status: meetingRow.status,
        project_id: meetingRow.project_id,
        district_id: meetingRow.district_id,
        block_id: meetingRow.block_id,
        community_institution_id: meetingRow.community_institution_id,
        created_by_id: meetingRow.created_by_id,
        created_at: meetingRow.created_at,
        updated_at: meetingRow.updated_at,
        closed_at: meetingRow.closed_at,
        closed_by_id: meetingRow.closed_by_id,
        closure_notes: meetingRow.closure_notes,
        reopened_at: meetingRow.reopened_at,
        reopened_by_id: meetingRow.reopened_by_id,
        reopening_notes: meetingRow.reopening_notes,
        client_mutation_id: meetingRow.client_mutation_id,

        project_code: meetingRow.projects?.project_code,
        project_name: meetingRow.projects?.project_name,
        district_name: meetingRow.geographic_districts?.district_name,
        block_name: meetingRow.geographic_blocks?.block_name,
        community_institution_name: meetingRow.community_institutions?.institution_name,
        creator_name: meetingRow.creator?.full_name,
        closer_name: meetingRow.closer?.full_name,
        reopener_name: meetingRow.reopener?.full_name,

        participants_count: participants.length,
        action_items_count: actionItems.length,
        open_action_items_count: openActions.length,
      };

      return {
        meeting,
        participants,
        actionItems,
        history,
        linkedActivities,
      };
    } catch (err) {
      if (err instanceof NotFoundError || err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error fetching meeting details", { original: err });
    }
  }

  /**
   * Creates a new meeting.
   */
  static async createMeeting(
    payload: CreateMeetingPayload,
    authEmployeeId?: string
  ): Promise<MeetingRecord> {
    if (!payload.title || payload.title.trim().length < 3) {
      throw new ValidationError("Meeting title is mandatory (minimum 3 characters).");
    }
    if (!payload.meeting_type || !["INTERNAL", "EXTERNAL"].includes(payload.meeting_type)) {
      throw new ValidationError("Valid meeting type (INTERNAL or EXTERNAL) is required.");
    }
    if (!payload.scheduled_at) {
      throw new ValidationError("Meeting scheduled date and time is mandatory.");
    }
    if (!payload.project_id) {
      throw new ValidationError("Project mapping is mandatory for meeting tracking.");
    }
    if (!payload.district_id) {
      throw new ValidationError("Geographic district mapping is mandatory.");
    }

    try {
      const insertData: Record<string, unknown> = {
        meeting_type: payload.meeting_type,
        title: payload.title.trim(),
        scheduled_at: payload.scheduled_at,
        duration_minutes: payload.duration_minutes || null,
        meeting_mode: payload.meeting_mode || "IN_PERSON",
        location: payload.location?.trim() || null,
        purpose: payload.purpose?.trim() || null,
        agenda: payload.agenda?.trim() || null,
        discussion_notes: payload.discussion_notes?.trim() || null,
        outcomes: payload.outcomes?.trim() || null,
        decisions: payload.decisions?.trim() || null,
        status: payload.status || "SCHEDULED",
        project_id: payload.project_id,
        district_id: payload.district_id,
        block_id: payload.block_id || null,
        community_institution_id: payload.community_institution_id || null,
        created_by_id: payload.created_by_id || authEmployeeId,
        client_mutation_id: payload.client_mutation_id || null,
      };

      const { data, error } = await (supabase as any)
        .from("meetings")
        .insert(insertData)
        .select()
        .single();

      if (error) {
        throw new DatabaseError(`Failed to create meeting: ${error.message}`);
      }

      return data as MeetingRecord;
    } catch (err) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error creating meeting", { original: err });
    }
  }

  /**
   * Updates an existing meeting.
   */
  static async updateMeeting(
    meetingId: string,
    payload: UpdateMeetingPayload
  ): Promise<MeetingRecord> {
    try {
      const updateData: Record<string, unknown> = {};

      if (payload.title !== undefined) updateData.title = payload.title.trim();
      if (payload.meeting_type !== undefined) updateData.meeting_type = payload.meeting_type;
      if (payload.scheduled_at !== undefined) updateData.scheduled_at = payload.scheduled_at;
      if (payload.duration_minutes !== undefined) updateData.duration_minutes = payload.duration_minutes;
      if (payload.meeting_mode !== undefined) updateData.meeting_mode = payload.meeting_mode;
      if (payload.location !== undefined) updateData.location = payload.location?.trim() || null;
      if (payload.purpose !== undefined) updateData.purpose = payload.purpose?.trim() || null;
      if (payload.agenda !== undefined) updateData.agenda = payload.agenda?.trim() || null;
      if (payload.discussion_notes !== undefined) updateData.discussion_notes = payload.discussion_notes?.trim() || null;
      if (payload.outcomes !== undefined) updateData.outcomes = payload.outcomes?.trim() || null;
      if (payload.decisions !== undefined) updateData.decisions = payload.decisions?.trim() || null;
      if (payload.status !== undefined) updateData.status = payload.status;
      if (payload.project_id !== undefined) updateData.project_id = payload.project_id;
      if (payload.district_id !== undefined) updateData.district_id = payload.district_id;
      if (payload.block_id !== undefined) updateData.block_id = payload.block_id || null;
      if (payload.community_institution_id !== undefined) updateData.community_institution_id = payload.community_institution_id || null;
      if (payload.closure_notes !== undefined) updateData.closure_notes = payload.closure_notes;
      if (payload.reopening_notes !== undefined) updateData.reopening_notes = payload.reopening_notes;

      const { data, error } = await (supabase as any)
        .from("meetings")
        .update(updateData)
        .eq("id", meetingId)
        .select()
        .single();

      if (error) {
        throw new DatabaseError(`Failed to update meeting: ${error.message}`);
      }

      return data as MeetingRecord;
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error updating meeting", { original: err });
    }
  }

  /**
   * Explicitly closes a meeting.
   * Action items remain independent and can continue in their lifecycle.
   */
  static async closeMeeting(payload: CloseMeetingPayload): Promise<MeetingRecord> {
    if (!payload.closure_notes || payload.closure_notes.trim().length < 3) {
      throw new ValidationError("Closure notes are mandatory when marking a meeting completed.");
    }

    try {
      const updateData: Record<string, unknown> = {
        status: "COMPLETED",
        closed_at: new Date().toISOString(),
        closure_notes: payload.closure_notes.trim(),
      };
      if (payload.closed_by_id) {
        updateData.closed_by_id = payload.closed_by_id;
      }

      const { data, error } = await (supabase as any)
        .from("meetings")
        .update(updateData)
        .eq("id", payload.meeting_id)
        .select()
        .single();

      if (error) {
        throw new DatabaseError(`Failed to close meeting: ${error.message}`);
      }

      return data as MeetingRecord;
    } catch (err) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error closing meeting", { original: err });
    }
  }

  /**
   * Reopens a previously completed or cancelled meeting.
   * Requires managerial authorization (guarded by database trigger & RLS).
   */
  static async reopenMeeting(payload: ReopenMeetingPayload): Promise<MeetingRecord> {
    if (!payload.reopening_notes || payload.reopening_notes.trim().length < 3) {
      throw new ValidationError("Reopening notes explaining the rationale are mandatory.");
    }

    try {
      const updateData: Record<string, unknown> = {
        status: "SCHEDULED",
        reopened_at: new Date().toISOString(),
        reopening_notes: payload.reopening_notes.trim(),
      };
      if (payload.reopened_by_id) {
        updateData.reopened_by_id = payload.reopened_by_id;
      }

      const { data, error } = await (supabase as any)
        .from("meetings")
        .update(updateData)
        .eq("id", payload.meeting_id)
        .select()
        .single();

      if (error) {
        throw new DatabaseError(`Failed to reopen meeting: ${error.message}`);
      }

      return data as MeetingRecord;
    } catch (err) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error reopening meeting", { original: err });
    }
  }

  /**
   * Cancels a meeting with documented cancellation reason.
   */
  static async cancelMeeting(
    meetingId: string,
    cancellationReason: string,
    actorEmployeeId?: string
  ): Promise<MeetingRecord> {
    if (!cancellationReason || cancellationReason.trim().length < 3) {
      throw new ValidationError("Cancellation reason is mandatory.");
    }

    try {
      const { data, error } = await (supabase as any)
        .from("meetings")
        .update({
          status: "CANCELLED",
          closure_notes: `[CANCELLED] ${cancellationReason.trim()}`,
          closed_at: new Date().toISOString(),
          closed_by_id: actorEmployeeId || null,
        })
        .eq("id", meetingId)
        .select()
        .single();

      if (error) {
        throw new DatabaseError(`Failed to cancel meeting: ${error.message}`);
      }

      return data as MeetingRecord;
    } catch (err) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error cancelling meeting", { original: err });
    }
  }

  // ==========================================================================
  // 2. PARTICIPANTS MANAGEMENT
  // ==========================================================================

  /**
   * Fetches participants for a meeting.
   */
  static async getMeetingParticipants(meetingId: string): Promise<MeetingParticipantRecord[]> {
    try {
      const { data, error } = await (supabase as any)
        .from("meeting_participants")
        .select(`
          id,
          meeting_id,
          participant_type,
          employee_id,
          external_name,
          external_organization,
          external_designation,
          external_contact_phone,
          external_email,
          attendance_status,
          created_at,
          employees:employee_id (
            employee_code,
            full_name,
            primary_role,
            department
          )
        `)
        .eq("meeting_id", meetingId)
        .order("created_at", { ascending: true });

      if (error) {
        throw new DatabaseError(`Failed to fetch meeting participants: ${error.message}`);
      }

      return (data || []).map((row: any) => ({
        id: row.id,
        meeting_id: row.meeting_id,
        participant_type: row.participant_type,
        employee_id: row.employee_id,
        external_name: row.external_name,
        external_organization: row.external_organization,
        external_designation: row.external_designation,
        external_contact_phone: row.external_contact_phone,
        external_email: row.external_email,
        attendance_status: row.attendance_status,
        created_at: row.created_at,

        employee_name: row.employees?.full_name,
        employee_code: row.employees?.employee_code,
        employee_role: row.employees?.primary_role,
        employee_designation: row.employees?.department,
      }));
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error fetching participants", { original: err });
    }
  }

  /**
   * Adds an internal staff or external stakeholder participant.
   */
  static async addParticipant(
    payload: CreateMeetingParticipantPayload
  ): Promise<MeetingParticipantRecord> {
    if (payload.participant_type === "INTERNAL") {
      if (!payload.employee_id) {
        throw new ValidationError("Internal participant requires a valid employee reference.");
      }
    } else if (payload.participant_type === "EXTERNAL") {
      if (!payload.external_name || payload.external_name.trim().length === 0) {
        throw new ValidationError("External participant requires a valid contact name.");
      }
    } else {
      throw new ValidationError("Invalid participant type.");
    }

    try {
      const insertData = {
        meeting_id: payload.meeting_id,
        participant_type: payload.participant_type,
        employee_id: payload.participant_type === "INTERNAL" ? payload.employee_id : null,
        external_name: payload.participant_type === "EXTERNAL" ? payload.external_name?.trim() : null,
        external_organization: payload.participant_type === "EXTERNAL" ? payload.external_organization?.trim() || null : null,
        external_designation: payload.participant_type === "EXTERNAL" ? payload.external_designation?.trim() || null : null,
        external_contact_phone: payload.participant_type === "EXTERNAL" ? payload.external_contact_phone?.trim() || null : null,
        external_email: payload.participant_type === "EXTERNAL" ? payload.external_email?.trim() || null : null,
        attendance_status: payload.attendance_status || "ATTENDED",
      };

      const { data, error } = await (supabase as any)
        .from("meeting_participants")
        .insert(insertData)
        .select()
        .single();

      if (error) {
        throw new DatabaseError(`Failed to add participant: ${error.message}`);
      }

      return data as MeetingParticipantRecord;
    } catch (err) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error adding participant", { original: err });
    }
  }

  /**
   * Removes a participant from a meeting.
   */
  static async removeParticipant(participantId: string): Promise<void> {
    try {
      const { error } = await (supabase as any)
        .from("meeting_participants")
        .delete()
        .eq("id", participantId);

      if (error) {
        throw new DatabaseError(`Failed to remove participant: ${error.message}`);
      }
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error removing participant", { original: err });
    }
  }

  // ==========================================================================
  // 3. ACTION ITEMS & OVERDUE MONITORING
  // ==========================================================================

  /**
   * Fetches action items with overdue computation and filters.
   */
  static async getActionItems(filters?: ActionItemFilters): Promise<MeetingActionItemRecord[]> {
    try {
      let query = (supabase as any)
        .from("meeting_action_items")
        .select(`
          id,
          meeting_id,
          action_description,
          assigned_employee_id,
          assigned_by_id,
          due_date,
          priority,
          status,
          progress_notes,
          created_at,
          updated_at,
          completed_at,
          completed_by_id,
          completion_notes,
          client_mutation_id,
          meetings:meeting_id (
            title,
            meeting_type,
            project_id
          ),
          assigned_employee:assigned_employee_id (
            employee_code,
            full_name
          ),
          assigned_by:assigned_by_id (
            full_name
          ),
          completed_by:completed_by_id (
            full_name
          )
        `)
        .order("due_date", { ascending: true });

      if (filters?.meeting_id) {
        query = query.eq("meeting_id", filters.meeting_id);
      }
      if (filters?.assigned_employee_id) {
        query = query.eq("assigned_employee_id", filters.assigned_employee_id);
      }
      if (filters?.assigned_by_id) {
        query = query.eq("assigned_by_id", filters.assigned_by_id);
      }
      if (filters?.status) {
        query = query.eq("status", filters.status);
      }
      if (filters?.priority) {
        query = query.eq("priority", filters.priority);
      }

      const { data, error } = await query;
      if (error) {
        throw new DatabaseError(`Failed to fetch action items: ${error.message}`);
      }

      const todayStr = new Date().toISOString().slice(0, 10);

      const items: MeetingActionItemRecord[] = (data || []).map((row: any) => {
        const isNotClosed = row.status !== "COMPLETED" && row.status !== "CANCELLED";
        const isPastDue = row.due_date < todayStr;
        const isOverdue = isNotClosed && isPastDue;

        return {
          id: row.id,
          meeting_id: row.meeting_id,
          action_description: row.action_description,
          assigned_employee_id: row.assigned_employee_id,
          assigned_by_id: row.assigned_by_id,
          due_date: row.due_date,
          priority: row.priority,
          status: row.status,
          progress_notes: row.progress_notes,
          created_at: row.created_at,
          updated_at: row.updated_at,
          completed_at: row.completed_at,
          completed_by_id: row.completed_by_id,
          completion_notes: row.completion_notes,
          client_mutation_id: row.client_mutation_id,

          meeting_title: row.meetings?.title,
          meeting_type: row.meetings?.meeting_type,
          assigned_employee_name: row.assigned_employee?.full_name,
          assigned_employee_code: row.assigned_employee?.employee_code,
          assigned_by_name: row.assigned_by?.full_name,
          completed_by_name: row.completed_by?.full_name,
          is_overdue: isOverdue,
        };
      });

      if (filters?.is_overdue !== undefined) {
        return items.filter((item) => item.is_overdue === filters.is_overdue);
      }

      return items;
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error fetching action items", { original: err });
    }
  }

  /**
   * Creates an action item for a meeting.
   */
  static async createActionItem(
    payload: CreateActionItemPayload,
    authEmployeeId?: string
  ): Promise<MeetingActionItemRecord> {
    if (!payload.meeting_id) {
      throw new ValidationError("Meeting reference is mandatory for action items.");
    }
    if (!payload.action_description || payload.action_description.trim().length < 3) {
      throw new ValidationError("Action item description is mandatory (minimum 3 characters).");
    }
    if (!payload.assigned_employee_id) {
      throw new ValidationError("Action item must be assigned to an authorized employee.");
    }
    if (!payload.due_date) {
      throw new ValidationError("Action item due date is mandatory.");
    }

    try {
      const insertData: Record<string, unknown> = {
        meeting_id: payload.meeting_id,
        action_description: payload.action_description.trim(),
        assigned_employee_id: payload.assigned_employee_id,
        assigned_by_id: payload.assigned_by_id || authEmployeeId,
        due_date: payload.due_date,
        priority: payload.priority || "MEDIUM",
        status: payload.status || "OPEN",
        progress_notes: payload.progress_notes?.trim() || null,
        client_mutation_id: payload.client_mutation_id || null,
      };

      const { data, error } = await (supabase as any)
        .from("meeting_action_items")
        .insert(insertData)
        .select()
        .single();

      if (error) {
        throw new DatabaseError(`Failed to create action item: ${error.message}`);
      }

      return data as MeetingActionItemRecord;
    } catch (err) {
      if (err instanceof ValidationError || err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error creating action item", { original: err });
    }
  }

  /**
   * Updates an action item.
   * Note: Assigned employees can update progress notes and status, but reassignment
   * and due date changes require manager scope (enforced by DB trigger).
   */
  static async updateActionItem(
    actionItemId: string,
    payload: UpdateActionItemPayload,
    authEmployeeId?: string
  ): Promise<MeetingActionItemRecord> {
    try {
      const updateData: Record<string, unknown> = {};

      if (payload.action_description !== undefined) updateData.action_description = payload.action_description.trim();
      if (payload.assigned_employee_id !== undefined) updateData.assigned_employee_id = payload.assigned_employee_id;
      if (payload.due_date !== undefined) updateData.due_date = payload.due_date;
      if (payload.priority !== undefined) updateData.priority = payload.priority;
      if (payload.status !== undefined) updateData.status = payload.status;
      if (payload.progress_notes !== undefined) updateData.progress_notes = payload.progress_notes?.trim() || null;
      if (payload.completion_notes !== undefined) updateData.completion_notes = payload.completion_notes?.trim() || null;

      if (payload.status === "COMPLETED") {
        updateData.completed_at = payload.completed_at || new Date().toISOString();
        updateData.completed_by_id = payload.completed_by_id || authEmployeeId || null;
      } else if (payload.status !== undefined) {
        updateData.completed_at = null;
        updateData.completed_by_id = null;
      }

      const { data, error } = await (supabase as any)
        .from("meeting_action_items")
        .update(updateData)
        .eq("id", actionItemId)
        .select()
        .single();

      if (error) {
        throw new DatabaseError(`Failed to update action item: ${error.message}`);
      }

      return data as MeetingActionItemRecord;
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error updating action item", { original: err });
    }
  }

  /**
   * Deletes an action item.
   */
  static async deleteActionItem(actionItemId: string): Promise<void> {
    try {
      const { error } = await (supabase as any)
        .from("meeting_action_items")
        .delete()
        .eq("id", actionItemId);

      if (error) {
        throw new DatabaseError(`Failed to delete action item: ${error.message}`);
      }
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error deleting action item", { original: err });
    }
  }

  // ==========================================================================
  // 4. MEETING HISTORY AUDIT TRAIL
  // ==========================================================================

  /**
   * Fetches meeting history audit records.
   */
  static async getMeetingHistory(meetingId: string): Promise<MeetingHistoryRecord[]> {
    try {
      const { data, error } = await (supabase as any)
        .from("meeting_history")
        .select(`
          id,
          meeting_id,
          action_item_id,
          event_type,
          actor_id,
          details,
          created_at,
          actor:actor_id (
            full_name
          )
        `)
        .eq("meeting_id", meetingId)
        .order("created_at", { ascending: false });

      if (error) {
        throw new DatabaseError(`Failed to fetch meeting history: ${error.message}`);
      }

      return (data || []).map((row: any) => ({
        id: row.id,
        meeting_id: row.meeting_id,
        action_item_id: row.action_item_id,
        event_type: row.event_type,
        actor_id: row.actor_id,
        details: row.details || {},
        created_at: row.created_at,
        actor_name: row.actor?.full_name,
      }));
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error fetching meeting history", { original: err });
    }
  }

  // ==========================================================================
  // 5. DAILY ACTIVITY ASSOCIATION JUNCTION
  // ==========================================================================

  /**
   * Links a meeting to a Daily Activity (DAR) log.
   */
  static async linkDailyActivity(
    meetingId: string,
    dailyActivityId: string
  ): Promise<MeetingDailyActivityRecord> {
    try {
      const { data, error } = await (supabase as any)
        .from("meeting_daily_activities")
        .upsert(
          { meeting_id: meetingId, daily_activity_id: dailyActivityId },
          { onConflict: "meeting_id,daily_activity_id" }
        )
        .select()
        .single();

      if (error) {
        throw new DatabaseError(`Failed to link meeting to daily activity: ${error.message}`);
      }

      return data as MeetingDailyActivityRecord;
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error linking meeting to daily activity", { original: err });
    }
  }

  /**
   * Unlinks a meeting from a Daily Activity log.
   */
  static async unlinkDailyActivity(meetingId: string, dailyActivityId: string): Promise<void> {
    try {
      const { error } = await (supabase as any)
        .from("meeting_daily_activities")
        .delete()
        .match({ meeting_id: meetingId, daily_activity_id: dailyActivityId });

      if (error) {
        throw new DatabaseError(`Failed to unlink meeting from daily activity: ${error.message}`);
      }
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error unlinking meeting from daily activity", { original: err });
    }
  }

  /**
   * Fetches linked daily activities for a meeting.
   */
  static async getLinkedDailyActivities(meetingId: string): Promise<MeetingDailyActivityRecord[]> {
    try {
      const { data, error } = await (supabase as any)
        .from("meeting_daily_activities")
        .select(`
          id,
          meeting_id,
          daily_activity_id,
          created_at,
          daily_activities:daily_activity_id (
            activity_date,
            location_description,
            quantifiable_output,
            employees:employee_id (
              full_name
            )
          )
        `)
        .eq("meeting_id", meetingId);

      if (error) {
        throw new DatabaseError(`Failed to fetch linked daily activities: ${error.message}`);
      }

      return (data || []).map((row: any) => ({
        id: row.id,
        meeting_id: row.meeting_id,
        daily_activity_id: row.daily_activity_id,
        created_at: row.created_at,
        activity_date: row.daily_activities?.activity_date,
        activity_description: row.daily_activities?.location_description,
        employee_name: row.daily_activities?.employees?.full_name,
      }));
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error fetching linked daily activities", { original: err });
    }
  }

  // ==========================================================================
  // 6. DASHBOARD & SUMMARY METRICS
  // ==========================================================================

  /**
   * Computes KPI summary metrics for meetings and action items.
   */
  static async getDashboardMetrics(filters?: {
    projectId?: string;
    districtId?: string;
    employeeId?: string;
  }): Promise<MeetingSummaryMetrics> {
    try {
      const meetings = await this.getMeetings({
        project_id: filters?.projectId,
        district_id: filters?.districtId,
      });

      const actionItems = await this.getActionItems({
        project_id: filters?.projectId,
        assigned_employee_id: filters?.employeeId,
      });

      const internalMeetings = meetings.filter((m) => m.meeting_type === "INTERNAL").length;
      const externalMeetings = meetings.filter((m) => m.meeting_type === "EXTERNAL").length;
      const scheduledMeetings = meetings.filter(
        (m) => m.status === "SCHEDULED" || m.status === "IN_PROGRESS"
      ).length;
      const completedMeetings = meetings.filter((m) => m.status === "COMPLETED").length;

      const openActionItems = actionItems.filter(
        (a) => a.status === "OPEN" || a.status === "IN_PROGRESS" || a.status === "BLOCKED"
      ).length;
      const overdueActionItems = actionItems.filter((a) => a.is_overdue).length;
      const completedActionItems = actionItems.filter((a) => a.status === "COMPLETED").length;

      return {
        total_meetings: meetings.length,
        internal_meetings: internalMeetings,
        external_meetings: externalMeetings,
        scheduled_meetings: scheduledMeetings,
        completed_meetings: completedMeetings,
        total_action_items: actionItems.length,
        open_action_items: openActionItems,
        overdue_action_items: overdueActionItems,
        completed_action_items: completedActionItems,
      };
    } catch (err) {
      if (err instanceof DatabaseError) throw err;
      throw new DatabaseError("Error computing meeting metrics", { original: err });
    }
  }
}
