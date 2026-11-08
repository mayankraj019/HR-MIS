/**
 * BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
 * Phase 15: Reporting, Analytics, Data Exports & Executive Dashboards Types
 */

import { UserRole } from "./roles";

export type ReportCategory =
  | "ACTIVITIES"
  | "ATTENDANCE"
  | "WORKING_DAYS"
  | "LEAVE"
  | "TOURS"
  | "TRAINING"
  | "PERFORMANCE";

export interface ReportFilterParams {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  projectId?: string;
  districtId?: string;
  blockId?: string;
  employeeId?: string;
  status?: string;
  category?: string;
  department?: string;
  designation?: string;
}

export interface PaginationParams {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortDirection?: "asc" | "desc";
}

export interface PaginatedResult<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// ----------------------------------------------------------------------------
// Report Item Types
// ----------------------------------------------------------------------------

export interface ActivityReportItem {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  activityDate: string;
  activityType: string;
  durationHours: number;
  locationDescription: string;
  quantifiableOutput: string;
  projectId?: string;
  projectName?: string;
  districtName?: string;
  blockName?: string;
  hasPhoto: boolean;
}

export interface AttendanceReportItem {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  attendanceDate: string;
  attendanceType: string;
  status: string;
  checkInTime: string | null;
  checkOutTime: string | null;
  totalHours: number | null;
  isWithinGeofence: boolean;
  isRegularised: boolean;
  regularisationStatus: string | null;
}

export interface WorkingDaysReportItem {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  primaryRole: string;
  totalCalendarDays: number;
  standardWorkingDays: number;
  presentDays: number;
  fieldDutyDays: number;
  lateDays: number;
  regularisedDays: number;
  approvedLeaveDays: number;
  tourDays: number;
  unexcusedAbsenceDays: number;
  attendanceRatePercent: number;
}

export interface LeaveReportItem {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  leaveTypeCode: string;
  leaveTypeName: string;
  openingBalance: number;
  creditedDays: number;
  debitedDays: number;
  pendingDays: number;
  closingBalance: number;
}

export interface TourReportItem {
  tourPlanId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  purpose: string;
  destination: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  planStatus: string;
  hasReport: boolean;
  actualPlacesVisited: string | null;
  totalExpensesClaimed: number | null;
}

export interface TrainingReportItem {
  trainingId: string;
  trainingTitle: string;
  category: string;
  organizer: string;
  venue: string;
  startDate: string;
  endDate: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  nominationStatus: string;
  participationStatus: string | null;
  completionGrade: string | null;
  hasCertificate: boolean;
}

export interface PerformanceReportItem {
  kraId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  periodName: string;
  kraTitle: string;
  weightage: number;
  targetMetric: string;
  employeeSelfAssessment: string | null;
  managerScore: number | null;
  reviewStatus: string | null;
}

// ----------------------------------------------------------------------------
// Executive Dashboard Metrics
// ----------------------------------------------------------------------------

export interface ExecutiveDashboardMetrics {
  activeStaffCount: number;
  attendanceRatePercent: number;
  totalPresentDays: number;
  totalFieldVisits: number;
  totalDarHours: number;
  totalDarEntries: number;
  approvedLeaveDays: number;
  completedToursCount: number;
  pendingRegularisationsCount: number;
  pendingLeavesCount: number;
  activeComplianceRatePercent: number;
  reportingPeriodStart: string;
  reportingPeriodEnd: string;
}

// ----------------------------------------------------------------------------
// Export Configuration
// ----------------------------------------------------------------------------

export type ExportFormat = "CSV" | "EXCEL" | "PDF";

export interface ReportExportRequest {
  category: ReportCategory;
  format: ExportFormat;
  filters: ReportFilterParams;
  filename?: string;
  authorizedRole: UserRole;
  requestorEmployeeId: string;
}

export interface ExportColumnDef<T> {
  header: string;
  accessor: (item: T) => string | number | boolean | null | undefined;
  width?: number; // for PDF
}

