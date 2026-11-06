/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Leave Management Domain Types
 */

import { ApprovalStatus, LeaveTransactionType } from "./database";

export interface LeaveTypeRow {
  id: string;
  code: string;
  name: string;
  annual_quota: number;
  carry_forward_allowed: boolean;
  description: string | null;
  max_consecutive_days: number | null;
  allow_half_day: boolean;
  allow_negative_balance: boolean;
  requires_approval: boolean;
  color_code: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface LeaveRequestRow {
  id: string;
  employee_id: string;
  leave_type_id: string;
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  total_days: number;
  is_half_day: boolean;
  half_day_session: "FIRST_HALF" | "SECOND_HALF" | null;
  is_regularisation: boolean;
  regularisation_reason: string | null;
  reason: string;
  approval_status: ApprovalStatus;
  approved_by_id: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
  created_by: string | null;
  client_mutation_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface LeaveLedgerRow {
  id: string;
  employee_id: string;
  leave_type_id: string;
  transaction_type: LeaveTransactionType;
  days: number;
  balance_after: number | null;
  reference_id: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export interface LeaveBalanceSummary {
  leave_type_id: string;
  leave_code: string;
  leave_name: string;
  annual_quota: number;
  allocated_days: number;
  debited_days: number;
  credited_days: number;
  available_balance: number;
  color_code: string | null;
}

export interface CreateLeaveRequestPayload {
  employeeId: string;
  leaveTypeId: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  totalDays: number;
  isHalfDay?: boolean;
  halfDaySession?: "FIRST_HALF" | "SECOND_HALF" | null;
  reason: string;
  isRegularisation?: boolean;
  regularisationReason?: string | null;
  approvalStatus?: "DRAFT" | "SUBMITTED";
}

export interface ReviewLeaveRequestPayload {
  requestId: string;
  reviewerEmployeeId: string;
  action: "APPROVE" | "REJECT" | "REGULARISE";
  remarks?: string;
}

export interface LeaveRequestWithDetails extends LeaveRequestRow {
  employee?: {
    id: string;
    employee_code: string;
    full_name: string;
    designation?: string;
    department?: string;
  };
  leave_type?: LeaveTypeRow;
  reviewer?: {
    id: string;
    full_name: string;
  } | null;
}

export interface LeaveFilters {
  employeeId?: string;
  leaveTypeId?: string;
  startDate?: string;
  endDate?: string;
  approvalStatus?: ApprovalStatus;
  searchQuery?: string;
}

