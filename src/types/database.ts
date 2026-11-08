/**
 * Database schema definitions for Enterprise HR MIS (PostgreSQL 16+ on Supabase)
 * Fully reconciled with Phase 2 Data Foundation Integrity & Audit Hardening Migration.
 */

import { UserRole } from "./roles";

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type AttendanceType = "MORNING_CHECKIN" | "EVENING_CHECKOUT" | "FIELD_LOCATION";
export type AttendanceStatus = "PRESENT" | "LATE" | "HALF_DAY" | "ABSENT" | "ON_LEAVE" | "ON_TOUR";
export type WorkLocationType = "OFFICE" | "FIELD";
export type ApprovalStatus = "DRAFT" | "SUBMITTED" | "PENDING_PROGRAMME_APPROVAL" | "APPROVED" | "REJECTED" | "CANCELLED" | "RETURNED_FOR_CORRECTION" | "REGULARISED";
export type LeaveTransactionType = "ALLOCATION" | "DEBIT" | "CREDIT" | "EXPIRY";
export type SystemAuditAction = "INSERT" | "UPDATE" | "DELETE";

export type TrainingStatus = "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
export type TrainingNominationStatus = "NOMINATED" | "APPROVED" | "REJECTED" | "ATTENDED" | "WITHDRAWN";
export type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";
export type TaskStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED" | "OVERDUE" | "CANCELLED" | "ON_HOLD" | "SUBMITTED_FOR_REVIEW" | "RETURNED_FOR_CORRECTION";
export type PlanType = "WEEKLY" | "MONTHLY";
export type CommunityInstitutionType = "SHG" | "FPO" | "VO" | "FARMER_CLUB" | "CLUSTER";
export type BeneficiaryCategory = "LIVELIHOODS" | "AGRICULTURE" | "LIVESTOCK" | "WATERSHED" | "WOMEN_EMPOWERMENT" | "SKILL_DEVELOPMENT";
export type ActivityLinkageType = "FIELD_VISIT" | "DAILY_ACTIVITY" | "TRAINING";
export type EngagementType = "DIRECT_INTERACTION" | "TRAINING_PARTICIPATION" | "FARM_INPUT_DISTRIBUTION" | "SHG_MEETING" | "ADVISORY_SUPPORT";
export type DocumentClassificationTier = "TIER_1_PUBLIC" | "TIER_2_INTERNAL" | "TIER_3_CONFIDENTIAL" | "TIER_4_HIGHLY_RESTRICTED";
export type DocumentType =
  | "APPOINTMENT_LETTER"
  | "IDENTITY_PROOF"
  | "ACADEMIC_CREDENTIAL"
  | "CONTRACT"
  | "APPRAISAL_LETTER"
  | "EXIT_CLEARANCE"
  | "DISCIPLINARY"
  | "OTHER";

export type EmploymentType = "REGULAR" | "CONTRACTUAL" | "CONSULTANT" | "INTERN" | "PROBATIONARY";
export type Gender = "MALE" | "FEMALE" | "OTHER" | "PREFER_NOT_TO_SAY";

export type MeetingType = "INTERNAL" | "EXTERNAL";
export type MeetingMode = "IN_PERSON" | "VIRTUAL" | "HYBRID";
export type MeetingStatus = "DRAFT" | "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
export type MeetingParticipantType = "INTERNAL" | "EXTERNAL";
export type MeetingAttendanceStatus = "INVITED" | "ATTENDED" | "ABSENT" | "EXCUSED";
export type MeetingActionPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";
export type MeetingActionStatus = "OPEN" | "IN_PROGRESS" | "BLOCKED" | "COMPLETED" | "CANCELLED";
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

export type HRDocumentCategory =
  | "CONTRACT"
  | "CERTIFICATE"
  | "TRAINING_RECORD"
  | "APPRAISAL"
  | "ONBOARDING"
  | "EXIT_CLEARANCE"
  | "OTHER";

export type HRDocumentStatus = "ACTIVE" | "ARCHIVED" | "REPLACED";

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

export type ComplianceSubmissionType =
  | "ATTENDANCE"
  | "DAILY_ACTIVITY"
  | "WORK_PLAN"
  | "TOUR_REPORT"
  | "OTHER";

export type ComplianceRuleFrequency = "DAILY" | "WEEKLY" | "MONTHLY" | "EVENT_DRIVEN";

export type ComplianceRuleStatus = "DRAFT" | "APPROVED" | "ACTIVE" | "RETIRED";

export type ComplianceClassification =
  | "COMPLIANT"
  | "MISSING"
  | "INCOMPLETE"
  | "OVERDUE"
  | "EXEMPT"
  | "NOT_APPLICABLE"
  | "PENDING_EVALUATION";

export type ComplianceExemptionType =
  | "APPROVED_LEAVE"
  | "OFFICIAL_TOUR"
  | "MEDICAL_EMERGENCY"
  | "ADMINISTRATIVE_EXEMPTION"
  | "OTHER";

export type ComplianceExemptionStatus = "ACTIVE" | "REVOKED";

export type NotificationType =
  | "SUBMISSION_OVERDUE"
  | "SUBMISSION_INCOMPLETE"
  | "COMPLIANCE_EXCEPTION"
  | "SUBMISSION_RESOLVED"
  | "COMPLIANCE_DIGEST"
  | "SYSTEM_ALERT";

export type NotificationSeverity = "INFO" | "WARNING" | "CRITICAL";

export type DeliveryChannel = "IN_APP" | "EMAIL" | "SMS";

export type DeliveryStatus =
  | "PENDING"
  | "PROCESSING"
  | "ACCEPTED"
  | "DELIVERED"
  | "FAILED"
  | "RETRY_SCHEDULED"
  | "EXHAUSTED";

