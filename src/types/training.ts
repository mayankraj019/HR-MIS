/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Training and Capacity Building Domain Types
 */

import { TrainingNominationStatus, TrainingStatus } from "./database";

export type TrainingPriority = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type TrainingNeedStatus = "IDENTIFIED" | "UNDER_REVIEW" | "APPROVED" | "REJECTED" | "FULFILLED";
export type TrainingCompletionStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED" | "NOT_COMPLETED";

export interface TrainingRow {
  id: string;
  title: string;
  description: string | null;
  project_id: string | null;
  organizer: string;
  trainer_name: string | null;
  venue: string;
  start_date: string;
  end_date: string;
  duration_days: number | null;
  duration_hours: number | null;
  outcomes: string | null;
  certificate_template_url: string | null;
  status: TrainingStatus;
  training_category: string | null;
  max_participants: number | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface TrainingNeedRow {
  id: string;
  employee_id: string;
  identified_by_id: string;
  skill_gap_or_topic: string;
  justification: string;
  priority: TrainingPriority;
  proposed_timeline: string | null;
  status: TrainingNeedStatus;
  reviewed_by_id: string | null;
  reviewed_at: string | null;
  review_remarks: string | null;
  fulfilled_training_id: string | null;
  client_mutation_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface TrainingNominationRow {
  id: string;
  training_id: string;
  employee_id: string;
  nominated_by_id: string | null;
  justification: string | null;
  status: TrainingNominationStatus;
  reviewed_by_id: string | null;
  reviewed_at: string | null;
  client_mutation_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface TrainingParticipationRow {
  id: string;
  training_id: string;
  employee_id: string;
  attendance_status: "PRESENT" | "ABSENT" | "PARTIAL";
  completion_status: TrainingCompletionStatus;
  completion_grade: string | null;
  feedback: string | null;
  outcomes_achieved: string | null;
  certificate_storage_path: string | null;
  verified_by_id: string | null;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateTrainingPayload {
  title: string;
  description?: string;
  projectId?: string;
  organizer: string;
  trainerName?: string;
  venue: string;
  startDate: string;
  endDate: string;
  durationDays?: number;
  durationHours?: number;
  outcomes?: string;
  trainingCategory?: string;
  maxParticipants?: number;
  certificateTemplateUrl?: string;
}

export interface IdentifyTrainingNeedPayload {
  employeeId: string;
  skillGapOrTopic: string;
  justification: string;
  priority?: TrainingPriority;
  proposedTimeline?: string;
  clientMutationId?: string;
}

export interface ReviewTrainingNeedPayload {
  needId: string;
  action: "APPROVE" | "REJECT";
  reviewRemarks?: string;
  fulfilledTrainingId?: string;
}

export interface NominateEmployeePayload {
  trainingId: string;
  employeeId: string;
  justification?: string;
  clientMutationId?: string;
}

export interface RecordParticipationPayload {
  trainingId: string;
  employeeId: string;
  attendanceStatus: "PRESENT" | "ABSENT" | "PARTIAL";
  completionStatus: TrainingCompletionStatus;
  completionGrade?: string;
  feedback?: string;
  outcomesAchieved?: string;
  certificateStoragePath?: string;
}

export interface TrainingWithDetails extends TrainingRow {
  nominations_count?: number;
  participations_count?: number;
}

export interface TrainingNeedWithDetails extends TrainingNeedRow {
  employee?: {
    id: string;
    employee_code: string;
    full_name: string;
    designation?: string;
  };
  identified_by?: {
    id: string;
    employee_code: string;
    full_name: string;
  };
}

