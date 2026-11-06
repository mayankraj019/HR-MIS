/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Module: Tour Planning & Tour Reports Domain Types
 */

import { ApprovalStatus } from "./database";

export interface ExpenseItem {
  category: "TRAVEL" | "LODGING" | "FOOD" | "INCIDENTAL" | "OTHER";
  description: string;
  amount: number;
  receiptStoragePath?: string | null;
}

export interface TourPlanRow {
  id: string;
  employee_id: string;
  project_id: string | null;
  district_id: string | null;
  purpose: string;
  destination: string;
  destinations: string[] | null;
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  planned_activities: string;
  estimated_budget: number;
  approval_status: ApprovalStatus;
  approved_by_id: string | null;
  reviewed_at: string | null;
  review_remarks: string | null;
  district_approved_by_id?: string | null;
  district_approved_at?: string | null;
  district_review_remarks?: string | null;
  programme_approved_by_id?: string | null;
  programme_approved_at?: string | null;
  programme_review_remarks?: string | null;
  submitted_at: string | null;
  client_mutation_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateTourPlanPayload {
  employeeId: string;
  projectId?: string | null;
  districtId?: string | null;
  purpose: string;
  destination: string;
  destinations?: string[];
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  plannedActivities: string;
  estimatedBudget?: number;
  approvalStatus?: "DRAFT" | "SUBMITTED";
}

export interface ReviewTourPlanPayload {
  planId: string;
  reviewerEmployeeId: string;
  action: "APPROVE" | "REJECT" | "RETURN_FOR_CORRECTION";
  remarks?: string;
}

export interface TourReportRow {
  id: string;
  tour_plan_id: string;
  employee_id: string;
  project_id: string | null;
  district_id: string | null;
  actual_start_date: string | null;
  actual_end_date: string | null;
  actual_places_visited: string;
  actual_activities_summary: string;
  outcomes: string;
  differences_from_plan: string | null;
  total_expenses_claimed: number;
  expense_breakdown: ExpenseItem[] | null;
  expense_receipt_storage_path: string | null;
  latitude: number | null;
  longitude: number | null;
  location_capture_status: "CAPTURED" | "PERMISSION_DENIED" | "UNAVAILABLE" | "SKIPPED";
  approval_status: ApprovalStatus;
  approved_by_id: string | null;
  reviewed_at: string | null;
  review_remarks: string | null;
  submitted_at: string | null;
  client_mutation_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateTourReportPayload {
  tourPlanId: string;
  employeeId: string;
  projectId?: string | null;
  districtId?: string | null;
  actualStartDate: string;
  actualEndDate: string;
  actualPlacesVisited: string;
  actualActivitiesSummary: string;
  outcomes: string;
  differencesFromPlan?: string | null;
  totalExpensesClaimed: number;
  expenseBreakdown?: ExpenseItem[];
  expenseReceiptStoragePath?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  locationCaptureStatus?: "CAPTURED" | "PERMISSION_DENIED" | "UNAVAILABLE" | "SKIPPED";
  approvalStatus?: "DRAFT" | "SUBMITTED";
  receiptFile?: File | null;
}

export interface ReviewTourReportPayload {
  reportId: string;
  reviewerEmployeeId: string;
  action: "APPROVE" | "REJECT" | "RETURN_FOR_CORRECTION";
  remarks?: string;
}

export interface TourPlanWithDetails extends TourPlanRow {
  employee?: {
    id: string;
    employee_code: string;
    full_name: string;
    designation?: string;
    department?: string;
  };
  reviewer?: {
    id: string;
    full_name: string;
  } | null;
  district_reviewer?: {
    id: string;
    full_name: string;
  } | null;
  programme_reviewer?: {
    id: string;
    full_name: string;
  } | null;
  project?: {
    id: string;
    project_name: string;
    project_code: string;
  } | null;
  district?: {
    id: string;
    district_name: string;
    district_code: string;
  } | null;
  report?: TourReportRow | null;
}

export interface TourReportWithDetails extends TourReportRow {
  employee?: {
    id: string;
    employee_code: string;
    full_name: string;
    designation?: string;
    department?: string;
  };
  reviewer?: {
    id: string;
    full_name: string;
  } | null;
  tour_plan?: TourPlanRow | null;
  project?: {
    id: string;
    project_name: string;
  } | null;
  district?: {
    id: string;
    district_name: string;
  } | null;
}

export interface TourFilters {
  employeeId?: string;
  projectId?: string;
  districtId?: string;
  startDate?: string;
  endDate?: string;
  approvalStatus?: ApprovalStatus;
  searchQuery?: string;
}

