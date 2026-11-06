/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * KRA, Performance & Employee Self-Assessment Domain Types
 */

export type PerformancePeriodType = "QUARTERLY" | "HALF_YEARLY" | "ANNUAL";
export type PerformancePeriodStatus =
  | "OPEN"
  | "SELF_ASSESSMENT_ACTIVE"
  | "MANAGER_REVIEW_ACTIVE"
  | "LOCKED"
  | "CLOSED";

export type PerformanceReviewStatus =
  | "DRAFT"
  | "SELF_ASSESSMENT_SUBMITTED"
  | "MANAGER_REVIEWED"
  | "COMPLETED"
  | "LOCKED";

export interface PerformancePeriodRow {
  id: string;
  period_name: string;
  period_type: PerformancePeriodType;
  start_date: string;
  end_date: string;
  is_active: boolean;
  status: PerformancePeriodStatus;
  created_at: string;
  updated_at: string;
}

export interface EmployeeKraRow {
  id: string;
  employee_id: string;
  assigned_by_id: string;
  period_id: string;
  kra_title: string;
  description: string | null;
  target_metric: string;
  weightage: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PerformanceReviewRow {
  id: string;
  employee_id: string;
  period_id: string;
  reviewer_id: string | null;
  status: PerformanceReviewStatus;
  self_assessment_submitted_at: string | null;
  self_achievements_summary: string | null;
  self_assessment_comments: string | null;
  self_rating: string | null;
  manager_reviewed_at: string | null;
  manager_review_comments: string | null;
  manager_rating: string | null;
  locked_at: string | null;
  locked_by_id: string | null;
  client_mutation_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface KraReviewItemRow {
  id: string;
  performance_review_id: string;
  kra_id: string;
  employee_achievement: string | null;
  employee_self_remarks: string | null;
  manager_assessment: string | null;
  manager_remarks: string | null;
  created_at: string;
  updated_at: string;
}

export interface PerformanceHistoryRow {
  id: string;
  review_id: string;
  employee_id: string;
  period_id: string;
  action: string;
  previous_status: string | null;
  new_status: string;
  performed_by_id: string;
  notes: string | null;
  created_at: string;
}

export interface AssignKraPayload {
  employeeId: string;
  assignedById: string;
  periodId: string;
  kraTitle: string;
  description?: string;
  targetMetric: string;
  weightage?: number;
}

export interface SubmitSelfAssessmentPayload {
  reviewId?: string;
  employeeId: string;
  periodId: string;
  selfAchievementsSummary: string;
  selfAssessmentComments: string;
  selfRating?: string;
  clientMutationId?: string;
  kraAchievements?: {
    kraId: string;
    achievement: string;
    selfRemarks?: string;
  }[];
}

export interface SubmitManagerReviewPayload {
  reviewId: string;
  reviewerId: string;
  managerReviewComments: string;
  managerRating?: string;
  kraAssessments?: {
    kraId: string;
    assessment: string;
    managerRemarks?: string;
  }[];
}

export interface PerformanceReviewWithDetails extends PerformanceReviewRow {
  employee?: {
    id: string;
    employee_code: string;
    full_name: string;
    designation?: string;
    department?: string;
  };
  reviewer?: {
    id: string;
    employee_code: string;
    full_name: string;
    designation?: string;
  };
  period?: PerformancePeriodRow;
  kras?: (EmployeeKraRow & {
    reviewItem?: KraReviewItemRow;
  })[];
  history?: PerformanceHistoryRow[];
}

