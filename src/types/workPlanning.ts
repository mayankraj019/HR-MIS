/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Phase 7: Work Planning, Task Management & Daily Activities Domain Types
 */

// ----------------------------------------------------------------------------
// 1. WORK PLANNING TYPES
// ----------------------------------------------------------------------------
export type PlanType = "WEEKLY" | "MONTHLY";

export type WorkPlanApprovalStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "APPROVED"
  | "RETURNED_FOR_CORRECTION"
  | "REJECTED"
  | "CANCELLED";

export type PlannedActivityStatus =
  | "PLANNED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED"
  | "DEFERRED";

export interface WorkPlanRow {
  id: string;
  employee_id: string;
  project_id: string | null;
  district_id: string | null;
  block_id: string | null;
  title: string;
  plan_type: PlanType;
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  objectives: string | null;
  approval_status: WorkPlanApprovalStatus;
  submitted_at: string | null;
  reviewed_by_id: string | null;
  reviewed_at: string | null;
  review_remarks: string | null;
  client_mutation_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlannedActivityRow {
  id: string;
  work_plan_id: string;
  assigned_task_id: string | null;
  title: string;
  activity_type: string;
  planned_date: string; // YYYY-MM-DD
  planned_end_date: string | null;
  target_metric: string | null;
  expected_output: string;
  location_description: string | null;
  status: PlannedActivityStatus;
  created_at: string;
  updated_at: string;
}

export interface WorkPlanWithActivities extends WorkPlanRow {
  planned_activities: PlannedActivityRow[];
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
  project?: {
    id: string;
    name: string;
  } | null;
  district?: {
    id: string;
    name: string;
  } | null;
  block?: {
    id: string;
    name: string;
  } | null;
}

export interface CreatePlannedActivityPayload {
  title: string;
  activityType: string;
  plannedDate: string;
  plannedEndDate?: string;
  targetMetric?: string;
  expectedOutput: string;
  locationDescription?: string;
  assignedTaskId?: string;
}

export interface CreateWorkPlanPayload {
  employeeId: string;
  title: string;
  planType: PlanType;
  startDate: string;
  endDate: string;
  objectives?: string;
  projectId?: string;
  districtId?: string;
  blockId?: string;
  plannedActivities: CreatePlannedActivityPayload[];
}

export interface ReviewWorkPlanPayload {
  planId: string;
  reviewerEmployeeId: string;
  action: "APPROVE" | "RETURN_FOR_CORRECTION" | "REJECT";
  reviewRemarks?: string;
}

// ----------------------------------------------------------------------------
// 2. TASK MANAGEMENT TYPES
// ----------------------------------------------------------------------------
export type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export type TaskStatus =
  | "PENDING"
  | "IN_PROGRESS"
  | "ON_HOLD"
  | "SUBMITTED_FOR_REVIEW"
  | "RETURNED_FOR_CORRECTION"
  | "COMPLETED"
  | "OVERDUE"
  | "CANCELLED";

export interface TaskRow {
  id: string;
  employee_id: string;
  assigned_by_id: string;
  project_id: string | null;
  district_id: string | null;
  block_id: string | null;
  title: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  due_date: string; // YYYY-MM-DD
  start_date: string | null;
  expected_output: string | null;
  completion_criteria: string | null;
  completion_evidence_url: string | null;
  completed_at: string | null;
  completion_notes: string | null;
  reviewed_by_id: string | null;
  reviewed_at: string | null;
  review_remarks: string | null;
  client_mutation_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskProgressUpdateRow {
  id: string;
  task_id: string;
  employee_id: string;
  progress_percentage: number;
  work_performed: string;
  blockers: string | null;
  notes: string | null;
  attachment_url: string | null;
  created_at: string;
}

export interface TaskWithDetails extends TaskRow {
  progress_updates?: TaskProgressUpdateRow[];
  is_overdue?: boolean;
  assignee?: {
    id: string;
    employee_code: string;
    full_name: string;
    designation?: string;
  };
  assigner?: {
    id: string;
    employee_code: string;
    full_name: string;
  };
  project?: {
    id: string;
    name: string;
  } | null;
  district?: {
    id: string;
    name: string;
  } | null;
  block?: {
    id: string;
    name: string;
  } | null;
}

export interface CreateTaskPayload {
  title: string;
  description?: string;
  employeeId: string; // Assignee
  assignedById: string; // Assigner
  priority: TaskPriority;
  dueDate: string;
  startDate?: string;
  projectId?: string;
  districtId?: string;
  blockId?: string;
  expectedOutput?: string;
  completionCriteria?: string;
}

export interface RecordProgressPayload {
  taskId: string;
  employeeId: string;
  progressPercentage: number;
  workPerformed: string;
  blockers?: string;
  notes?: string;
  attachmentUrl?: string;
  submitForReview?: boolean;
}

export interface ReviewTaskPayload {
  taskId: string;
  reviewerEmployeeId: string;
  action: "APPROVE_COMPLETION" | "RETURN_FOR_CORRECTION" | "CANCEL";
  reviewRemarks?: string;
}

// ----------------------------------------------------------------------------
// 3. DAILY ACTIVITIES TYPES
// ----------------------------------------------------------------------------
export type DailyActivityApprovalStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "APPROVED"
  | "REJECTED";

export interface DailyActivityRow {
  id: string;
  employee_id: string;
  project_id: string;
  activity_date: string; // YYYY-MM-DD
  activity_type: string;
  duration_hours: number;
  location_description: string;
  quantifiable_output: string;
  work_plan_id: string | null;
  planned_activity_id: string | null;
  assigned_task_id: string | null;
  field_visit_id: string | null;
  tour_plan_id: string | null;
  district_id: string | null;
  block_id: string | null;
  remarks: string | null;
  latitude: number | null;
  longitude: number | null;
  photo_storage_path: string | null;
  is_late_submission: boolean;
  approval_status: DailyActivityApprovalStatus;
  reviewed_by_id: string | null;
  reviewed_at: string | null;
  review_remarks: string | null;
  is_archived: boolean;
  client_mutation_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface DailyActivityWithDetails extends DailyActivityRow {
  employee?: {
    id: string;
    employee_code: string;
    full_name: string;
    designation?: string;
  };
  project?: {
    id: string;
    name: string;
  } | null;
  task?: {
    id: string;
    title: string;
    status: string;
  } | null;
  work_plan?: {
    id: string;
    title: string;
    plan_type: string;
  } | null;
}

export interface CreateDailyActivityPayload {
  employeeId: string;
  activityDate: string;
  activityType: string;
  durationHours: number;
  locationDescription: string;
  quantifiableOutput: string;
  projectId?: string;
  workPlanId?: string;
  plannedActivityId?: string;
  assignedTaskId?: string;
  fieldVisitId?: string;
  tourPlanId?: string;
  districtId?: string;
  blockId?: string;
  remarks?: string;
  latitude?: number | null;
  longitude?: number | null;
  photoStoragePath?: string | null;
}

// ----------------------------------------------------------------------------
// 4. REPORTING & AGGREGATION METRICS
// ----------------------------------------------------------------------------
export interface ActivityAggregationMetrics {
  totalActivitiesCount: number;
  distinctTasksCount: number;
  distinctWorkPlansCount: number;
  totalDurationHours: number;
  averageHoursPerActivity: number;
  completedTasksCount: number;
  approvedPlansCount: number;
}

export interface EmployeeActivitySummary {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  designation: string;
  department: string;
  activitiesCount: number;
  distinctTasksCount: number;
  totalDurationHours: number;
  averageHoursPerDay: number;
}

export interface DateWiseActivitySummary {
  date: string;
  activitiesCount: number;
  totalDurationHours: number;
  distinctEmployeesCount: number;
}