export interface Database {
  public: {
    Tables: {
      account_requests: {
        Row: {
          id: string;
          user_id: string | null;
          employee_code: string;
          full_name: string;
          official_email: string;
          phone_number: string;
          requested_role: UserRole;
          district_id: string | null;
          status: "PENDING" | "APPROVED" | "REJECTED";
          reviewed_by: string | null;
          reviewed_at: string | null;
          rejection_reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          employee_code?: string;
          full_name?: string;
          official_email: string;
          phone_number?: string;
          requested_role?: UserRole;
          district_id?: string | null;
          status?: "PENDING" | "APPROVED" | "REJECTED";
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          rejection_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          employee_code?: string;
          full_name?: string;
          official_email?: string;
          phone_number?: string;
          requested_role?: UserRole;
          district_id?: string | null;
          status?: "PENDING" | "APPROVED" | "REJECTED";
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          rejection_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      geographic_districts: {
        Row: {
          id: string;
          state_name: string;
          district_name: string;
          district_code: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          state_name?: string;
          district_name: string;
          district_code: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          state_name?: string;
          district_name?: string;
          district_code?: string;
          created_at?: string;
          updated_at?: string;
        };
      };
      geographic_blocks: {
        Row: {
          id: string;
          district_id: string;
          block_name: string;
          block_code: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          district_id: string;
          block_name: string;
          block_code: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          district_id?: string;
          block_name?: string;
          block_code?: string;
          created_at?: string;
          updated_at?: string;
        };
      };
      geographic_villages: {
        Row: {
          id: string;
          block_id: string;
          village_name: string;
          census_code: string | null;
          latitude: number | null;
          longitude: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          block_id: string;
          village_name: string;
          census_code?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          block_id?: string;
          village_name?: string;
          census_code?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      projects: {
        Row: {
          id: string;
          project_code: string;
          project_name: string;
          donor_agency: string;
          start_date: string;
          end_date: string;
          status: string;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          project_code: string;
          project_name: string;
          donor_agency: string;
          start_date: string;
          end_date: string;
          status?: string;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          project_code?: string;
          project_name?: string;
          donor_agency?: string;
          start_date?: string;
          end_date?: string;
          status?: string;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      employees: {
        Row: {
          id: string;
          user_id: string | null;
          employee_code: string;
          full_name: string;
          official_email: string;
          phone_number: string;
          designation: string;
          department: string | null;
          joining_date: string | null;
          base_location: string | null;
          emergency_contact_name: string | null;
          emergency_contact_phone: string | null;
          blood_group: string | null;
          primary_role: UserRole;
          reporting_manager_id: string | null;
          home_district_id: string | null;
          home_block_id: string | null;
          employment_type: EmploymentType;
          qualification: string | null;
          personal_email: string | null;
          date_of_birth: string | null;
          gender: Gender | null;
          is_active: boolean;
          created_by: string | null;
          updated_by: string | null;
          deactivated_at: string | null;
          deactivated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          employee_code: string;
          full_name: string;
          official_email: string;
          phone_number: string;
          designation: string;
          department?: string | null;
          joining_date?: string | null;
          base_location?: string | null;
          emergency_contact_name?: string | null;
          emergency_contact_phone?: string | null;
          blood_group?: string | null;
          primary_role?: UserRole;
          reporting_manager_id?: string | null;
          home_district_id?: string | null;
          home_block_id?: string | null;
          employment_type?: EmploymentType;
          qualification?: string | null;
          personal_email?: string | null;
          date_of_birth?: string | null;
          gender?: Gender | null;
          is_active?: boolean;
          created_by?: string | null;
          updated_by?: string | null;
          deactivated_at?: string | null;
          deactivated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          employee_code?: string;
          full_name?: string;
          official_email?: string;
          phone_number?: string;
          designation?: string;
          department?: string | null;
          joining_date?: string | null;
          base_location?: string | null;
          emergency_contact_name?: string | null;
          emergency_contact_phone?: string | null;
          blood_group?: string | null;
          primary_role?: UserRole;
          reporting_manager_id?: string | null;
          home_district_id?: string | null;
          home_block_id?: string | null;
          employment_type?: EmploymentType;
          qualification?: string | null;
          personal_email?: string | null;
          date_of_birth?: string | null;
          gender?: Gender | null;
          is_active?: boolean;
          created_by?: string | null;
          updated_by?: string | null;
          deactivated_at?: string | null;
          deactivated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      employee_project_mappings: {
        Row: {
          id: string;
          employee_id: string;
          project_id: string;
          role_in_project: string;
          is_active: boolean;
          assigned_by_id: string | null;
          assigned_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          project_id: string;
          role_in_project?: string;
          is_active?: boolean;
          assigned_by_id?: string | null;
          assigned_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          project_id?: string;
          role_in_project?: string;
          is_active?: boolean;
          assigned_by_id?: string | null;
          assigned_at?: string;
          created_at?: string;
          updated_at?: string;
        };
      };
      employee_geography_mappings: {
        Row: {
          id: string;
          employee_id: string;
          district_id: string;
          block_id: string | null;
          is_active: boolean;
          assigned_by_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          district_id: string;
          block_id?: string | null;
          is_active?: boolean;
          assigned_by_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          district_id?: string;
          block_id?: string | null;
          is_active?: boolean;
          assigned_by_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      attendance_records: {
        Row: {
          id: string;
          employee_id: string;
          attendance_date: string;
          attendance_type: AttendanceType;
          status: AttendanceStatus;
          work_location_type: WorkLocationType;
          is_within_geofence: boolean;
          distance_from_office_meters: number | null;
          check_in_time: string;
          check_out_time: string | null;
          check_out_latitude: number | null;
          check_out_longitude: number | null;
          check_out_accuracy_meters: number | null;
          total_hours: number | null;
          is_regularised: boolean;
          regularised_by_id: string | null;
          regularised_at: string | null;
          regularisation_reason: string | null;
          latitude: number;
          longitude: number;
          accuracy_radius_meters: number;
          is_mock_location: boolean;
          device_id: string;
          network_status_at_capture: string;
          verification_notes: string | null;
          client_mutation_id: string | null;
          server_received_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          attendance_date: string;
          attendance_type: AttendanceType;
          status?: AttendanceStatus;
          work_location_type?: WorkLocationType;
          is_within_geofence?: boolean;
          distance_from_office_meters?: number | null;
          check_in_time?: string;
          check_out_time?: string | null;
          check_out_latitude?: number | null;
          check_out_longitude?: number | null;
          check_out_accuracy_meters?: number | null;
          total_hours?: number | null;
          is_regularised?: boolean;
          regularised_by_id?: string | null;
          regularised_at?: string | null;
          regularisation_reason?: string | null;
          latitude: number;
          longitude: number;
          accuracy_radius_meters?: number;
          is_mock_location?: boolean;
          device_id?: string;
          network_status_at_capture?: string;
          verification_notes?: string | null;
          client_mutation_id?: string | null;
          server_received_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          attendance_date?: string;
          attendance_type?: AttendanceType;
          status?: AttendanceStatus;
          work_location_type?: WorkLocationType;
          is_within_geofence?: boolean;
          distance_from_office_meters?: number | null;
          check_in_time?: string;
          check_out_time?: string | null;
          check_out_latitude?: number | null;
          check_out_longitude?: number | null;
          check_out_accuracy_meters?: number | null;
          total_hours?: number | null;
          is_regularised?: boolean;
          regularised_by_id?: string | null;
          regularised_at?: string | null;
          regularisation_reason?: string | null;
          latitude?: number;
          longitude?: number;
          accuracy_radius_meters?: number;
          is_mock_location?: boolean;
          device_id?: string;
          network_status_at_capture?: string;
          verification_notes?: string | null;
          client_mutation_id?: string | null;
          server_received_at?: string;
          created_at?: string;
          updated_at?: string;
        };
      };
      attendance_regularisations: {
        Row: {
          id: string;
          attendance_record_id: string | null;
          employee_id: string;
          attendance_date: string;
          work_location_type: WorkLocationType;
          requested_check_in: string | null;
          requested_check_out: string | null;
          reason: string;
          approval_status: ApprovalStatus;
          approved_by_id: string | null;
          reviewed_at: string | null;
          rejection_reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          attendance_record_id?: string | null;
          employee_id: string;
          attendance_date: string;
          work_location_type?: WorkLocationType;
          requested_check_in?: string | null;
          requested_check_out?: string | null;
          reason: string;
          approval_status?: ApprovalStatus;
          approved_by_id?: string | null;
          reviewed_at?: string | null;
          rejection_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          attendance_record_id?: string | null;
          employee_id?: string;
          attendance_date?: string;
          work_location_type?: WorkLocationType;
          requested_check_in?: string | null;
          requested_check_out?: string | null;
          reason?: string;
          approval_status?: ApprovalStatus;
          approved_by_id?: string | null;
          reviewed_at?: string | null;
          rejection_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      field_visits: {
        Row: {
          id: string;
          employee_id: string;
          project_id: string;
          visit_date: string;
          district_id: string;
          block_id: string;
          village_id: string | null;
          location_name: string | null;
          purpose: string;
          activity_undertaken: string;
          community_institution_id: string | null;
          beneficiary_id: string | null;
          beneficiary_details: string | null;
          beneficiaries_met_count: number;
          persons_met: string;
          outcome: string;
          latitude: number | null;
          longitude: number | null;
          accuracy_radius_meters: number;
          location_capture_status: "CAPTURED" | "PERMISSION_DENIED" | "UNAVAILABLE" | "SKIPPED";
          photo_storage_path: string | null;
          photo_caption: string | null;
          planned_activity_id: string | null;
          tour_report_id: string | null;
          approval_status: ApprovalStatus;
          reviewed_by_id: string | null;
          reviewed_at: string | null;
          review_remarks: string | null;
          submitted_at: string | null;
          is_archived: boolean;
          archived_at: string | null;
          archived_by_id: string | null;
          created_by: string | null;
          client_mutation_id: string | null;
          server_received_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          project_id: string;
          visit_date: string;
          district_id: string;
          block_id: string;
          village_id?: string | null;
          location_name?: string | null;
          purpose: string;
          activity_undertaken: string;
          community_institution_id?: string | null;
          beneficiary_id?: string | null;
          beneficiary_details?: string | null;
          beneficiaries_met_count?: number;
          persons_met: string;
          outcome: string;
          latitude?: number | null;
          longitude?: number | null;
          accuracy_radius_meters?: number;
          location_capture_status?: "CAPTURED" | "PERMISSION_DENIED" | "UNAVAILABLE" | "SKIPPED";
          photo_storage_path?: string | null;
          photo_caption?: string | null;
          planned_activity_id?: string | null;
          tour_report_id?: string | null;
          approval_status?: ApprovalStatus;
          reviewed_by_id?: string | null;
          reviewed_at?: string | null;
          review_remarks?: string | null;
          submitted_at?: string | null;
          is_archived?: boolean;
          archived_at?: string | null;
          archived_by_id?: string | null;
          created_by?: string | null;
          client_mutation_id?: string | null;
          server_received_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          project_id?: string;
          visit_date?: string;
          district_id?: string;
          block_id?: string;
          village_id?: string | null;
          location_name?: string | null;
          purpose?: string;
          activity_undertaken?: string;
          community_institution_id?: string | null;
          beneficiary_id?: string | null;
          beneficiary_details?: string | null;
          beneficiaries_met_count?: number;
          persons_met?: string;
          outcome?: string;
          latitude?: number | null;
          longitude?: number | null;
          accuracy_radius_meters?: number;
          location_capture_status?: "CAPTURED" | "PERMISSION_DENIED" | "UNAVAILABLE" | "SKIPPED";
          photo_storage_path?: string | null;
          photo_caption?: string | null;
          planned_activity_id?: string | null;
          tour_report_id?: string | null;
          approval_status?: ApprovalStatus;
          reviewed_by_id?: string | null;
          reviewed_at?: string | null;
          review_remarks?: string | null;
          submitted_at?: string | null;
          is_archived?: boolean;
          archived_at?: string | null;
          archived_by_id?: string | null;
          created_by?: string | null;
          client_mutation_id?: string | null;
          server_received_at?: string;
          created_at?: string;
          updated_at?: string;
        };
      };
      daily_activities: {
        Row: {
          id: string;
          employee_id: string;
          project_id: string;
          activity_date: string;
          activity_type: string;
          duration_hours: number;
          location_description: string;
          quantifiable_output: string;
          latitude: number | null;
          longitude: number | null;
          photo_storage_path: string | null;
          is_late_submission: boolean;
          approval_status: ApprovalStatus;
          reviewed_by_id: string | null;
          reviewed_at: string | null;
          review_remarks: string | null;
          is_archived: boolean;
          archived_at: string | null;
          archived_by_id: string | null;
          created_by: string | null;
          client_mutation_id: string | null;
          server_received_at: string;
          work_plan_id: string | null;
          planned_activity_id: string | null;
          assigned_task_id: string | null;
          field_visit_id: string | null;
          tour_plan_id: string | null;
          district_id: string | null;
          block_id: string | null;
          community_institution_id: string | null;
          beneficiary_id: string | null;
          remarks: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          project_id: string;
          activity_date: string;
          activity_type: string;
          duration_hours: number;
          location_description: string;
          quantifiable_output: string;
          latitude?: number | null;
          longitude?: number | null;
          photo_storage_path?: string | null;
          is_late_submission?: boolean;
          approval_status?: ApprovalStatus;
          reviewed_by_id?: string | null;
          reviewed_at?: string | null;
          review_remarks?: string | null;
          is_archived?: boolean;
          archived_at?: string | null;
          archived_by_id?: string | null;
          created_by?: string | null;
          client_mutation_id?: string | null;
          server_received_at?: string;
          work_plan_id?: string | null;
          planned_activity_id?: string | null;
          assigned_task_id?: string | null;
          field_visit_id?: string | null;
          tour_plan_id?: string | null;
          district_id?: string | null;
          block_id?: string | null;
          community_institution_id?: string | null;
          beneficiary_id?: string | null;
          remarks?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          project_id?: string;
          activity_date?: string;
          activity_type?: string;
          duration_hours?: number;
          location_description?: string;
          quantifiable_output?: string;
          latitude?: number | null;
          longitude?: number | null;
          photo_storage_path?: string | null;
          is_late_submission?: boolean;
          approval_status?: ApprovalStatus;
          reviewed_by_id?: string | null;
          reviewed_at?: string | null;
          review_remarks?: string | null;
          is_archived?: boolean;
          archived_at?: string | null;
          archived_by_id?: string | null;
          created_by?: string | null;
          client_mutation_id?: string | null;
          server_received_at?: string;
          work_plan_id?: string | null;
          planned_activity_id?: string | null;
          assigned_task_id?: string | null;
          field_visit_id?: string | null;
          tour_plan_id?: string | null;
          district_id?: string | null;
          block_id?: string | null;
          community_institution_id?: string | null;
          beneficiary_id?: string | null;
          remarks?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      tour_plans: {
        Row: {
          id: string;
          employee_id: string;
          project_id: string | null;
          district_id: string | null;
          purpose: string;
          destination: string;
          destinations: string[] | null;
          start_date: string;
          end_date: string;
          planned_activities: string;
          estimated_budget: number;
          approval_status: ApprovalStatus;
          approved_by_id: string | null;
          reviewed_at: string | null;
          review_remarks: string | null;
          district_approved_by_id: string | null;
          district_approved_at: string | null;
          district_review_remarks: string | null;
          programme_approved_by_id: string | null;
          programme_approved_at: string | null;
          programme_review_remarks: string | null;
          rejection_reason: string | null;
          submitted_at: string | null;
          created_by: string | null;
          client_mutation_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          project_id?: string | null;
          district_id?: string | null;
          purpose: string;
          destination: string;
          destinations?: string[] | null;
          start_date: string;
          end_date: string;
          planned_activities: string;
          estimated_budget?: number;
          approval_status?: ApprovalStatus;
          approved_by_id?: string | null;
          reviewed_at?: string | null;
          review_remarks?: string | null;
          district_approved_by_id?: string | null;
          district_approved_at?: string | null;
          district_review_remarks?: string | null;
          programme_approved_by_id?: string | null;
          programme_approved_at?: string | null;
          programme_review_remarks?: string | null;
          rejection_reason?: string | null;
          submitted_at?: string | null;
          created_by?: string | null;
          client_mutation_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          project_id?: string | null;
          district_id?: string | null;
          purpose?: string;
          destination?: string;
          destinations?: string[] | null;
          start_date?: string;
          end_date?: string;
          planned_activities?: string;
          estimated_budget?: number;
          approval_status?: ApprovalStatus;
          approved_by_id?: string | null;
          reviewed_at?: string | null;
          review_remarks?: string | null;
          district_approved_by_id?: string | null;
          district_approved_at?: string | null;
          district_review_remarks?: string | null;
          programme_approved_by_id?: string | null;
          programme_approved_at?: string | null;
          programme_review_remarks?: string | null;
          rejection_reason?: string | null;
          submitted_at?: string | null;
          created_by?: string | null;
          client_mutation_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      tour_reports: {
        Row: {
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
          expense_breakdown: any;
          expense_receipt_storage_path: string | null;
          approval_status: ApprovalStatus;
          approved_by_id: string | null;
          reviewed_at: string | null;
          review_remarks: string | null;
          rejection_reason: string | null;
          submitted_at: string | null;
          created_by: string | null;
          latitude: number | null;
          longitude: number | null;
          location_capture_status: "CAPTURED" | "PERMISSION_DENIED" | "UNAVAILABLE" | "SKIPPED";
          client_mutation_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tour_plan_id: string;
          employee_id: string;
          project_id?: string | null;
          district_id?: string | null;
          actual_start_date?: string | null;
          actual_end_date?: string | null;
          actual_places_visited: string;
          actual_activities_summary: string;
          outcomes: string;
          differences_from_plan?: string | null;
          total_expenses_claimed?: number;
          expense_breakdown?: any;
          expense_receipt_storage_path?: string | null;
          approval_status?: ApprovalStatus;
          approved_by_id?: string | null;
          reviewed_at?: string | null;
          review_remarks?: string | null;
          rejection_reason?: string | null;
          submitted_at?: string | null;
          created_by?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          location_capture_status?: "CAPTURED" | "PERMISSION_DENIED" | "UNAVAILABLE" | "SKIPPED";
          client_mutation_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          tour_plan_id?: string;
          employee_id?: string;
          project_id?: string | null;
          district_id?: string | null;
          actual_start_date?: string | null;
          actual_end_date?: string | null;
          actual_places_visited?: string;
          actual_activities_summary?: string;
          outcomes?: string;
          differences_from_plan?: string | null;
          total_expenses_claimed?: number;
          expense_breakdown?: any;
          expense_receipt_storage_path?: string | null;
          approval_status?: ApprovalStatus;
          approved_by_id?: string | null;
          reviewed_at?: string | null;
          review_remarks?: string | null;
          rejection_reason?: string | null;
          submitted_at?: string | null;
          created_by?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          location_capture_status?: "CAPTURED" | "PERMISSION_DENIED" | "UNAVAILABLE" | "SKIPPED";
          client_mutation_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      leave_types: {
        Row: {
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
        };
        Insert: {
          id?: string;
          code: string;
          name: string;
          annual_quota?: number;
          carry_forward_allowed?: boolean;
          description?: string | null;
          max_consecutive_days?: number | null;
          allow_half_day?: boolean;
          allow_negative_balance?: boolean;
          requires_approval?: boolean;
          color_code?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          code?: string;
          name?: string;
          annual_quota?: number;
          carry_forward_allowed?: boolean;
          description?: string | null;
          max_consecutive_days?: number | null;
          allow_half_day?: boolean;
          allow_negative_balance?: boolean;
          requires_approval?: boolean;
          color_code?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
      };
      leave_requests: {
        Row: {
          id: string;
          employee_id: string;
          leave_type_id: string;
          start_date: string;
          end_date: string;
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
        };
        Insert: {
          id?: string;
          employee_id: string;
          leave_type_id: string;
          start_date: string;
          end_date: string;
          total_days: number;
          is_half_day?: boolean;
          half_day_session?: "FIRST_HALF" | "SECOND_HALF" | null;
          is_regularisation?: boolean;
          regularisation_reason?: string | null;
          reason: string;
          approval_status?: ApprovalStatus;
          approved_by_id?: string | null;
          reviewed_at?: string | null;
          rejection_reason?: string | null;
          created_by?: string | null;
          client_mutation_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          leave_type_id?: string;
          start_date?: string;
          end_date?: string;
          total_days?: number;
          is_half_day?: boolean;
          half_day_session?: "FIRST_HALF" | "SECOND_HALF" | null;
          is_regularisation?: boolean;
          regularisation_reason?: string | null;
          reason?: string;
          approval_status?: ApprovalStatus;
          approved_by_id?: string | null;
          reviewed_at?: string | null;
          rejection_reason?: string | null;
          created_by?: string | null;
          client_mutation_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      leave_ledger: {
        Row: {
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
        };
        Insert: {
          id?: string;
          employee_id: string;
          leave_type_id: string;
          transaction_type: LeaveTransactionType;
          days: number;
          balance_after?: number | null;
          reference_id?: string | null;
          notes?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          leave_type_id?: string;
          transaction_type?: LeaveTransactionType;
          days?: number;
          balance_after?: number | null;
          reference_id?: string | null;
          notes?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
      };
      trainings: {
        Row: {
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
        };
        Insert: {
          id?: string;
          title: string;
          description?: string | null;
          project_id?: string | null;
          organizer: string;
          trainer_name?: string | null;
          venue: string;
          start_date: string;
          end_date: string;
          duration_days?: number | null;
          duration_hours?: number | null;
          outcomes?: string | null;
          certificate_template_url?: string | null;
          status?: TrainingStatus;
          training_category?: string | null;
          max_participants?: number | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          description?: string | null;
          project_id?: string | null;
          organizer?: string;
          trainer_name?: string | null;
          venue?: string;
          start_date?: string;
          end_date?: string;
          duration_days?: number | null;
          duration_hours?: number | null;
          outcomes?: string | null;
          certificate_template_url?: string | null;
          status?: TrainingStatus;
          training_category?: string | null;
          max_participants?: number | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      training_needs: {
        Row: {
          id: string;
          employee_id: string;
          identified_by_id: string;
          skill_gap_or_topic: string;
          justification: string;
          priority: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
          proposed_timeline: string | null;
          status: "IDENTIFIED" | "UNDER_REVIEW" | "APPROVED" | "REJECTED" | "FULFILLED";
          reviewed_by_id: string | null;
          reviewed_at: string | null;
          review_remarks: string | null;
          fulfilled_training_id: string | null;
          client_mutation_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          identified_by_id: string;
          skill_gap_or_topic: string;
          justification: string;
          priority?: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
          proposed_timeline?: string | null;
          status?: "IDENTIFIED" | "UNDER_REVIEW" | "APPROVED" | "REJECTED" | "FULFILLED";
          reviewed_by_id?: string | null;
          reviewed_at?: string | null;
          review_remarks?: string | null;
          fulfilled_training_id?: string | null;
          client_mutation_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          identified_by_id?: string;
          skill_gap_or_topic?: string;
          justification?: string;
          priority?: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
          proposed_timeline?: string | null;
          status?: "IDENTIFIED" | "UNDER_REVIEW" | "APPROVED" | "REJECTED" | "FULFILLED";
          reviewed_by_id?: string | null;
          reviewed_at?: string | null;
          review_remarks?: string | null;
          fulfilled_training_id?: string | null;
          client_mutation_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      training_nominations: {
        Row: {
          id: string;
          training_id: string;
          employee_id: string;
          nominated_by_id: string | null;
          justification: string | null;
          status: TrainingNominationStatus;
          reviewed_by_id: string | null;
          reviewed_at: string | null;
          client_mutation_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          training_id: string;
          employee_id: string;
          nominated_by_id?: string | null;
          justification?: string | null;
          status?: TrainingNominationStatus;
          reviewed_by_id?: string | null;
          reviewed_at?: string | null;
          client_mutation_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          training_id?: string;
          employee_id?: string;
          nominated_by_id?: string | null;
          justification?: string | null;
          status?: TrainingNominationStatus;
          reviewed_by_id?: string | null;
          reviewed_at?: string | null;
          client_mutation_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      training_participations: {
        Row: {
          id: string;
          training_id: string;
          employee_id: string;
          beneficiary_id: string | null;
          attendance_status: "PRESENT" | "ABSENT" | "PARTIAL";
          completion_status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "NOT_COMPLETED";
          completion_grade: string | null;
          feedback: string | null;
          outcomes_achieved: string | null;
          certificate_storage_path: string | null;
          verified_by_id: string | null;
          verified_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          training_id: string;
          employee_id: string;
          beneficiary_id?: string | null;
          attendance_status?: "PRESENT" | "ABSENT" | "PARTIAL";
          completion_status?: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "NOT_COMPLETED";
          completion_grade?: string | null;
          feedback?: string | null;
          outcomes_achieved?: string | null;
          certificate_storage_path?: string | null;
          verified_by_id?: string | null;
          verified_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          training_id?: string;
          employee_id?: string;
          beneficiary_id?: string | null;
          attendance_status?: "PRESENT" | "ABSENT" | "PARTIAL";
          completion_status?: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "NOT_COMPLETED";
          completion_grade?: string | null;
          feedback?: string | null;
          outcomes_achieved?: string | null;
          certificate_storage_path?: string | null;
          verified_by_id?: string | null;
          verified_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      performance_periods: {
        Row: {
          id: string;
          period_name: string;
          period_type: "QUARTERLY" | "HALF_YEARLY" | "ANNUAL";
          start_date: string;
          end_date: string;
          is_active: boolean;
          status: "OPEN" | "SELF_ASSESSMENT_ACTIVE" | "MANAGER_REVIEW_ACTIVE" | "LOCKED" | "CLOSED";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          period_name: string;
          period_type?: "QUARTERLY" | "HALF_YEARLY" | "ANNUAL";
          start_date: string;
          end_date: string;
          is_active?: boolean;
          status?: "OPEN" | "SELF_ASSESSMENT_ACTIVE" | "MANAGER_REVIEW_ACTIVE" | "LOCKED" | "CLOSED";
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          period_name?: string;
          period_type?: "QUARTERLY" | "HALF_YEARLY" | "ANNUAL";
          start_date?: string;
          end_date?: string;
          is_active?: boolean;
          status?: "OPEN" | "SELF_ASSESSMENT_ACTIVE" | "MANAGER_REVIEW_ACTIVE" | "LOCKED" | "CLOSED";
          created_at?: string;
          updated_at?: string;
        };
      };
      employee_kras: {
        Row: {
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
        };
        Insert: {
          id?: string;
          employee_id: string;
          assigned_by_id: string;
          period_id: string;
          kra_title: string;
          description?: string | null;
          target_metric: string;
          weightage?: number | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          assigned_by_id?: string;
          period_id?: string;
          kra_title?: string;
          description?: string | null;
          target_metric?: string;
          weightage?: number | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
      };
      performance_reviews: {
        Row: {
          id: string;
          employee_id: string;
          period_id: string;
          reviewer_id: string | null;
          status: "DRAFT" | "SELF_ASSESSMENT_SUBMITTED" | "MANAGER_REVIEWED" | "COMPLETED" | "LOCKED";
          self_assessment_submitted_at: string | null;
          self_achievements_summary: string | null;
          self_assessment_comments: string | null;
          self_rating: string | null;
          manager_reviewed_at: string | null;
          manager_review_comments: string | null;
          manager_rating: string | null;
          locked_at: string | null;
          locked_by_id: string | null;
          client_mutation_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          period_id: string;
          reviewer_id?: string | null;
          status?: "DRAFT" | "SELF_ASSESSMENT_SUBMITTED" | "MANAGER_REVIEWED" | "COMPLETED" | "LOCKED";
          self_assessment_submitted_at?: string | null;
          self_achievements_summary?: string | null;
          self_assessment_comments?: string | null;
          self_rating?: string | null;
          manager_reviewed_at?: string | null;
          manager_review_comments?: string | null;
          manager_rating?: string | null;
          locked_at?: string | null;
          locked_by_id?: string | null;
          client_mutation_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          period_id?: string;
          reviewer_id?: string | null;
          status?: "DRAFT" | "SELF_ASSESSMENT_SUBMITTED" | "MANAGER_REVIEWED" | "COMPLETED" | "LOCKED";
          self_assessment_submitted_at?: string | null;
          self_achievements_summary?: string | null;
          self_assessment_comments?: string | null;
          self_rating?: string | null;
          manager_reviewed_at?: string | null;
          manager_review_comments?: string | null;
          manager_rating?: string | null;
          locked_at?: string | null;
          locked_by_id?: string | null;
          client_mutation_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      kra_review_items: {
        Row: {
          id: string;
          performance_review_id: string;
          kra_id: string;
          employee_achievement: string | null;
          employee_self_remarks: string | null;
          manager_assessment: string | null;
          manager_remarks: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          performance_review_id: string;
          kra_id: string;
          employee_achievement?: string | null;
          employee_self_remarks?: string | null;
          manager_assessment?: string | null;
          manager_remarks?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          performance_review_id?: string;
          kra_id?: string;
          employee_achievement?: string | null;
          employee_self_remarks?: string | null;
          manager_assessment?: string | null;
          manager_remarks?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      performance_history: {
        Row: {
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
        };
        Insert: {
          id?: string;
          review_id: string;
          employee_id: string;
          period_id: string;
          action: string;
          previous_status?: string | null;
          new_status: string;
          performed_by_id: string;
          notes?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          review_id?: string;
          employee_id?: string;
          period_id?: string;
          action?: string;
          previous_status?: string | null;
          new_status?: string;
          performed_by_id?: string;
          notes?: string | null;
          created_at?: string;
        };
      };
      assigned_tasks: {
        Row: {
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
          start_date: string | null;
          due_date: string;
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
        };
        Insert: {
          id?: string;
          employee_id: string;
          assigned_by_id: string;
          project_id?: string | null;
          district_id?: string | null;
          block_id?: string | null;
          title: string;
          description?: string | null;
          priority?: TaskPriority;
          status?: TaskStatus;
          start_date?: string | null;
          due_date: string;
          expected_output?: string | null;
          completion_criteria?: string | null;
          completion_evidence_url?: string | null;
          completed_at?: string | null;
          completion_notes?: string | null;
          reviewed_by_id?: string | null;
          reviewed_at?: string | null;
          review_remarks?: string | null;
          client_mutation_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          assigned_by_id?: string;
          project_id?: string | null;
          district_id?: string | null;
          block_id?: string | null;
          title?: string;
          description?: string | null;
          priority?: TaskPriority;
          status?: TaskStatus;
          start_date?: string | null;
          due_date?: string;
          expected_output?: string | null;
          completion_criteria?: string | null;
          completion_evidence_url?: string | null;
          completed_at?: string | null;
          completion_notes?: string | null;
          reviewed_by_id?: string | null;
          reviewed_at?: string | null;
          review_remarks?: string | null;
          client_mutation_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      community_institutions: {
        Row: {
          id: string;
          project_id: string;
          district_id: string;
          block_id: string | null;
          village_id: string | null;
          institution_type: CommunityInstitutionType;
          institution_name: string;
          registration_code: string;
          formation_date: string | null;
          total_members: number;
          is_active: boolean;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          district_id: string;
          block_id?: string | null;
          village_id?: string | null;
          institution_type: CommunityInstitutionType;
          institution_name: string;
          registration_code: string;
          formation_date?: string | null;
          total_members?: number;
          is_active?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          district_id?: string;
          block_id?: string | null;
          village_id?: string | null;
          institution_type?: CommunityInstitutionType;
          institution_name?: string;
          registration_code?: string;
          formation_date?: string | null;
          total_members?: number;
          is_active?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      beneficiaries: {
        Row: {
          id: string;
          beneficiary_code: string;
          full_name: string;
          project_id: string;
          district_id: string;
          block_id: string;
          village_id: string | null;
          community_institution_id: string | null;
          contact_phone: string | null;
          gender: "MALE" | "FEMALE" | "OTHER" | null;
          category: BeneficiaryCategory;
          is_active: boolean;
          created_by_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          beneficiary_code: string;
          full_name: string;
          project_id: string;
          district_id: string;
          block_id: string;
          village_id?: string | null;
          community_institution_id?: string | null;
          contact_phone?: string | null;
          gender?: "MALE" | "FEMALE" | "OTHER" | null;
          category?: BeneficiaryCategory;
          is_active?: boolean;
          created_by_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          beneficiary_code?: string;
          full_name?: string;
          project_id?: string;
          district_id?: string;
          block_id?: string;
          village_id?: string | null;
          community_institution_id?: string | null;
          contact_phone?: string | null;
          gender?: "MALE" | "FEMALE" | "OTHER" | null;
          category?: BeneficiaryCategory;
          is_active?: boolean;
          created_by_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      activity_beneficiary_linkages: {
        Row: {
          id: string;
          activity_type: ActivityLinkageType;
          field_visit_id: string | null;
          daily_activity_id: string | null;
          training_id: string | null;
          beneficiary_id: string;
          engagement_type: EngagementType;
          notes: string | null;
          recorded_by_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          activity_type: ActivityLinkageType;
          field_visit_id?: string | null;
          daily_activity_id?: string | null;
          training_id?: string | null;
          beneficiary_id: string;
          engagement_type?: EngagementType;
          notes?: string | null;
          recorded_by_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          activity_type?: ActivityLinkageType;
          field_visit_id?: string | null;
          daily_activity_id?: string | null;
          training_id?: string | null;
          beneficiary_id?: string;
          engagement_type?: EngagementType;
          notes?: string | null;
          recorded_by_id?: string;
          created_at?: string;
        };
      };
      employee_documents: {
        Row: {
          id: string;
          employee_id: string;
          document_type: DocumentType;
          document_title: string;
          file_storage_path: string;
          file_size_bytes: number;
          mime_type: string;
          classification_tier: DocumentClassificationTier;
          uploaded_by_user_id: string;
          is_archived: boolean;
          archived_at: string | null;
          archived_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          document_type: DocumentType;
          document_title: string;
          file_storage_path: string;
          file_size_bytes: number;
          mime_type: string;
          classification_tier?: DocumentClassificationTier;
          uploaded_by_user_id: string;
          is_archived?: boolean;
          archived_at?: string | null;
          archived_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          document_type?: DocumentType;
          document_title?: string;
          file_storage_path?: string;
          file_size_bytes?: number;
          mime_type?: string;
          classification_tier?: DocumentClassificationTier;
          uploaded_by_user_id?: string;
          is_archived?: boolean;
          archived_at?: string | null;
          archived_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      system_configurations: {
        Row: {
          id: string;
          config_key: string;
          config_value: Json;
          description: string | null;
          is_sensitive: boolean;
          updated_by_user_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          config_key: string;
          config_value: Json;
          description?: string | null;
          is_sensitive?: boolean;
          updated_by_user_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          config_key?: string;
          config_value?: Json;
          description?: string | null;
          is_sensitive?: boolean;
          updated_by_user_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      system_activity_logs: {
        Row: {
          id: string;
          table_name: string;
          record_id: string;
          action: SystemAuditAction;
          old_data: Json | null;
          new_data: Json | null;
          performed_by_user_id: string | null;
          ip_address: string | null;
          user_agent: string | null;
          performed_at: string;
        };
        Insert: {
          id?: string;
          table_name: string;
          record_id: string;
          action: SystemAuditAction;
          old_data?: Json | null;
          new_data?: Json | null;
          performed_by_user_id?: string | null;
          ip_address?: string | null;
          user_agent?: string | null;
          performed_at?: string;
        };
        Update: {
          id?: string;
          table_name?: string;
          record_id?: string;
          action?: SystemAuditAction;
          old_data?: Json | null;
          new_data?: Json | null;
          performed_by_user_id?: string | null;
          ip_address?: string | null;
          user_agent?: string | null;
          performed_at?: string;
        };
      };
      unrecognized_role_quarantine: {
        Row: {
          id: string;
          employee_id: string;
          unrecognized_role: string;
          quarantined_at: string;
          resolved_by_user_id: string | null;
          resolution_notes: string | null;
        };
        Insert: {
          id?: string;
          employee_id: string;
          unrecognized_role: string;
          quarantined_at?: string;
          resolved_by_user_id?: string | null;
          resolution_notes?: string | null;
        };
        Update: {
          id?: string;
          employee_id?: string;
          unrecognized_role?: string;
          quarantined_at?: string;
          resolved_by_user_id?: string | null;
          resolution_notes?: string | null;
        };
      };
      work_plans: {
        Row: {
          id: string;
          employee_id: string;
          project_id: string | null;
          district_id: string | null;
          block_id: string | null;
          title: string;
          plan_type: PlanType;
          start_date: string;
          end_date: string;
          objectives: string | null;
          approval_status: ApprovalStatus;
          submitted_at: string | null;
          reviewed_by_id: string | null;
          reviewed_at: string | null;
          review_remarks: string | null;
          client_mutation_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          employee_id: string;
          project_id?: string | null;
          district_id?: string | null;
          block_id?: string | null;
          title: string;
          plan_type: PlanType;
          start_date: string;
          end_date: string;
          objectives?: string | null;
          approval_status?: ApprovalStatus;
          submitted_at?: string | null;
          reviewed_by_id?: string | null;
          reviewed_at?: string | null;
          review_remarks?: string | null;
          client_mutation_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          employee_id?: string;
          project_id?: string | null;
          district_id?: string | null;
          block_id?: string | null;
          title?: string;
          plan_type?: PlanType;
          start_date?: string;
          end_date?: string;
          objectives?: string | null;
          approval_status?: ApprovalStatus;
          submitted_at?: string | null;
          reviewed_by_id?: string | null;
          reviewed_at?: string | null;
          review_remarks?: string | null;
          client_mutation_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      planned_activities: {
        Row: {
          id: string;
          work_plan_id: string;
          assigned_task_id: string | null;
          title: string;
          activity_type: string;
          planned_date: string;
          planned_end_date: string | null;
          target_metric: string | null;
          expected_output: string;
          location_description: string | null;
          status: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          work_plan_id: string;
          assigned_task_id?: string | null;
          title: string;
          activity_type: string;
          planned_date: string;
          planned_end_date?: string | null;
          target_metric?: string | null;
          expected_output: string;
          location_description?: string | null;
          status?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          work_plan_id?: string;
          assigned_task_id?: string | null;
          title?: string;
          activity_type?: string;
          planned_date?: string;
          planned_end_date?: string | null;
          target_metric?: string | null;
          expected_output?: string;
          location_description?: string | null;
          status?: string;
          created_at?: string;
          updated_at?: string;
        };
      };
      task_progress_updates: {
        Row: {
          id: string;
          task_id: string;
          employee_id: string;
          progress_percentage: number;
          work_performed: string;
          blockers: string | null;
          notes: string | null;
          attachment_url: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          task_id: string;
          employee_id: string;
          progress_percentage: number;
          work_performed: string;
          blockers?: string | null;
          notes?: string | null;
          attachment_url?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          task_id?: string;
          employee_id?: string;
          progress_percentage?: number;
          work_performed?: string;
          blockers?: string | null;
          notes?: string | null;
          attachment_url?: string | null;
          created_at?: string;
        };
      };
      meetings: {
        Row: {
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
        };
        Insert: {
          id?: string;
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
          created_at?: string;
          updated_at?: string;
          closed_at?: string | null;
          closed_by_id?: string | null;
          closure_notes?: string | null;
          reopened_at?: string | null;
          reopened_by_id?: string | null;
          reopening_notes?: string | null;
          client_mutation_id?: string | null;
        };
        Update: {
          id?: string;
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
          created_by_id?: string;
          created_at?: string;
          updated_at?: string;
          closed_at?: string | null;
          closed_by_id?: string | null;
          closure_notes?: string | null;
          reopened_at?: string | null;
          reopened_by_id?: string | null;
          reopening_notes?: string | null;
          client_mutation_id?: string | null;
        };
      };
      meeting_participants: {
        Row: {
          id: string;
          meeting_id: string;
          participant_type: MeetingParticipantType;
          employee_id: string | null;
          external_name: string | null;
          external_organization: string | null;
          external_designation: string | null;
          external_contact_phone: string | null;
          external_email: string | null;
          attendance_status: MeetingAttendanceStatus;
          created_at: string;
        };
        Insert: {
          id?: string;
          meeting_id: string;
          participant_type: MeetingParticipantType;
          employee_id?: string | null;
          external_name?: string | null;
          external_organization?: string | null;
          external_designation?: string | null;
          external_contact_phone?: string | null;
          external_email?: string | null;
          attendance_status?: MeetingAttendanceStatus;
          created_at?: string;
        };
        Update: {
          id?: string;
          meeting_id?: string;
          participant_type?: MeetingParticipantType;
          employee_id?: string | null;
          external_name?: string | null;
          external_organization?: string | null;
          external_designation?: string | null;
          external_contact_phone?: string | null;
          external_email?: string | null;
          attendance_status?: MeetingAttendanceStatus;
          created_at?: string;
        };
      };
      meeting_action_items: {
        Row: {
          id: string;
          meeting_id: string;
          action_description: string;
          assigned_employee_id: string;
          assigned_by_id: string;
          due_date: string;
          priority: MeetingActionPriority;
          status: MeetingActionStatus;
          progress_notes: string | null;
          created_at: string;
          updated_at: string;
          completed_at: string | null;
          completed_by_id: string | null;
          completion_notes: string | null;
          client_mutation_id: string | null;
        };
        Insert: {
          id?: string;
          meeting_id: string;
          action_description: string;
          assigned_employee_id: string;
          assigned_by_id?: string;
          due_date: string;
          priority?: MeetingActionPriority;
          status?: MeetingActionStatus;
          progress_notes?: string | null;
          created_at?: string;
          updated_at?: string;
          completed_at?: string | null;
          completed_by_id?: string | null;
          completion_notes?: string | null;
          client_mutation_id?: string | null;
        };
        Update: {
          id?: string;
          meeting_id?: string;
          action_description?: string;
          assigned_employee_id?: string;
          assigned_by_id?: string;
          due_date?: string;
          priority?: MeetingActionPriority;
          status?: MeetingActionStatus;
          progress_notes?: string | null;
          created_at?: string;
          updated_at?: string;
          completed_at?: string | null;
          completed_by_id?: string | null;
          completion_notes?: string | null;
          client_mutation_id?: string | null;
        };
      };
      meeting_history: {
        Row: {
          id: string;
          meeting_id: string;
          action_item_id: string | null;
          event_type: MeetingEventType;
          actor_id: string | null;
          details: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          meeting_id: string;
          action_item_id?: string | null;
          event_type: MeetingEventType;
          actor_id?: string | null;
          details?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          meeting_id?: string;
          action_item_id?: string | null;
          event_type?: MeetingEventType;
          actor_id?: string | null;
          details?: Json;
          created_at?: string;
        };
      };
      meeting_daily_activities: {
        Row: {
          id: string;
          meeting_id: string;
          daily_activity_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          meeting_id: string;
          daily_activity_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          meeting_id?: string;
          daily_activity_id?: string;
          created_at?: string;
        };
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      get_auth_employee_id: {
        Args: Record<PropertyKey, never>;
        Returns: string | null;
      };
      get_auth_user_role: {
        Args: Record<PropertyKey, never>;
        Returns: UserRole | null;
      };
      is_super_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_mis_manager: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      get_auth_user_project_ids: {
        Args: Record<PropertyKey, never>;
        Returns: string[];
      };
      get_auth_user_district_ids: {
        Args: Record<PropertyKey, never>;
        Returns: string[];
      };
      get_auth_user_block_ids: {
        Args: Record<PropertyKey, never>;
        Returns: string[];
      };
    };
    Enums: {
      user_role: UserRole;
      attendance_type: AttendanceType;
      attendance_status: AttendanceStatus;
      approval_status: ApprovalStatus;
      leave_transaction_type: LeaveTransactionType;
      system_audit_action: SystemAuditAction;
      training_status: TrainingStatus;
      training_nomination_status: TrainingNominationStatus;
      task_priority: TaskPriority;
      task_status: TaskStatus;
      community_institution_type: CommunityInstitutionType;
      document_classification_tier: DocumentClassificationTier;
      document_type: DocumentType;
      employment_type: EmploymentType;
      gender: Gender;
      meeting_type: MeetingType;
      meeting_mode: MeetingMode;
      meeting_status: MeetingStatus;
      meeting_participant_type: MeetingParticipantType;
      meeting_attendance_status: MeetingAttendanceStatus;
      meeting_action_priority: MeetingActionPriority;
      meeting_action_status: MeetingActionStatus;
      meeting_event_type: MeetingEventType;
      hr_document_category: HRDocumentCategory;
      hr_document_status: HRDocumentStatus;
      onboarding_status: OnboardingStatus;
      exit_status: ExitStatus;
      clearance_department: ClearanceDepartment;
      lifecycle_transition_type: LifecycleTransitionType;
      compliance_submission_type: ComplianceSubmissionType;
      compliance_rule_frequency: ComplianceRuleFrequency;
      compliance_rule_status: ComplianceRuleStatus;
      compliance_classification: ComplianceClassification;
      compliance_exemption_type: ComplianceExemptionType;
      compliance_exemption_status: ComplianceExemptionStatus;
      notification_type: NotificationType;
      notification_severity: NotificationSeverity;
      delivery_channel: DeliveryChannel;
      delivery_status: DeliveryStatus;
    };
  };
}
