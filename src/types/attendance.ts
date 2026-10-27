/**
 * Attendance & Geofencing Domain Types
 * Enterprise HR MIS: Swayamshree Project 2.0 (BAIF Gujarat)
 */

import {
  AttendanceType,
  AttendanceStatus,
  WorkLocationType,
  ApprovalStatus,
  Database,
} from "./database";

export type { AttendanceType, AttendanceStatus, WorkLocationType, ApprovalStatus };

export type AttendanceRecordRow = Database["public"]["Tables"]["attendance_records"]["Row"];
export type AttendanceRecordInsert = Database["public"]["Tables"]["attendance_records"]["Insert"];
export type AttendanceRegularisationRow = Database["public"]["Tables"]["attendance_regularisations"]["Row"];
export type AttendanceRegularisationInsert = Database["public"]["Tables"]["attendance_regularisations"]["Insert"];

export type TodayAttendanceState =
  | "IDLE"
  | "PUNCHED_IN"
  | "PUNCHED_OUT"
  | "REGULARISED"
  | "LEAVE"
  | "TOUR";

export interface TodayAttendanceSummary {
  state: TodayAttendanceState;
  record: AttendanceRecordRow | null;
  checkInTimeFormatted: string | null;
  checkOutTimeFormatted: string | null;
  totalHours: number | null;
  workLocationType: WorkLocationType;
  isWithinGeofence: boolean;
  nearestOfficeName: string | null;
  canCheckIn: boolean;
  canCheckOut: boolean;
  canRegularise: boolean;
}

export interface AttendanceFilterParams {
  employeeId?: string;
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  status?: AttendanceStatus | "ALL";
  workLocationType?: WorkLocationType | "ALL";
  scopeDistrictId?: string;
  scopeBlockId?: string;
}

export interface MonthlyAttendanceMetrics {
  month: number;
  year: number;
  totalCalendarDays: number;
  totalWorkingDays: number;
  presentDays: number;
  lateDays: number;
  halfDays: number;
  absentDays: number;
  regularisedDays: number;
  officeDays: number;
  fieldDays: number;
  averageWorkingHours: number;
  complianceRatePercent: number;
}

export interface SubmitCheckInPayload {
  employeeId: string;
  attendanceDate: string; // YYYY-MM-DD
  workLocationType: WorkLocationType;
  latitude: number;
  longitude: number;
  accuracyRadiusMeters: number;
  isWithinGeofence: boolean;
  distanceFromOfficeMeters?: number | null;
  isMockLocation?: boolean;
  deviceId?: string;
  verificationNotes?: string;
}

export interface SubmitCheckOutPayload {
  employeeId: string;
  attendanceDate: string; // YYYY-MM-DD
  latitude: number;
  longitude: number;
  accuracyRadiusMeters: number;
  verificationNotes?: string;
}

export interface SubmitRegularisationPayload {
  employeeId: string;
  attendanceDate: string; // YYYY-MM-DD
  workLocationType: WorkLocationType;
  requestedCheckIn?: string; // ISO string
  requestedCheckOut?: string; // ISO string
  reason: string;
}

export interface ReviewRegularisationPayload {
  id: string;
  action: "APPROVE" | "REJECT";
  managerEmployeeId: string;
  rejectionReason?: string;
}

export interface HydratedRegularisation extends AttendanceRegularisationRow {
  employeeCode?: string;
  employeeName?: string;
  designation?: string;
  department?: string;
  approvedByName?: string;
}

export interface TeamAttendanceRow extends AttendanceRecordRow {
  employeeCode: string;
  employeeName: string;
  designation: string;
  department: string;
  baseLocation: string | null;
}
