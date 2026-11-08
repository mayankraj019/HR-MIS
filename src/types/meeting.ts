/**
 * Domain types for Phase 12 - Internal Meetings, External Stakeholder Meetings & Action Tracking
 * Reconciled with Migration 20261108000002_phase12_meetings_and_action_tracking.sql
 *
 * NOTE: Strictly conforms to rural data protection policies.
 * External stakeholder participation is tracked without provisioning internal system accounts.
 * No sensitive PII (Aadhaar, PAN, Bank Details, Religion, Caste, Health data) is collected.
 */

export type MeetingType = "INTERNAL" | "EXTERNAL";

export type MeetingMode = "IN_PERSON" | "VIRTUAL" | "HYBRID";

export type MeetingStatus =
  | "DRAFT"
  | "SCHEDULED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED";

export type ParticipantType = "INTERNAL" | "EXTERNAL";

export type AttendanceStatus = "INVITED" | "ATTENDED" | "ABSENT" | "EXCUSED";

export type ActionItemPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export type ActionItemStatus =
  | "OPEN"
  | "IN_PROGRESS"
  | "BLOCKED"
  | "COMPLETED"
  | "CANCELLED";

export type MeetingEventType =
  | "CREATED"
  | "UPDATED"
  | "STATUS_CHANGED"
  | "PARTICIPANT_ADDED"
  | "PARTICIPANT_REMOVED"
  | "ACTION_CREATED"
  | "ACTION_REASSIGNED"
  | "ACTION_STATUS_CHANGED"
  | "CLOSED"
  | "REOPENED"
  | "CANCELLED";

export interface MeetingRecord {
  id: string;
  meeting_type: MeetingType;
  title: string;
  scheduled_at: string;
  duration_minutes: number | null;
  meeting_mode: MeetingMode;
  location: string | null;
  purpose: string | null;
  agenda: string | null;
  discussion_notes: string | null;
  outcomes: string | null;
  decisions: string | null;
  status: MeetingStatus;
  project_id: string;
  district_id: string;
  block_id: string | null;
  community_institution_id: string | null;
  created_by_id: string;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  closed_by_id: string | null;
  closure_notes: string | null;
  reopened_at: string | null;
  reopened_by_id: string | null;
  reopening_notes: string | null;
  client_mutation_id: string | null;

  // Joined display attributes
  project_name?: string;
  project_code?: string;
  district_name?: string;
  block_name?: string;
  community_institution_name?: string;
  creator_name?: string;
  closer_name?: string;
  reopener_name?: string;

  // Aggregate metrics
  participants_count?: number;
  action_items_count?: number;
  open_action_items_count?: number;
}

export interface MeetingParticipantRecord {
  id: string;
  meeting_id: string;
  participant_type: ParticipantType;
  employee_id: string | null;
  external_name: string | null;
  external_organization: string | null;
  external_designation: string | null;
  external_contact_phone: string | null;
  external_email: string | null;
  attendance_status: AttendanceStatus;
  created_at: string;

  // Joined employee fields for internal participants
  employee_name?: string;
  employee_code?: string;
  employee_role?: string;
  employee_designation?: string;
}

export interface MeetingActionItemRecord {
  id: string;
  meeting_id: string;
  action_description: string;
  assigned_employee_id: string;
  assigned_by_id: string;
  due_date: string; // YYYY-MM-DD
  priority: ActionItemPriority;
  status: ActionItemStatus;
  progress_notes: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  completed_by_id: string | null;
  completion_notes: string | null;
  client_mutation_id: string | null;

  // Joined attributes
  meeting_title?: string;
  meeting_type?: MeetingType;
  assigned_employee_name?: string;
  assigned_employee_code?: string;
  assigned_by_name?: string;
  completed_by_name?: string;

  // Computed helper
  is_overdue?: boolean;
}

export interface MeetingHistoryRecord {
  id: string;
  meeting_id: string;
  action_item_id: string | null;
  event_type: MeetingEventType;
  actor_id: string | null;
  details: Record<string, unknown>;
  created_at: string;

  // Joined display fields
  actor_name?: string;
}

export interface MeetingDailyActivityRecord {
  id: string;
  meeting_id: string;
  daily_activity_id: string;
  created_at: string;

  // Joined display fields
  activity_date?: string;
  activity_description?: string;
  employee_name?: string;
}

export interface CreateMeetingPayload {
  meeting_type: MeetingType;
  title: string;
  scheduled_at: string;
  duration_minutes?: number | null;
  meeting_mode?: MeetingMode;
  location?: string | null;
  purpose?: string | null;
  agenda?: string | null;
  discussion_notes?: string | null;
  outcomes?: string | null;
  decisions?: string | null;
  status?: MeetingStatus;
  project_id: string;
  district_id: string;
  block_id?: string | null;
  community_institution_id?: string | null;
  created_by_id?: string;
  client_mutation_id?: string | null;
}

export interface UpdateMeetingPayload {
  meeting_type?: MeetingType;
  title?: string;
  scheduled_at?: string;
  duration_minutes?: number | null;
  meeting_mode?: MeetingMode;
  location?: string | null;
  purpose?: string | null;
  agenda?: string | null;
  discussion_notes?: string | null;
  outcomes?: string | null;
  decisions?: string | null;
  status?: MeetingStatus;
  project_id?: string;
  district_id?: string;
  block_id?: string | null;
  community_institution_id?: string | null;
  closure_notes?: string | null;
  reopening_notes?: string | null;
}

export interface CloseMeetingPayload {
  meeting_id: string;
  closure_notes: string;
  closed_by_id?: string;
}

export interface ReopenMeetingPayload {
  meeting_id: string;
  reopening_notes: string;
  reopened_by_id?: string;
}

export interface CreateMeetingParticipantPayload {
  meeting_id: string;
  participant_type: ParticipantType;
  employee_id?: string | null;
  external_name?: string | null;
  external_organization?: string | null;
  external_designation?: string | null;
  external_contact_phone?: string | null;
  external_email?: string | null;
  attendance_status?: AttendanceStatus;
}

export interface CreateActionItemPayload {
  meeting_id: string;
  action_description: string;
  assigned_employee_id: string;
  assigned_by_id?: string;
  due_date: string; // YYYY-MM-DD
  priority?: ActionItemPriority;
  status?: ActionItemStatus;
  progress_notes?: string | null;
  client_mutation_id?: string | null;
}

export interface UpdateActionItemPayload {
  action_description?: string;
  assigned_employee_id?: string;
  due_date?: string;
  priority?: ActionItemPriority;
  status?: ActionItemStatus;
  progress_notes?: string | null;
  completion_notes?: string | null;
  completed_at?: string | null;
  completed_by_id?: string | null;
}

export interface MeetingFilters {
  meeting_type?: MeetingType;
  status?: MeetingStatus;
  project_id?: string;
  district_id?: string;
  block_id?: string;
  start_date?: string;
  end_date?: string;
  search?: string;
}

export interface ActionItemFilters {
  meeting_id?: string;
  assigned_employee_id?: string;
  assigned_by_id?: string;
  status?: ActionItemStatus;
  priority?: ActionItemPriority;
  is_overdue?: boolean;
  project_id?: string;
}

export interface MeetingSummaryMetrics {
  total_meetings: number;
  internal_meetings: number;
  external_meetings: number;
  scheduled_meetings: number;
  completed_meetings: number;
  total_action_items: number;
  open_action_items: number;
  overdue_action_items: number;
  completed_action_items: number;
}

