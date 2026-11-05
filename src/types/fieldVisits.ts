/**
-- BAIF Swayamshree Project 2.0 (SSP 2.0) HR MIS
-- Module: Field Visit Management Domain Types
*/

import { ApprovalStatus } from "./database";

export type LocationCaptureStatus =
  | "CAPTURED"
  | "PERMISSION_DENIED"
  | "UNAVAILABLE"
  | "SKIPPED";

export interface FieldVisitRow {
  id: string;
  employee_id: string;
  project_id: string;
  visit_date: string; // YYYY-MM-DD
  district_id: string;
  block_id: string;
  village_id: string | null;
  location_name: string | null;
  purpose: string;
  activity_undertaken: string;
  community_institution_id: string | null;
  beneficiary_details: string | null;
  beneficiaries_met_count: number;
  persons_met: string;
  outcome: string;
  latitude: number | null;
  longitude: number | null;
  accuracy_radius_meters: number;
  location_capture_status: LocationCaptureStatus;
  photo_storage_path: string | null;
  photo_caption: string | null;
  planned_activity_id: string | null;
  tour_report_id: string | null;
  approval_status: ApprovalStatus;
  reviewed_by_id: string | null;
  reviewed_at: string | null;
  review_remarks: string | null;
  submitted_at: string | null;
  client_mutation_id: string | null;
  server_received_at?: string;
  created_at: string;
  updated_at: string;
}

export interface CreateFieldVisitPayload {
  employeeId: string;
  projectId?: string;
  visitDate: string; // YYYY-MM-DD
  districtId: string;
  blockId: string;
  villageId?: string | null;
  locationName?: string | null;
  purpose: string;
  activityUndertaken: string;
  communityInstitutionId?: string | null;
  beneficiaryDetails?: string | null;
  beneficiariesMetCount?: number;
  personsMet: string;
  outcome: string;
  latitude?: number | null;
  longitude?: number | null;
  accuracyRadiusMeters?: number;
  locationCaptureStatus?: LocationCaptureStatus;
  photoStoragePath?: string | null;
  photoCaption?: string | null;
  plannedActivityId?: string | null;
  tourReportId?: string | null;
  approvalStatus?: "DRAFT" | "SUBMITTED";
  photoFile?: File | null;
}

export interface ReviewFieldVisitPayload {
  visitId: string;
  reviewerEmployeeId: string;
  action: "APPROVE" | "REJECT" | "RETURN_FOR_CORRECTION";
  remarks?: string;
}

export interface FieldVisitWithDetails extends FieldVisitRow {
  employee?: {
    id: string;
    employee_code: string;
    full_name: string;
    designation?: string;
  };
  reviewer?: {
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
  block?: {
    id: string;
    block_name: string;
    block_code: string;
  } | null;
  village?: {
    id: string;
    village_name: string;
    village_code: string;
  } | null;
  community_institution?: {
    id: string;
    institution_name: string;
    institution_type: string;
    registration_code: string;
  } | null;
}

export interface FieldVisitFilters {
  employeeId?: string;
  projectId?: string;
  districtId?: string;
  blockId?: string;
  startDate?: string;
  endDate?: string;
  approvalStatus?: ApprovalStatus;
  searchQuery?: string;
}

