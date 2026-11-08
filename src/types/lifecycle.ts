/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Phase 13: Employee Lifecycle, Onboarding & Exit Management Domain Types
 */

import { UserRole } from "./roles";

export type OnboardingStatus =
  | "NOT_STARTED"
  | "IN_PROGRESS"
  | "PENDING_REVIEW"
  | "COMPLETED"
  | "CANCELLED";

export type ExitStatus =
  | "INITIATED"
  | "IN_PROGRESS"
  | "PENDING_CLEARANCE"
  | "PENDING_REVIEW"
  | "COMPLETED"
  | "CANCELLED";

export type ClearanceDepartment = "DEPARTMENT" | "FINANCE" | "ADMINISTRATION";

export type LifecycleTransitionType =
  | "ONBOARDING_INITIATED"
  | "ROLE_ASSIGNED"
  | "ACCOUNT_ACTIVATED"
  | "EXIT_INITIATED"
  | "ACCOUNT_DEACTIVATED"
  | "ACCOUNT_SUSPENDED"
  | "STATUS_CHANGED";

export interface OnboardingCaseRecord {
  id: string;
  employee_id: string;
  status: OnboardingStatus;
  joining_date: string;
  designation: string;
  department: string | null;
  assigned_project_id: string | null;
  assigned_district_id: string | null;
  assigned_block_id: string | null;
  reporting_manager_id: string | null;
  approved_role: UserRole;
  induction_completed: boolean;
  induction_completed_at: string | null;
  coordinator_id: string | null;
  notes: string | null;
  completed_at: string | null;
  completed_by_id: string | null;
  client_mutation_id?: string | null;
  created_at: string;
  updated_at: string;
  // Joined relation metadata
  employee?: {
    id: string;
    employee_code: string;
    full_name: string;
    official_email: string;
    phone_number: string;
    designation: string;
    primary_role: UserRole;
    is_active: boolean;
  };
  reporting_manager?: {
    id: string;
    full_name: string;
    employee_code: string;
  };
  project?: {
    id: string;
    name: string;
    code: string;
  };
  checklist_items?: OnboardingChecklistItemRecord[];
}

export interface OnboardingChecklistItemRecord {
  id: string;
  onboarding_case_id: string;
  item_code: string;
  title: string;
  is_mandatory: boolean;
  is_completed: boolean;
  completed_at: string | null;
  completed_by_id: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  completed_by?: {
    id: string;
    full_name: string;
    employee_code: string;
  };
}

export interface InitiateOnboardingPayload {
  employee_id: string;
  joining_date: string;
  designation: string;
  department?: string;
  assigned_project_id?: string;
  assigned_district_id?: string;
  assigned_block_id?: string;
  reporting_manager_id?: string;
  approved_role?: UserRole;
  coordinator_id?: string;
  notes?: string;
  checklist_templates?: Array<{ item_code: string; title: string; is_mandatory: boolean }>;
  client_mutation_id?: string;
}

export interface UpdateOnboardingPayload {
  case_id: string;
  status?: OnboardingStatus;
  designation?: string;
  department?: string;
  assigned_project_id?: string;
  assigned_district_id?: string;
  assigned_block_id?: string;
  reporting_manager_id?: string;
  approved_role?: UserRole;
  induction_completed?: boolean;
  coordinator_id?: string;
  notes?: string;
}

export interface CompleteChecklistItemPayload {
  item_id: string;
  is_completed: boolean;
  notes?: string;
}

export interface EmployeeExitCaseRecord {
  id: string;
  employee_id: string;
  status: ExitStatus;
  resignation_date: string;
  last_working_day: string;
  notice_period_days: number;
  exit_reason: string | null;
  handover_completed: boolean;
  asset_return_completed: boolean;
  exit_interview_completed: boolean;
  department_clearance: boolean;
  finance_clearance: boolean;
  admin_clearance: boolean;
  clearance_notes: string | null;
  initiated_by_id: string;
  completed_at: string | null;
  completed_by_id: string | null;
  client_mutation_id?: string | null;
  created_at: string;
  updated_at: string;
  // Joined relation metadata
  employee?: {
    id: string;
    employee_code: string;
    full_name: string;
    official_email: string;
    designation: string;
    primary_role: UserRole;
    is_active: boolean;
  };
  initiator?: {
    id: string;
    full_name: string;
    employee_code: string;
  };
  clearance_items?: ExitClearanceItemRecord[];
}

export interface ExitClearanceItemRecord {
  id: string;
  exit_case_id: string;
  department: ClearanceDepartment;
  item_description: string;
  is_cleared: boolean;
  cleared_by_id: string | null;
  cleared_at: string | null;
  remarks: string | null;
  created_at: string;
  updated_at: string;
  cleared_by?: {
    id: string;
    full_name: string;
    employee_code: string;
  };
}

export interface InitiateExitPayload {
  employee_id: string;
  resignation_date: string;
  last_working_day: string;
  notice_period_days?: number;
  exit_reason?: string;
  clearance_notes?: string;
  clearance_templates?: Array<{ department: ClearanceDepartment; item_description: string }>;
  client_mutation_id?: string;
}

export interface UpdateExitClearancePayload {
  case_id: string;
  handover_completed?: boolean;
  asset_return_completed?: boolean;
  exit_interview_completed?: boolean;
  department_clearance?: boolean;
  finance_clearance?: boolean;
  admin_clearance?: boolean;
  clearance_notes?: string;
}

export interface SignClearanceItemPayload {
  item_id: string;
  is_cleared: boolean;
  remarks?: string;
}

export interface LifecycleTransitionRecord {
  id: string;
  employee_id: string;
  transition_type: LifecycleTransitionType;
  previous_status: string | null;
  new_status: string;
  reason: string | null;
  performed_by_id: string | null;
  created_at: string;
  performed_by?: {
    id: string;
    full_name: string;
    employee_code: string;
  };
}

